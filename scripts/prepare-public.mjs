#!/usr/bin/env node
// Copies everything Remotion reads for one tutorial into public/tutorials/<slug>/
// and registers the tutorial in src/tutorials.json. Run it again after every change.
// Usage: node prepare-public.mjs <tutorial-dir> [--font=yekan-bakh|vazir|vazirmatn]
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FONT_FILES = {
  "yekan-bakh": ["YekanBakhNoEn-SemiBold.woff2", "YekanBakhNoEn-Bold.woff2"],
  vazir: ["Vazir-Medium.woff2", "Vazir-Bold.woff2"],
  vazirmatn: [],
};
const fail = (message) => {
  console.error(`Error: ${message}`);
  process.exit(1);
};

const assets = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "assets");
const args = process.argv.slice(2);
const dirArg = args.find((a) => !a.startsWith("--"));
if (!dirArg) fail("usage: node prepare-public.mjs <tutorial-dir> [--font=...]");
const tutorialDir = path.resolve(dirArg);
const slug = path.basename(tutorialDir);
if (!/^[a-zA-Z0-9-]+$/.test(slug)) fail(`folder name "${slug}" may only hold a-z, 0-9 and "-"`);
const project = path.resolve(tutorialDir, "..", "..");
if (!existsSync(path.join(project, "package.json"))) fail(`no package.json in ${project}: expected <project>/tutorials/<slug>`);

const listFile = path.join(project, "src", "tutorials.json");
const list = existsSync(listFile) ? JSON.parse(readFileSync(listFile, "utf8")) : null;
const hasFont = (font) => FONT_FILES[font].every((f) => existsSync(path.join(assets, "fonts", f)));
const font =
  args.find((a) => a.startsWith("--font="))?.slice("--font=".length) ??
  list?.find((t) => t.slug === slug)?.font ??
  (hasFont("yekan-bakh") ? "yekan-bakh" : "vazirmatn");
if (!FONT_FILES[font]) fail(`unknown font "${font}". Use one of: ${Object.keys(FONT_FILES).join(", ")}`);
if (!hasFont(font)) fail(`the files of ${font} are not in ${path.join(assets, "fonts")}`);

const needed = ["raw/recording.mp4", "sync-plan.json", "captions.json", "audio"];
for (const name of needed) {
  if (!existsSync(path.join(tutorialDir, name))) fail(`missing ${path.join(tutorialDir, name)}`);
}

const target = path.join(project, "public", "tutorials", slug);
rmSync(target, { recursive: true, force: true }); // only ever holds copies
mkdirSync(path.join(target, "fonts"), { recursive: true });
for (const name of needed) cpSync(path.join(tutorialDir, name), path.join(target, path.basename(name)), { recursive: true });
cpSync(path.join(assets, "sfx"), path.join(target, "sfx"), { recursive: true });
for (const name of ["Vazirmatn.woff2", ...FONT_FILES[font]]) {
  cpSync(path.join(assets, "fonts", name), path.join(target, "fonts", name));
}

if (list) {
  const entry = list.find((t) => t.slug === slug);
  if (entry) entry.font = font;
  else list.push({ slug, font });
  writeFileSync(listFile, JSON.stringify(list, null, 2) + "\n", "utf8");
}
console.log(`Copied to ${target} (font: ${font})`);
console.log(list ? `Composition: Tutorial-${slug}` : `No src/tutorials.json: register Tutorial-${slug} in the project's root file.`);
