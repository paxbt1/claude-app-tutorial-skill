#!/usr/bin/env node
// Finds when every word of the script is spoken in the user's voiceover.
// Usage: node align-audio.mjs <tutorial-dir>
//
// Reads narration-segments.json, audio-manifest.json and the files in audio/.
//   with audio-transcript.json (from transcribe.py): matches the script to the recognised words
//   without it: matches the script's punctuation to the pauses in the voice
// Either way, sentence edges are then moved to the real pauses.
//
// Writes audio-alignment.json and, for a single full.* file, audio-splits.json for sync-plan.mjs.
// Manual fix: align-overrides.json { "04": 31.25 } = segment 04 starts at second 31.25 of full.*
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const STEP_MS = 10; // loudness is measured in steps of this length
const MIN_PAUSE_MS = 80;
const PAD_START_MS = 80; // kept around each segment of a full.* file, so soft sounds survive
const PAD_END_MS = 150;
// How strongly the text asks for a pause after a word.
const SEGMENT = 3;
const SENTENCE = 2;
const CLAUSE = 1;

const fail = (message) => {
  console.error(`Error: ${message}`);
  process.exit(1);
};
const warnings = [];
const warn = (message) => {
  warnings.push(message);
  console.warn(`Warning: ${message}`);
};
const sec = (ms) => (ms / 1000).toFixed(2);

const dirArg = process.argv[2];
if (!dirArg) fail("usage: node align-audio.mjs <tutorial-dir>");
const tutorialDir = path.resolve(dirArg);
const readJson = (name, required = true) => {
  const file = path.join(tutorialDir, name);
  if (!existsSync(file)) return required ? fail(`file not found: ${file}`) : null;
  try {
    return JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  } catch (err) {
    return fail(`${name} is not valid JSON: ${err.message}`);
  }
};
const narration = readJson("narration-segments.json");
const manifest = readJson("audio-manifest.json");
const transcript = readJson("audio-transcript.json", false);
const overrides = readJson("align-overrides.json", false) ?? {};
const normalizeId = (id) => (/^\d+$/.test(String(id)) ? String(Number(id)).padStart(2, "0") : String(id));

/** Letters and digits only, with the spelling variants of Persian made equal. */
const letters = (text) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640\u200B-\u200F]/g, "")
    .replace(/[يىئ]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[ةۀ]/g, "ه")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ؤ/g, "و")
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[^\p{L}\p{N}]/gu, "");

/** The script as a flat list of words, each with the pause expected after it. */
const scriptWords = (segments) =>
  segments.flatMap((seg) => {
    const words = [];
    for (const token of String(seg.narration_text ?? "").split(/\s+/).filter(Boolean)) {
      if (letters(token)) words.push({ segment: normalizeId(seg.id), text: token, chars: letters(token) });
      else if (words.length > 0) words.at(-1).text += ` ${token}`; // a lone dash or quote
    }
    if (words.length === 0) fail(`segment ${seg.id} has no narration_text`);
    for (const w of words) {
      w.pause = /[.!?؟…][»")\]]*$/u.test(w.text) ? SENTENCE : /[،؛:,;–—-][»")\]]*$/u.test(w.text) ? CLAUSE : 0;
    }
    words.at(-1).pause = SEGMENT;
    return words;
  });

