#!/usr/bin/env node
// Converts <tutorial-dir>/captions.json to <tutorial-dir>/out/subtitles.srt (UTF-8).
// Usage: node generate-srt.mjs <tutorial-dir>
// captions.json: [{ "start_ms": 0, "end_ms": 2400, "text": "..." }]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const fail = (message) => {
  console.error(`Error: ${message}`);
  process.exit(1);
};

const dirArg = process.argv[2];
if (!dirArg) fail("usage: node generate-srt.mjs <tutorial-dir>");
const tutorialDir = path.resolve(dirArg);
const input = path.join(tutorialDir, "captions.json");
if (!existsSync(input)) fail(`file not found: ${input}`);

let captions;
try {
  captions = JSON.parse(readFileSync(input, "utf8").replace(/^\uFEFF/, ""));
} catch (err) {
  fail(`captions.json is not valid JSON: ${err.message}`);
}
if (!Array.isArray(captions) || captions.length === 0) fail("captions.json must be a non-empty array");

/** HH:MM:SS,mmm */
const timestamp = (ms) => {
  const pad = (n, size = 2) => String(n).padStart(size, "0");
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
};

// Players take a line's direction from its first strong letter. A Persian line
// that opens with a Latin word gets an invisible right-to-left mark.
const PERSIAN = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const fixDirection = (line) => {
  const firstLetter = /\p{L}/u.exec(line)?.[0];
  return firstLetter && !PERSIAN.test(firstLetter) && PERSIAN.test(line) ? `\u200F${line}` : line;
};

const cues = captions
  .map((c, i) => {
    const start = Math.round(c.start_ms);
    const end = Math.round(c.end_ms);
    if (!(start >= 0 && end > start)) fail(`caption ${i + 1}: end_ms must be after start_ms`);
    // A blank line would end the cue early in SRT.
    const text = String(c.text ?? "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map(fixDirection)
      .join("\n");
    if (!text) fail(`caption ${i + 1} has no text`);
    return { start, end, text };
  })
  .sort((a, b) => a.start - b.start);

cues.forEach((cue, i) => {
  const next = cues[i + 1];
  if (next && cue.end > next.start) {
    if (next.start <= cue.start) fail(`two captions start at ${cue.start} ms`);
    console.warn(`Warning: caption ${i + 1} overlapped the next one and was shortened`);
    cue.end = next.start;
  }
});

const srt = cues.map((c, i) => `${i + 1}\n${timestamp(c.start)} --> ${timestamp(c.end)}\n${c.text}\n`).join("\n");
const outDir = path.join(tutorialDir, "out");
mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, "subtitles.srt");
writeFileSync(out, srt, "utf8");
console.log(`${cues.length} cues -> ${out}`);
