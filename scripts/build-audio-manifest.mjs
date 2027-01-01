#!/usr/bin/env node
// Measures the user's voiceover files and writes <tutorial-dir>/audio-manifest.json.
// Usage: node build-audio-manifest.mjs <tutorial-dir>
//
// Modes:
//   per_segment  01.wav, 02.mp3, 03-intro.m4a ...  (the leading number is the segment id)
//   single_file  one recording of the whole script, e.g. full.wav
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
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

const dirArg = process.argv[2];
if (!dirArg) fail("usage: node build-audio-manifest.mjs <tutorial-dir>");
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

const numbered = files.filter((f) => f.segment_id);
const others = files.filter((f) => !f.segment_id);
let mode;
let used;
if (numbered.length > 0) {
  mode = "per_segment";
  used = numbered;
  const seen = new Map();
  for (const f of numbered) {
    if (seen.has(f.segment_id)) {
      fail(`segment ${f.segment_id} has two files: ${seen.get(f.segment_id)} and ${f.file}. Keep one.`);
    }
    seen.set(f.segment_id, f.file);
  }
  for (const f of others) console.warn(`Warning: ignoring audio/${f.file} (its name has no segment number)`);
} else {
  mode = "single_file";
  const full = others.filter((f) => /^full$/i.test(path.parse(f.file).name));
  used = full.length > 0 ? full : others;
  if (used.length > 1) {
    fail(`cannot tell which file to use: ${used.map((f) => f.file).join(", ")}. Use 01.wav, 02.wav ... or one full.wav.`);
  }
}

const manifest = {
  mode,
  total_duration_ms: used.reduce((sum, f) => sum + f.duration_ms, 0),
  files: used,
};
const out = path.join(tutorialDir, "audio-manifest.json");
writeFileSync(out, JSON.stringify(manifest, null, 2) + "\n", "utf8");
console.log(`${mode}: ${used.length} file(s), ${(manifest.total_duration_ms / 1000).toFixed(2)}s -> ${out}`);
