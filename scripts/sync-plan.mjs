#!/usr/bin/env node
// Fits the recording to the user's voiceover and writes <tutorial-dir>/sync-plan.json.
// Usage: node sync-plan.mjs <tutorial-dir>
//
// Reads narration-segments.json, audio-manifest.json, moments.json (optional) and,
// for a single full.* take, audio-splits.json from align-audio.mjs: [{ "id": "01", "start_ms": 0, "end_ms": 5200 }]
//
// Per segment, in this order:
//   audio shorter than clip -> cut the idle tail (never before the last action), then speed up to 1.15x
//   audio longer than clip  -> slow down to 0.78x, then hold the last frame (freeze_tail_ms)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const MIN_RATE = 0.78;
const MAX_RATE = 1.15;
const LEAD_IN_MS = 200; // silence before the voice starts in each segment
const TAIL_MS = 350; // silence after it ends
const OUTRO_MS = 900; // extra hold at the very end, for done.wav
const ACTION_SETTLE_MS = 800; // footage always kept after the last action
const KEY_ACTIONS = new Set(["navigate", "click", "fill", "scroll"]);

const fail = (message) => {
  console.error(`Error: ${message}`);
  process.exit(1);
};
const warnings = [];
const warn = (message) => {
  warnings.push(message);
  console.warn(`Warning: ${message}`);
};
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

const dirArg = process.argv[2];
if (!dirArg) fail("usage: node sync-plan.mjs <tutorial-dir>");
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
const momentsFile = readJson("moments.json", false);
const moments = (Array.isArray(momentsFile) ? momentsFile : (momentsFile?.moments ?? []))
  .slice()
  .sort((a, b) => a.timestamp_ms - b.timestamp_ms);
if (!momentsFile) warn("moments.json is missing: idle tails are kept and there are no click events");

const { fps = 30, width = 1920, height = 1080 } = narration;
if (!Array.isArray(narration.segments) || narration.segments.length === 0) {
  fail("narration-segments.json has no segments");
}
const normalizeId = (id) => (/^\d+$/.test(String(id)) ? String(Number(id)).padStart(2, "0") : String(id));

// Length of the recording, so that no clip reads past its end.
let recordingMs = Infinity;
const recording = path.join(tutorialDir, "raw", "recording.mp4");
if (existsSync(recording)) {
  try {
    recordingMs = Math.floor(
      1000 *
        Number(
          execFileSync(
            "ffprobe",
            ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", recording],
            { encoding: "utf8" },
          ),
        ),
    );
  } catch {
    warn("could not measure raw/recording.mp4 with ffprobe");
  }
}

// Which stretch of which file belongs to each segment.
const audioById = new Map();
if (manifest.mode === "per_segment") {
  for (const f of manifest.files) {
    audioById.set(normalizeId(f.segment_id), { file: f.file, offset_ms: 0, duration_ms: f.duration_ms });
  }
} else if (manifest.mode === "single_file") {
  const splits = readJson("audio-splits.json", false);
  if (!splits) {
    fail("single_file mode needs audio-splits.json. Run align-audio.mjs first.");
  }
  const [full] = manifest.files;
  const changed = (...name) => statSync(path.join(tutorialDir, ...name)).mtimeMs;
  if (existsSync(path.join(tutorialDir, "audio", full.file)) && changed("audio", full.file) > changed("audio-splits.json")) {
    fail(`${full.file} is newer than audio-splits.json. Run align-audio.mjs again.`);
  }
  for (const s of splits) {
    if (!(s.start_ms >= 0 && s.end_ms > s.start_ms)) fail(`audio-splits.json: bad range for segment ${s.id}`);
    const end = Math.min(s.end_ms, full.duration_ms);
    if (end <= s.start_ms) fail(`audio-splits.json: segment ${s.id} starts after the end of ${full.file}`);
    audioById.set(normalizeId(s.id), { file: full.file, offset_ms: s.start_ms, duration_ms: end - s.start_ms });
  }
} else {
  fail(`unknown mode in audio-manifest.json: ${manifest.mode}`);
}

const toFrames = (ms) => Math.round((ms * fps) / 1000);
const toMs = (frames) => Math.round((frames * 1000) / fps);

let cursor = 0; // current position on the final timeline, in frames
let previousEnd = 0;
const usedMoments = new Set();
const seenIds = new Set();