/** Pauses in the voice, measured against its own loudness so that a noisy room works too. */
const findPauses = (file) => {
  let pcm;
  try {
    pcm = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-vn", "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], {
      maxBuffer: 2 ** 30,
    });
  } catch (err) {
    fail(err.code === "ENOENT" ? "ffmpeg was not found. Install FFmpeg and add it to PATH." : `cannot decode ${file}: ${err.message}`);
  }
  const size = (16000 * STEP_MS) / 1000;
  const steps = Math.floor(pcm.length / 2 / size);
  const level = new Float64Array(steps);
  for (let i = 0; i < steps; i++) {
    let sum = 0;
    for (let k = 0; k < size; k++) sum += (pcm.readInt16LE((i * size + k) * 2) / 32768) ** 2;
    level[i] = 10 * Math.log10(sum / size + 1e-10);
  }
  const sorted = Float64Array.from(level).sort();
  const loud = sorted[Math.floor(steps * 0.95)] ?? -100;
  const floor = sorted[Math.floor(steps * 0.05)] ?? -100;
  if (!(loud > -60)) fail(`${path.basename(file)} is silent`);
  const limit = Math.min(Math.max(loud - 30, floor + 6), loud - 14);
  const quiet = Array.from(level, (v) => v < limit);
  // A click or breath of up to 40 ms inside a pause does not end it.
  for (let i = 0; i < steps; ) {
    let j = i;
    while (j < steps && quiet[j] === quiet[i]) j++;
    if (!quiet[i] && j - i <= 40 / STEP_MS && i > 0 && j < steps) quiet.fill(true, i, j);
    i = j;
  }
  const pauses = [];
  for (let i = 0; i < steps; ) {
    let j = i;
    while (j < steps && quiet[j] === quiet[i]) j++;
    if (quiet[i] && (j - i) * STEP_MS >= MIN_PAUSE_MS) pauses.push({ start: i * STEP_MS, end: j * STEP_MS });
    i = j;
  }
  const length = steps * STEP_MS;
  const speechStart = pauses[0]?.start === 0 ? pauses[0].end : 0;
  const speechEnd = pauses.at(-1)?.end === length ? pauses.at(-1).start : length;
  return { speechStart, speechEnd, pauses: pauses.filter((p) => p.start > speechStart && p.end < speechEnd) };
};

/** Gives words[from..to] the range start..end, in proportion to their length. */
const spread = (words, from, to, start, end) => {
  const total = words.slice(from, to + 1).reduce((n, w) => n + w.chars.length + 1, 0);
  let done = 0;
  for (let i = from; i <= to; i++) {
    words[i].start = start + ((end - start) * done) / total;
    done += words[i].chars.length + 1;
    words[i].end = start + ((end - start) * done) / total;
  }
};

/** Letter-by-letter global alignment, so that "می شود" still matches "می‌شود". */
const matchTranscript = (words, heard, voice) => {
  const a = words.flatMap((w, word) => [...w.chars].map((c, k) => ({ c, word, k })));
  const b = heard.flatMap((w) => {
    const chars = [...letters(w.text)];
    const each = (w.end_ms - w.start_ms) / Math.max(1, chars.length);
    return chars.map((c, k) => ({ c, start: w.start_ms + k * each, end: w.start_ms + (k + 1) * each }));
  });
  const width = b.length + 1;
  const back = new Uint8Array((a.length + 1) * width); // 0 both, 1 script only, 2 voice only
  let prev = Int32Array.from({ length: width }, (_, j) => -j);
  back.fill(2, 1, width);
  for (let i = 1; i <= a.length; i++) {
    const row = new Int32Array(width);
    row[0] = -i;
    back[i * width] = 1;
    for (let j = 1; j < width; j++) {
      const both = prev[j - 1] + (a[i - 1].c === b[j - 1].c ? 2 : -1);
      const script = prev[j] - 1;
      const voiceOnly = row[j - 1] - 1;
      const best = Math.max(both, script, voiceOnly);
      row[j] = best;
      back[i * width + j] = best === both ? 0 : best === script ? 1 : 2;
    }
    prev = row;
  }
  const hits = words.map(() => []);
  const used = new Uint8Array(b.length);
  for (let i = a.length, j = b.length; i > 0 || j > 0; ) {
    const step = back[i * width + j];
    if (step === 0) {
      if (a[i - 1].c === b[j - 1].c) {
        hits[a[i - 1].word].unshift({ k: a[i - 1].k, ...b[j - 1] });
        used[j - 1] = 1;
      }
      i--;
      j--;
    } else if (step === 1) i--;
    else j--;
  }

  words.forEach((w, i) => {
    w.match = hits[i].length / w.chars.length;
    if (w.match < 0.5) return;
    const first = hits[i][0];
    const last = hits[i].at(-1);
    const each = first.end - first.start;
    w.start = first.start - first.k * each;
    w.end = last.end + (w.chars.length - 1 - last.k) * (last.end - last.start);
  });
  // Words that were not recognised share the room between their neighbours.
  for (let i = 0; i < words.length; i++) {
    if (words[i].start !== undefined) continue;
    let j = i;
    while (j + 1 < words.length && words[j + 1].start === undefined) j++;
    const start = i > 0 ? words[i - 1].end : voice.speechStart;
    const end = j + 1 < words.length ? words[j + 1].start : voice.speechEnd;
    spread(words, i, j, start, Math.max(start + 1, end));
    i = j;
  }

  // Speech that the script does not contain: a repeated take, or instructions read aloud.
  for (let j = 0; j < b.length; j++) {
    if (used[j]) continue;
    let k = j;
    let missed = 0;
    let gap = 0;
    for (let m = j; m < b.length && gap < 4; m++) {
      if (used[m]) gap++;
      else {
        gap = 0;
        missed++;
        k = m;
      }
    }
    if (missed >= 25) warn(`speech that is not in the script at ${sec(b[j].start)}-${sec(b[k].end)} s`);
    j = k;
  }
};

