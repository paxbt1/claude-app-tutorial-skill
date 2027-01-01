#!/usr/bin/env node
// Writes <tutorial-dir>/captions.json: the script's own text, timed to the user's voice.
// Usage: node build-captions.mjs <tutorial-dir>
// Reads sync-plan.json and audio-alignment.json. Run it after every sync-plan.mjs, and make
// corrections by hand only afterwards: running it again replaces the file.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const MAX_CHARS = 75;
const IDEAL_CHARS = 50;
const MIN_MS = 1000;
const MAX_MS = 6000;
const LEAD_MS = 80; // shown slightly early, because the caption fades in
const HOLD_MS = 300; // stays this long after the last word
const JOIN_MS = 600; // shorter gaps are closed, so that captions do not flicker

const fail = (message) => {
  console.error(`Error: ${message}`);
  process.exit(1);
};
const dirArg = process.argv[2];
if (!dirArg) fail("usage: node build-captions.mjs <tutorial-dir>");
const tutorialDir = path.resolve(dirArg);
const readJson = (name) => {
  const file = path.join(tutorialDir, name);
  if (!existsSync(file)) fail(`file not found: ${file}`);
  return JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
};
const plan = readJson("sync-plan.json");
const alignment = readJson("audio-alignment.json");

const SENTENCE_END = /[.!?؟…][»")\]]*$/u;
const CLAUSE_END = /[،؛:,;–—-][»")\]]*$/u;
const GOOD_START = new Set(["و", "که", "تا", "چون", "اما", "ولی", "اگر", "اگه", "بعد", "یا", "سپس"]);
const BAD_START = new Set(["را", "رو", "است", "هستند", "هست", "شد", "کرد", "کنید", "کنیم", "شود", "می‌کنیم", "می‌زنیم"]);

/** How unnatural a break between words a and b is. */
const breakCost = (a, b) => {
  if (!b || SENTENCE_END.test(a)) return 0;
  if (CLAUSE_END.test(a)) return 2;
  return GOOD_START.has(b) ? 7 : BAD_START.has(b) ? 25 : 13;
};

/** Splits one segment's words into captions, choosing all breaks together. */
const split = (words) => {
  const n = words.length;
  const best = new Array(n + 1).fill(Infinity);
  const from = new Array(n + 1).fill(0);
  best[0] = 0;
  for (let end = 1; end <= n; end++) {
    let length = -1;
    let inside = 0;
    for (let start = end - 1; start >= 0; start--) {
      length += words[start].text.length + 1;
      if (length > MAX_CHARS && start < end - 1) break;
      if (start < end - 1 && SENTENCE_END.test(words[start].text)) inside += 3; // two sentences in one caption
      const ms = words[end - 1].end_ms - words[start].start_ms;
      const cost =
        best[start] +
        breakCost(words[end - 1].text, words[end]?.text) +
        inside +
        ((length - IDEAL_CHARS) / 20) ** 2 +
        (ms > MAX_MS ? (ms - MAX_MS) / 100 : 0) +
        (ms < MIN_MS ? (MIN_MS - ms) / 100 : 0);
      if (cost < best[end]) {
        best[end] = cost;
        from[end] = start;
      }
    }
  }
  const parts = [];
  for (let end = n; end > 0; end = from[end]) parts.unshift(words.slice(from[end], end));
  return parts;
};

const squash = (s) => s.replace(/\s+/g, "");
const captions = plan.segments.flatMap((seg) => {
  if (!seg.audio) return [];
  const aligned = alignment.segments.find((s) => s.id === seg.id);
  if (!aligned) return fail(`audio-alignment.json has no segment ${seg.id}. Run align-audio.mjs again.`);
  if (aligned.file !== seg.audio.file || squash(aligned.words.map((w) => w.text).join("")) !== squash(seg.narration_text)) {
    return fail(`segment ${seg.id} changed after the alignment. Run align-audio.mjs and sync-plan.mjs again.`);
  }
  const toTimeline = (ms) => Math.round(seg.audio.start_ms + ms - seg.audio.offset_ms);
  return split(aligned.words).map((part) => ({
    start_ms: toTimeline(part[0].start_ms),
    end_ms: toTimeline(part.at(-1).end_ms),
    text: part.map((w) => w.text).join(" "),
  }));
});
if (captions.length === 0) fail("no segment has audio");

captions.forEach((c) => (c.start_ms = Math.max(0, c.start_ms - LEAD_MS)));
captions.forEach((c, i) => {
  const limit = captions[i + 1]?.start_ms ?? plan.total_duration_ms;
  c.end_ms = limit - c.end_ms < JOIN_MS && captions[i + 1] ? limit : Math.min(limit, c.end_ms + HOLD_MS);
});

const out = path.join(tutorialDir, "captions.json");
writeFileSync(out, JSON.stringify(captions, null, 2) + "\n", "utf8");
const longest = Math.max(...captions.map((c) => c.text.length));
console.log(`${captions.length} captions, longest ${longest} characters, timed by ${alignment.method} -> ${out}`);