const segments = narration.segments.map((seg, index) => {
  const id = normalizeId(seg.id);
  const isLast = index === narration.segments.length - 1;
  if (seenIds.has(id)) fail(`segment id ${id} is used twice`);
  seenIds.add(id);

  const start = seg.video_start_ms;
  let end = seg.video_end_ms;
  if (!(Number.isFinite(start) && start >= 0 && end > start)) fail(`segment ${id}: video_end_ms must be after video_start_ms`);
  if (start >= recordingMs) fail(`segment ${id} starts after the end of raw/recording.mp4 (${recordingMs} ms)`);
  if (end > recordingMs) {
    warn(`segment ${id}: video_end_ms ${end} is past the recording, using ${recordingMs}`);
    end = recordingMs;
  }
  if (start < previousEnd) warn(`segment ${id} overlaps the previous segment, so some footage plays twice`);
  previousEnd = end;

  const events = moments.filter((m) => m.timestamp_ms >= start && m.timestamp_ms < end);
  events.forEach((m) => usedMoments.add(m));
  const lastAction = events.filter((m) => KEY_ACTIONS.has(m.action)).at(-1);

  const audio = audioById.get(id) ?? null;
  if (!audio) warn(`segment ${id} has no audio and plays silently at normal speed`);

  let sourceMs = end - start;
  let rate = 1;
  let targetMs = sourceMs;
  if (audio) {
    targetMs = LEAD_IN_MS + audio.duration_ms + TAIL_MS;
    if (sourceMs > targetMs && momentsFile) {
      const mustKeep = lastAction ? lastAction.timestamp_ms - start + ACTION_SETTLE_MS : 0;
      sourceMs = Math.min(sourceMs, Math.max(targetMs, mustKeep));
    }
    rate = Number(clamp(sourceMs / targetMs, MIN_RATE, MAX_RATE).toFixed(4));
  }

  // Whole frames from here on, so that segments meet without gaps.
  // floor: never ask the player for a frame after the clip's last one.
  const sourceStartFrame = toFrames(start);
  const playFrames = Math.max(1, Math.floor((sourceMs * fps) / 1000 / rate + 1e-6));
  const targetFrames = Math.ceil((targetMs * fps) / 1000 - 1e-6);
  const freezeFrames = Math.max(0, targetFrames - playFrames) + (isLast ? toFrames(OUTRO_MS) : 0);
  const startFrame = cursor;
  const durationFrames = playFrames + freezeFrames;
  cursor += durationFrames;

  return {
    id,
    title: seg.title,
    callout_text: seg.callout_text ?? "",
    focus: seg.focus ?? { x: width / 2, y: height / 2, zoom: 1 },
    narration_text: seg.narration_text ?? "",
    playback_rate: rate,
    source_start_ms: start,
    source_end_ms: start + sourceMs,
    trimmed_tail_ms: end - start - sourceMs,
    source_start_frame: sourceStartFrame,
    freeze_source_frame: sourceStartFrame + Math.max(0, Math.floor((playFrames - 1) * rate)),
    start_frame: startFrame,
    end_frame: startFrame + durationFrames,
    duration_frames: durationFrames,
    play_frames: playFrames,
    freeze_frames: freezeFrames,
    freeze_tail_ms: toMs(freezeFrames),
    audio: audio && {
      ...audio,
      start_frame: startFrame + toFrames(LEAD_IN_MS),
      start_ms: toMs(startFrame + toFrames(LEAD_IN_MS)),
      end_ms: toMs(startFrame + toFrames(LEAD_IN_MS)) + audio.duration_ms,
    },
    events: events
      .filter((m) => m.timestamp_ms < start + sourceMs)
      .map((m) => {
        const frame = startFrame + Math.min(playFrames - 1, toFrames((m.timestamp_ms - start) / rate));
        return {
          action: m.action,
          frame,
          timeline_ms: toMs(frame),
          source_ms: m.timestamp_ms,
          x: m.x ?? null,
          y: m.y ?? null,
          note: m.note ?? "",
        };
      }),
  };
});

for (const id of audioById.keys()) {
  if (!seenIds.has(id)) warn(`audio for segment ${id} matches no segment and is not used`);
}
for (const m of moments) {
  if (KEY_ACTIONS.has(m.action) && !usedMoments.has(m)) {
    warn(`${m.action} at ${m.timestamp_ms} ms is outside every segment and will not be shown`);
  }
}

const plan = {
  slug: narration.slug,
  fps,
  width,
  height,
  audio_mode: manifest.mode,
  total_frames: cursor,
  total_duration_ms: toMs(cursor),
  done_frame: Math.max(0, cursor - toFrames(OUTRO_MS) + toFrames(150)),
  warnings,
  segments,
};
const out = path.join(tutorialDir, "sync-plan.json");
writeFileSync(out, JSON.stringify(plan, null, 2) + "\n", "utf8");
for (const s of segments) {
  console.log(
    `${s.id}  ${String(s.start_frame).padStart(5)}-${String(s.end_frame).padEnd(5)}  ${s.playback_rate}x  ` +
      `trim ${s.trimmed_tail_ms}ms  freeze ${s.freeze_tail_ms}ms  ${s.title}`,
  );
}
console.log(`Total ${(plan.total_duration_ms / 1000).toFixed(2)}s (${cursor} frames) -> ${out}`);