/** Without a transcript: every phrase goes between two pauses, lasting about as long as its text. */
const matchPauses = (words, voice) => {
  const phrases = [];
  let first = 0;
  words.forEach((w, i) => {
    if (w.pause === 0) return;
    const size = words.slice(first, i + 1).reduce((n, x) => n + x.chars.length + 1, 0);
    phrases.push({ from: first, to: i, size: size + 2, pause: w.pause });
    first = i + 1;
  });
  const last = phrases.length - 1;
  if (last > 0) {
    const silent = voice.pauses.reduce((n, p) => n + p.end - p.start, 0);
    const rate = (voice.speechEnd - voice.speechStart - silent) / phrases.reduce((n, p) => n + p.size, 0);
    // Possible places for a break: real pauses, and everywhere else at a cost.
    const places = voice.pauses.map((p) => ({ ...p, real: true }));
    for (let t = voice.speechStart + 200; t < voice.speechEnd - 200; t += 200) {
      if (!voice.pauses.some((p) => t > p.start - 80 && t < p.end + 80)) places.push({ start: t, end: t, real: false });
    }
    places.sort((x, y) => x.start - y.start);
    const typical = { [CLAUSE]: 250, [SENTENCE]: 550, [SEGMENT]: 1000 };
    const placeScore = (pause, p) =>
      p.real ? 1.2 * pause - 0.9 * Math.abs(Math.log((p.end - p.start) / typical[pause])) : -1.5 * pause;
    const lengthScore = (phrase, start, end) => {
      // Short pauses inside the phrase are not speech.
      let spoken = end - start;
      let inner = 0;
      for (const p of voice.pauses) {
        if (p.start < start || p.end > end) continue;
        spoken -= p.end - p.start;
        inner += Math.max(0, (p.end - p.start - 200) / 300);
      }
      if (spoken < 80) return -Infinity;
      return -4 * Math.log(spoken / (phrase.size * rate)) ** 2 * Math.min(2, Math.sqrt(phrase.size / 15)) - inner;
    };
    let score = places.map((p) => lengthScore(phrases[0], voice.speechStart, p.start) + placeScore(phrases[0].pause, p));
    const back = [];
    for (let k = 1; k < last; k++) {
      const next = new Array(places.length).fill(-Infinity);
      const from = new Int32Array(places.length).fill(-1);
      const longest = phrases[k].size * rate * 4 + 3000;
      for (let j = 0; j < places.length; j++) {
        for (let q = j - 1; q >= 0 && places[j].start - places[q].end <= longest; q--) {
          if (score[q] === -Infinity) continue;
          const v = score[q] + lengthScore(phrases[k], places[q].end, places[j].start);
          if (v > next[j]) {
            next[j] = v;
            from[j] = q;
          }
        }
        if (from[j] >= 0) next[j] += placeScore(phrases[k].pause, places[j]);
      }
      score = next;
      back.push(from);
    }
    const final = score.map((v, j) => v + lengthScore(phrases[last], places[j].end, voice.speechEnd));
    let j = final.indexOf(Math.max(...final));
    if (!(final[j] > -Infinity)) fail("the voice does not fit the script: it is far too short or has hardly any pauses");
    for (let k = last; k >= 1; k--) {
      phrases[k].start = places[j].end;
      phrases[k - 1].end = places[j].start;
      if (k > 1) j = back[k - 2][j];
    }
  }
  phrases[0].start = voice.speechStart;
  phrases[last].end = voice.speechEnd;
  for (const p of phrases) spread(words, p.from, p.to, p.start, p.end);
};

