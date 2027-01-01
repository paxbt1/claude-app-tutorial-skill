#!/usr/bin/env node
// Playwright recording starter. COPY it to tutorials/<slug>/record.mjs, then edit
// CONFIG and the steps. Do not edit the original.
//
//   node tutorials/<slug>/record.mjs            clean take
//   node tutorials/<slug>/record.mjs --dry-run  checks every selector, records nothing
//
// Output: raw/recording.webm and moments.json, next to this file.
// Playwright is looked up in this project. To use one installed elsewhere, set
// PLAYWRIGHT_MODULE to its folder (.../node_modules/playwright).
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------- CONFIG
const APP_URL = "https://app.example.com";
// Saved login, so that no password is ever typed on camera. null = no login.
// Keep this file out of git: it holds session cookies.
const STORAGE_STATE = null; // e.g. "auth/storage-state.json" (relative to this file)
const LOCALE = "fa-IR";

// ----------------------------------------------------------------- STEPS
// Call segment("01") at the start of each narration segment.
// Notes describe the action; never put a secret in one.
async function steps({ segment, navigate, click, fill, scroll, pause }) {
  segment("01");
  await navigate(APP_URL, "باز کردن برنامه");
  await pause(1500, "نمایش صفحهٔ اصلی");

  segment("02");
  await click("button#new-project", "کلیک روی پروژهٔ جدید");
  await fill("input[name=title]", "پروژهٔ نمونه", "نوشتن عنوان پروژه");
  await scroll(600, "نمایش بقیهٔ فرم");
  await pause(1500, "نمایش نتیجه");
}

// --------------------------------------------------------------- RECORDER
const here = path.dirname(fileURLToPath(import.meta.url));
const rawDir = path.join(here, "raw");
const dryRun = process.argv.includes("--dry-run");
const SIZE = { width: 1920, height: 1080 };

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  const paths = [here, process.cwd()];
  for (const id of [process.env.PLAYWRIGHT_MODULE, "playwright", "@playwright/test", "playwright-core"]) {
    if (!id) continue;
    try {
      return require(require.resolve(id, { paths }));
    } catch (err) {
      if (err.code !== "MODULE_NOT_FOUND") throw err;
    }
  }
  throw new Error("Playwright was not found. Set PLAYWRIGHT_MODULE to an installed node_modules/playwright folder.");
}

const { chromium } = loadPlaywright();
const storageState = STORAGE_STATE ? path.resolve(here, STORAGE_STATE) : undefined;
if (storageState && !existsSync(storageState)) throw new Error(`storageState not found: ${storageState}`);

const browser = await chromium.launch();
const moments = [];
const segments = [];
let video;

