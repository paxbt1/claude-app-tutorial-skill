#!/usr/bin/env node
// Writes the single-take narration from <tutorial-dir>/narration-segments.json, so that the
// voice text, the per-segment pack (narration.md) and the subtitles always share one source.
// Usage: node build-narration.mjs <tutorial-dir>
//
//   narration-full.txt   spoken text only: one sentence per line, a blank line between segments
//   narration-full.ssml  the same text with exact pauses, for voice tools that read SSML
//   narration-full.md    guide for the user: tone, pronunciation, timing, where the file goes
//
// Optional fields in narration-segments.json:
//   voice_style    tone instruction for voice tools that accept one
//   pronunciation  [{ "word": "...", "say": "..." }]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const SENTENCE_PAUSE_MS = 500;
const SEGMENT_PAUSE_MS = 1200; // clearly longer, so that align-audio.mjs can find the segments
const DEFAULT_STYLE =
  "Warm, clear Iranian narrator, natural conversational Persian, teaching one viewer step by step. " +
  "Medium pace, the same energy and volume from the first line to the last, a short pause after each sentence " +
  "and a clear pause between paragraphs. No background music.";

const fail = (message) => {
  console.error(`Error: ${message}`);
  process.exit(1);
};
const dirArg = process.argv[2];
if (!dirArg) fail("usage: node build-narration.mjs <tutorial-dir>");
const tutorialDir = path.resolve(dirArg);
const input = path.join(tutorialDir, "narration-segments.json");
if (!existsSync(input)) fail(`file not found: ${input}`);
let narration;
try {
  narration = JSON.parse(readFileSync(input, "utf8").replace(/^\uFEFF/, ""));
} catch (err) {
  fail(`narration-segments.json is not valid JSON: ${err.message}`);
}
if (!narration.segments?.length) fail("narration-segments.json has no segments");

const segments = narration.segments.map((s) => {
  const text = String(s.narration_text ?? "").replace(/\s+/g, " ").trim();
  if (!text) fail(`segment ${s.id} has no narration_text`);
  // A sentence ends at . ! ? ؟ … followed by a space, so "example.com" stays whole.
  return { ...s, text, sentences: text.split(/(?<=[.!?؟…][»")\]]*)\s+/u) };
});

const txt = segments.map((s) => s.sentences.join("\n")).join("\n\n") + "\n";

const escapeXml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ssml =
  [
    '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="fa-IR">',
    segments
      .map((s) => s.sentences.map((x) => `  ${escapeXml(x)}`).join(`\n  <break time="${SENTENCE_PAUSE_MS}ms"/>\n`))
      .join(`\n  <break time="${SEGMENT_PAUSE_MS}ms"/>\n`),
    "</speak>",
  ].join("\n") + "\n";

const fa = (n) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
const cell = (s) => String(s ?? "").replace(/\|/g, "/");
const audioDir = path.join(tutorialDir, "audio");
const total = segments.reduce((sum, s) => sum + (s.recommended_max_sec ?? 0), 0);
const pronunciation = narration.pronunciation ?? [];
const md = `# نریشن یکپارچه: \`${narration.slug ?? path.basename(tutorialDir)}\`

کل گفتار در یک فایل است تا صدا، لحن و سرعت از اول تا آخر یکدست بماند.

## چه کار کنید

1. کل متن یکی از این دو فایل را **یک‌جا** در ابزار تولید صدا بگذارید:
   - \`narration-full.txt\`: متن خالص، برای همهٔ ابزارها
   - \`narration-full.ssml\`: همان متن با مکث‌های دقیق، فقط برای ابزارهایی که SSML می‌خوانند
2. خروجی را با نام \`full.wav\` در این پوشه بگذارید (\`mp3\`، \`m4a\`، \`ogg\` و \`flac\` هم پذیرفته می‌شوند):
   \`${audioDir}\`
3. به Claude بگویید صدا آماده است. لازم نیست فایل را ببُرید یا زمان‌ها را بنویسید؛ مرز بخش‌ها و زمان زیرنویس‌ها از روی خود صدا پیدا می‌شود.

## لحن

برای ابزارهایی که دستور لحن می‌گیرند:

\`\`\`text
${narration.voice_style ?? DEFAULT_STYLE}
\`\`\`

## نکته‌ها

- بین بخش‌ها (خط‌های خالی متن) یک مکث روشن لازم است، حدود یک ثانیه.
- کلمه‌ای را کم یا زیاد نکنید؛ زیرنویس از روی همین متن ساخته می‌شود. اگر می‌خواهید متن عوض شود، به Claude بگویید.
- اگر ابزار کلمه‌ای را بد خواند، املای آن را فقط در همان ابزار عوض کنید. زیرنویس درست می‌ماند.
${pronunciation.map((p) => `- تلفظ «${p.word}»: ${p.say}\n`).join("")}
## بخش‌ها

مدت‌ها پیشنهادی‌اند. اگر صدای بخشی بلندتر شد، سرعت تصویر خودکار تنظیم می‌شود. مجموع: حدود ${fa(total)} ثانیه.

| بخش | عنوان | حداکثر مدت | شروع متن |
| --- | --- | --- | --- |
${segments
  .map(
    (s) =>
      `| ${fa(s.id)} | ${cell(s.title)} | ${s.recommended_max_sec ? `${fa(s.recommended_max_sec)} ثانیه` : ""} | ${cell(s.text.split(" ").slice(0, 5).join(" "))} … |`,
  )
  .join("\n")}
`;

for (const [name, content] of [
  ["narration-full.txt", txt],
  ["narration-full.ssml", ssml],
  ["narration-full.md", md],
]) {
  writeFileSync(path.join(tutorialDir, name), content, "utf8");
  console.log(`-> ${path.join(tutorialDir, name)}`);
}
mkdirSync(audioDir, { recursive: true });
console.log(`${segments.length} segments, ${txt.split(/\s+/).filter(Boolean).length} words, about ${total}s`);

// The per-segment pack is written by hand, so check that it still says the same.
const pack = path.join(tutorialDir, "narration.md");
if (existsSync(pack)) {
  const packText = readFileSync(pack, "utf8").replace(/\s+/g, " ");
  for (const s of segments) {
    if (!packText.includes(s.text)) console.warn(`Warning: segment ${s.id} in narration.md differs from narration-segments.json`);
  }
}