/** Recognisers stretch words over pauses. Move the edges of sentences and phrases to the real ones. */
const snapToPauses = (words, voice) => {
  const reach = { [SEGMENT]: 900, [SENTENCE]: 600, [CLAUSE]: 350 };
  const taken = new Set();
  for (const wanted of [SEGMENT, SENTENCE, CLAUSE]) {
    for (let i = 0; i < words.length - 1; i++) {
      if (words[i].pause !== wanted) continue;
      const from = Math.min(words[i].end, words[i + 1].start);
      const to = Math.max(words[i].end, words[i + 1].start);
      let best = null;
      let bestScore = 0;
      for (const p of voice.pauses) {
        const distance = Math.max(0, p.start - to, from - p.end);
        if (taken.has(p) || distance > reach[wanted]) continue;
        const score = Math.min(p.end - p.start, 800) - 0.7 * distance;
        // A short word next to a pause is often placed inside it, so look one word further.
        const earliest = (words[i - 1] ?? words[i]).start;
        const latest = (words[i + 2] ?? words[i + 1]).end;
        if (score > bestScore && p.start > earliest && p.end < latest) {
          best = p;
          bestScore = score;
        }
      }
      if (best) {
        taken.add(best);
        if (words[i].start > best.start - 80 && i > 0) spread(words, i - 1, i, words[i - 1].start, best.start);
        if (words[i + 1].end < best.end + 80 && i + 2 < words.length) spread(words, i + 1, i + 2, best.end, words[i + 2].end);
        words[i].end = best.start;
        words[i + 1].start = best.end;
      } else if (wanted === SEGMENT) {
        warn(`no clear pause between segments ${words[i].segment} and ${words[i + 1].segment} near ${sec(from)} s: check that cut`);
      }
    }
  }
  words[0].start = Math.max(Math.min(words[0].start, words[0].end - 50), voice.speechStart);
  words.at(-1).end = Math.max(voice.speechEnd, words.at(-1).start + 50);
};

