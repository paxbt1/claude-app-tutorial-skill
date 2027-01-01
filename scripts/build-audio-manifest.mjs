#!/usr/bin/env node
// Measures the user's voiceover files and writes <tutorial-dir>/audio-manifest.json.
// Usage: node build-audio-manifest.mjs <tutorial-dir> [--use=full|segments]
//
// Modes:
//   per_segment  01.wav, 02.mp3, 03-intro.m4a ...  (the leading number is the segment id)
//   single_file  one take of the whole script, e.g. full.wav
// --use is only needed when audio/ holds both.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const AUDIO_EXTENSIONS = new Set([".wav", ".mp3", ".m4a", ".ogg", ".flac"]);

const fail = (message) => {
  console.error(`Error: ${message}`);
  process.exit(1);
};

const ffprobe = (args) => {
  try {
    return execFileSync("ffprobe", ["-v", "error", ...args], {
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
    });
  } catch (err) {
    if (err.code === "ENOENT") fail("ffprobe was not found. Install FFmpeg and add it to PATH.");
    throw err;
  }
};

/** Exact duration in ms. MP3 headers can be estimates, so MP3 packets are summed. */
const measureMs = (file) => {
  const info = JSON.parse(
    ffprobe(["-select_streams", "a:0", "-show_entries", "stream=codec_name:format=duration", "-of", "json", file]),
  );
  if (!info.streams?.length) throw new Error("it has no audio stream");
  let seconds = Number(info.format?.duration);
  if (info.streams[0].codec_name === "mp3" || !Number.isFinite(seconds)) {
    seconds = ffprobe(["-select_streams", "a:0", "-show_entries", "packet=duration_time", "-of", "csv=p=0", file])
      .split("\n")
      .reduce((sum, line) => sum + (Number.parseFloat(line) || 0), 0);
  }
  if (!(seconds > 0)) throw new Error("its duration is zero or unknown");
  return Math.round(seconds * 1000);
};

const args = process.argv.slice(2);
const dirArg = args.find((a) => !a.startsWith("--"));
if (!dirArg) fail("usage: node build-audio-manifest.mjs <tutorial-dir> [--use=full|segments]");
const use = args.find((a) => a.startsWith("--use="))?.slice("--use=".length);
if (use && use !== "full" && use !== "segments") fail('--use must be "full" or "segments"');
const tutorialDir = path.resolve(dirArg);
const audioDir = path.join(tutorialDir, "audio");
if (!existsSync(audioDir)) fail(`folder not found: ${audioDir}`);

const names = readdirSync(audioDir, { withFileTypes: true })
  .filter((e) => e.isFile() && !e.name.startsWith(".") && AUDIO_EXTENSIONS.has(path.extname(e.name).toLowerCase()))
  .map((e) => e.name)
  .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
if (names.length === 0) fail(`no .wav/.mp3/.m4a/.ogg/.flac files in ${audioDir}`);

const files = names.map((name) => {
  const stem = path.basename(name, path.extname(name));
  const number = /^(\d+)(?=$|[-_ .])/.exec(stem)?.[1];
  try {
    return {
      file: name,
      segment_id: number ? String(Number(number)).padStart(2, "0") : null,
      duration_ms: measureMs(path.join(audioDir, name)),
    };
  } catch (err) {
    return fail(`cannot read audio/${name}: ${err.message}`);
  }
});

// Only a number that is a segment of this tutorial counts, so "2027-01-01.wav" is a whole take.
const scriptFile = path.join(tutorialDir, "narration-segments.json");
const ids = existsSync(scriptFile)
  ? new Set(JSON.parse(readFileSync(scriptFile, "utf8").replace(/^\uFEFF/, "")).segments.map((s) => String(s.id).padStart(2, "0")))
  : null;
for (const f of files) if (ids && !ids.has(f.segment_id)) f.segment_id = null;

const numbered = files.filter((f) => f.segment_id);
const others = files.filter((f) => !f.segment_id);
const full = others.filter((f) => /^full$/i.test(path.parse(f.file).name));
if (numbered.length > 0 && full.length > 0 && !use) {
  fail(`audio/ has both ${full[0].file} and files per segment. Ask the user which to use, then add --use=full or --use=segments.`);
}
let mode;
let used;
if (use !== "full" && numbered.length > 0) {
  mode = "per_segment";
  used = numbered;
  const seen = new Map();
  for (const f of numbered) {
    if (seen.has(f.segment_id)) {
      fail(`segment ${f.segment_id} has two files: ${seen.get(f.segment_id)} and ${f.file}. Keep one.`);
    }
    seen.set(f.segment_id, f.file);
  }
} else {
  if (use === "segments") fail("no file in audio/ has a segment number (01.wav, 02.wav ...)");
  mode = "single_file";
  used = full.length > 0 ? full : others;
  if (used.length === 0) fail("no full.* file in audio/");
  if (used.length > 1) {
    fail(`cannot tell which file to use: ${used.map((f) => f.file).join(", ")}. Use 01.wav, 02.wav ... or one full.wav.`);
  }
}
for (const f of files) if (!used.includes(f)) console.warn(`Warning: ignoring audio/${f.file}`);

const manifest = {
  mode,
  total_duration_ms: used.reduce((sum, f) => sum + f.duration_ms, 0),
  files: used,
};
const out = path.join(tutorialDir, "audio-manifest.json");
writeFileSync(out, JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log(`${mode}: ${used.length} file(s), ${(manifest.total_duration_ms / 1000).toFixed(2)}s -> ${out}`);