try {
  // The first input in a cold browser can lag by more than a second: warm it up
  // in a context that is not recorded.
  const warmup = await browser.newContext({ viewport: SIZE });
  const warmupPage = await warmup.newPage();
  await warmupPage.setContent("<button>.</button>");
  await warmupPage.click("button");
  await warmup.close();

  const context = await browser.newContext({
    viewport: SIZE,
    deviceScaleFactor: 1,
    locale: LOCALE,
    storageState,
    ...(dryRun ? {} : { recordVideo: { dir: rawDir, size: SIZE } }),
  });
  // Recording belongs to the page, so the page is opened right away and the
  // clock starts here. Measured error: under 3 frames.
  const page = await context.newPage();
  const videoStartMs = Date.now();
  video = page.video();

  const now = () => Date.now() - videoStartMs;
  const log = (action, { x = null, y = null, selector = null, note = "", at = now() } = {}) => {
    const segment_id = segments.at(-1)?.id ?? null;
    moments.push({ action, timestamp_ms: at, x, y, selector, note, segment_id });
    console.log(`${String(at).padStart(6)} ms  ${action.padEnd(8)} ${note}`);
  };

  /** Waits until the element can be used, and returns its centre. */
  const locate = async (selector) => {
    const target = page.locator(selector); // strict: fails when several elements match
    await target.scrollIntoViewIfNeeded();
    await target.click({ trial: true }); // actionability checks only, no click
    const box = await target.boundingBox();
    if (!box) throw new Error(`${selector} is not visible`);
    return { target, x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
  };

  /** Presses at the point and returns the moment the page received it. */
  const press = async (x, y) => {
    await page.mouse.move(x, y, { steps: 12 });
    await page.mouse.down();
    const at = now();
    await page.mouse.up();
    return at;
  };

  const api = {
    page,
    segment(id) {
      const at = segments.length === 0 ? 0 : now();
      if (segments.length > 0) segments.at(-1).video_end_ms = at;
      segments.push({ id, video_start_ms: at, video_end_ms: null });
    },
    async pause(ms, note = "") {
      log("pause", { note });
      await page.waitForTimeout(ms);
    },
    async navigate(url, note = "") {
      const at = now();
      await page.goto(url, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      // Query strings can hold tokens, so only the address itself is logged.
      log("navigate", { selector: url.split(/[?#]/)[0], note, at });
    },
    async click(selector, note = "", { before = 500, after = 600 } = {}) {
      const { x, y } = await locate(selector);
      await page.waitForTimeout(before);
      log("click", { x, y, selector, note, at: await press(x, y) });
      await page.waitForTimeout(after);
    },
    async fill(selector, text, note = "", { delay = 55, after = 500 } = {}) {
      const { target, x, y } = await locate(selector);
      if ((await target.getAttribute("type"))?.toLowerCase() === "password") {
        throw new Error(`${selector} is a password field. Log in beforehand and use STORAGE_STATE.`);
      }
      await page.waitForTimeout(400);
      log("fill", { x, y, selector, note, at: await press(x, y) }); // the typed text is not logged
      await target.fill("");
      await target.pressSequentially(text, { delay });
      await page.waitForTimeout(after);
    },
    async scroll(deltaY, note = "", { duration = 800, after = 400 } = {}) {
      log("scroll", { x: SIZE.width / 2, y: SIZE.height / 2, note });
      await page.mouse.move(SIZE.width / 2, SIZE.height / 2);
      const count = Math.max(1, Math.round(duration / 40));
      for (let i = 0; i < count; i++) {
        await page.mouse.wheel(0, deltaY / count);
        await page.waitForTimeout(40);
      }
      await page.waitForTimeout(after);
    },
  };

  if (!dryRun) mkdirSync(rawDir, { recursive: true });
  await steps(api);
  if (segments.length > 0) segments.at(-1).video_end_ms = now();
  await context.close(); // finishes writing the video

  if (dryRun) {
    console.log("\nDry run passed: every step worked. Nothing was saved.");
  } else {
    const webm = path.join(rawDir, "recording.webm");
    renameSync(await video.path(), webm);
    const result = { app_url: APP_URL.split(/[?#]/)[0], ...SIZE, video_start_epoch_ms: videoStartMs, segments, moments };
    writeFileSync(path.join(here, "moments.json"), JSON.stringify(result, null, 2) + "\n", "utf8");
    const mp4 = path.join(rawDir, "recording.mp4");
    console.log(`\nSaved ${webm} and moments.json`);
    console.log("Next, convert it to constant 30 fps (Remotion needs this for exact seeking):");
    console.log(`ffmpeg -y -i "${webm}" -r 30 -c:v libx264 -crf 16 -pix_fmt yuv420p -an -movflags +faststart "${mp4}"`);
  }
} catch (err) {
  // An earlier good take (recording.webm + moments.json) is left as it was.
  console.error(`\nRecording failed: ${err.message}`);
  process.exitCode = 1;
  await Promise.all(browser.contexts().map((c) => c.close()));
  await video?.delete().catch(() => {});
} finally {
  await browser.close();
}