const align = (entry, segments) => {
  const file = path.join(tutorialDir, "audio", entry.file);
  const voice = findPauses(file);
  const words = scriptWords(segments);
  const heard = transcript?.files?.find((f) => f.file === entry.file);
  if (heard && heard.size !== statSync(file).size) {
    fail(`audio-transcript.json is from an older ${entry.file}. Run transcribe.py again, or delete it.`);
  }
  if (heard?.words.length > 0) {
    matchTranscript(words, heard.words, voice);
    snapToPauses(words, voice);
  } else {
    matchPauses(words, voice);
  }

  const ids = segments.map((s) => normalizeId(s.id));
  for (const [id, at] of Object.entries(overrides)) {
    const k = ids.indexOf(normalizeId(id));
    if (k <= 0 || manifest.mode !== "single_file") continue;
    const t = at * 1000;
    for (const [segment, edge] of [[ids[k - 1], "end"], [ids[k], "start"]]) {
      const own = words.filter((w) => w.segment === segment);
      const start = edge === "start" ? t : own[0].start;
      const end = edge === "end" ? Math.min(own.at(-1).end, t - 50) : own.at(-1).end;
      if (end - start < 200) fail(`align-overrides.json: ${at} s leaves no room for segment ${segment}`);
      const scale = (end - start) / (own.at(-1).end - own[0].start);
      const origin = own[0].start;
      for (const w of own) {
        w.start = start + (w.start - origin) * scale;
        w.end = start + (w.end - origin) * scale;
      }
    }
  }

  // Never backwards, never empty.
  let previous = 0;
  for (const w of words) {
    w.start = Math.max(previous, Math.round(w.start));
    w.end = Math.max(w.start + 20, Math.round(w.end));
    previous = w.end;
  }
  for (let i = 0; i + 1 < words.length; i++) words[i].end = Math.min(words[i].end, words[i + 1].start);

  const result = ids.map((id) => {
    const own = words.filter((w) => w.segment === id);
    const size = own.reduce((n, w) => n + w.chars.length, 0);
    const match = heard?.words.length > 0 ? own.reduce((n, w) => n + w.match * w.chars.length, 0) / size : null;
    return {
      id,
      file: entry.file,
      start_ms: own[0].start,
      end_ms: own.at(-1).end,
      match: match === null ? null : Number(match.toFixed(2)),
      letters_per_sec: Number(((size * 1000) / (own.at(-1).end - own[0].start)).toFixed(1)),
      words: own.map(({ text, start, end }) => ({ text, start_ms: start, end_ms: end })),
    };
  });
  return { result, voice };
};

const usable = narration.segments ?? [];
if (usable.length === 0) fail("narration-segments.json has no segments");
let segments;
if (manifest.mode === "single_file") {
  const [full] = manifest.files;
  const { result, voice } = align(full, usable);
  segments = result;
  const splits = result.map((s, i) => {
    // Cut inside the pause, so that no segment carries a piece of its neighbour.
    const before = i > 0 ? (result[i - 1].end_ms + s.start_ms) / 2 : 0;
    const after = i + 1 < result.length ? (s.end_ms + result[i + 1].start_ms) / 2 : Math.max(full.duration_ms, voice.speechEnd);
    return {
      id: s.id,
      start_ms: Math.round(Math.max(before, s.start_ms - PAD_START_MS)),
      end_ms: Math.round(Math.min(after, s.end_ms + PAD_END_MS)),
    };
  });
  writeFileSync(path.join(tutorialDir, "audio-splits.json"), JSON.stringify(splits, null, 2) + "\n", "utf8");
} else {
  segments = usable.flatMap((seg) => {
    const entry = manifest.files.find((f) => normalizeId(f.segment_id) === normalizeId(seg.id));
    return entry ? align(entry, [seg]).result : []; // sync-plan.mjs reports missing files
  });
  if (segments.length === 0) fail("no audio file matches a segment");
}

const method = transcript?.files?.some((f) => f.words.length > 0 && segments.some((s) => s.file === f.file)) ? "transcript" : "pauses";
const typical = segments.map((s) => s.letters_per_sec).sort((a, b) => a - b)[Math.floor(segments.length / 2)];
for (const s of segments) {
  if (s.match !== null && s.match < 0.6) warn(`segment ${s.id}: only ${Math.round(s.match * 100)}% of its text was heard. Was it left out or changed?`);
  const pace = s.letters_per_sec / typical;
  if (pace > 1.6 || pace < 0.6) warn(`segment ${s.id} is spoken ${pace.toFixed(1)}x as fast as the others: check its start and end`);
}
const out = path.join(tutorialDir, "audio-alignment.json");
writeFileSync(out, JSON.stringify({ mode: manifest.mode, method, warnings, segments }, null, 1) + "\n", "utf8");
for (const s of segments) {
  console.log(
    `${s.id}  ${s.file}  ${sec(s.start_ms).padStart(7)}-${sec(s.end_ms).padEnd(7)}` +
      `${s.match === null ? "" : `  heard ${Math.round(s.match * 100)}%`}  ${s.words.slice(0, 4).map((w) => w.text).join(" ")} ...`,
  );
}
console.log(`method: ${method} -> ${out}`);
