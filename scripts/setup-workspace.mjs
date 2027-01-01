#!/usr/bin/env node
// Creates (or completes) the Remotion + Playwright workspace for tutorials.
// Usage: node setup-workspace.mjs [workspace-dir]     default: ~/app-tutorials
//
// Safe to run again: it only adds what is missing and never overwrites a file.
// Everything is installed inside the workspace, except Playwright's Chromium,
// which goes to Playwright's own cache. It never uses sudo.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const skillDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workspace = path.resolve(process.argv[2] ?? path.join(os.homedir(), "app-tutorials"));

// Versions this skill was tested with.
const PACKAGE = {
  name: "app-tutorials",
  private: true,
  scripts: { dev: "remotion studio", typecheck: "tsc --noEmit" },
  dependencies: {
    "@remotion/cli": "4.0.550",
    "@remotion/media": "4.0.550",
    react: "19.3.1",
    "react-dom": "19.3.1",
    remotion: "4.0.550",
  },
  devDependencies: { "@types/react": "19.3.0", "@types/web": "0.0.166", playwright: "1.65.2", typescript: "5.9.3" },
};
const TSCONFIG = {
  compilerOptions: {
    target: "ES2018",
    module: "Preserve",
    moduleResolution: "Bundler",
    resolveJsonModule: true,
    jsx: "react-jsx",
    strict: true,
    noEmit: true,
    lib: ["ES2022"],
    esModuleInterop: true,
    skipLibCheck: true,
  },
  include: ["src"],
};
const ROOT = `import React from "react";
import { Composition } from "remotion";
import { calculateTutorialMetadata, Tutorial } from "./app-tutorial/Tutorial";
import type { PersianFont } from "./app-tutorial/RtlSubtitle";
import tutorials from "./tutorials.json";

// prepare-public.mjs adds each tutorial to tutorials.json.
export const Root: React.FC = () => (
  <>
    {(tutorials as { slug: string; font: PersianFont }[]).map(({ slug, font }) => (
      <Composition
        key={slug}
        id={\`Tutorial-\${slug}\`}
        component={Tutorial}
        calculateMetadata={calculateTutorialMetadata}
        defaultProps={{ slug, font, plan: null, captions: [] }}
        durationInFrames={1}
        fps={30}
        width={1920}
        height={1080}
      />
    ))}
  </>
);
`;
const INDEX = `import { registerRoot } from "remotion";
import { Root } from "./Root";

registerRoot(Root);
`;
const GITIGNORE = `node_modules
public/tutorials
tutorials/*/raw
tutorials/*/out
# Saved logins: never commit
auth/
*storage-state*.json
`;

const fail = (message) => {
  console.error(`Error: ${message}`);
  process.exit(1);
};
const run = (command, args, options = {}) =>
  // npm and npx are .cmd files on Windows and need a shell there.
  execFileSync(command, args, { cwd: workspace, stdio: "inherit", shell: process.platform === "win32", ...options });
const add = (name, content) => {
  const target = path.join(workspace, name);
  if (existsSync(target)) return;
  mkdirSync(path.dirname(target), { recursive: true });
  if (typeof content === "string") writeFileSync(target, content, "utf8");
  else copyFileSync(content.copy, target);
  console.log(`created  ${name}`);
};
const json = (value) => JSON.stringify(value, null, 2) + "\n";

// 1. System tools. These need the user, so they are checked first.
if (Number(process.versions.node.split(".")[0]) < 20) fail(`Node.js 20 or newer is needed (found ${process.version})`);
const missing = ["ffmpeg", "ffprobe"].filter((tool) => {
  try {
    execFileSync(tool, ["-version"], { stdio: "ignore" });
    return false;
  } catch {
    return true;
  }
});
if (missing.length > 0) {
  const install = { linux: "sudo apt install ffmpeg", darwin: "brew install ffmpeg", win32: "winget install Gyan.FFmpeg" };
  fail(`${missing.join(" and ")} not found. Ask the user to run: ${install[process.platform] ?? "see ffmpeg.org"}`);
}

// 2. Files. A folder that holds something else is left alone.
const packageFile = path.join(workspace, "package.json");
if (existsSync(packageFile)) {
  const { dependencies = {}, devDependencies = {} } = JSON.parse(readFileSync(packageFile, "utf8"));
  if (!dependencies.remotion && !devDependencies.remotion) fail(`${workspace} is another project. Choose another folder.`);
  if (!existsSync(path.join(workspace, "src", "tutorials.json"))) {
    fail(`${workspace} is the user's own Remotion project. Set it up by hand, as SKILL.md describes.`);
  }
} else if (existsSync(workspace) && readdirSync(workspace).length > 0) {
  fail(`${workspace} is not empty. Choose another folder.`);
}
mkdirSync(workspace, { recursive: true });
add("package.json", json(PACKAGE));
add("tsconfig.json", json(TSCONFIG));
add(".gitignore", GITIGNORE);
add("src/index.ts", INDEX);
add("src/Root.tsx", ROOT);
add("src/tutorials.json", "[]\n");
for (const name of readdirSync(path.join(skillDir, "templates")).filter((n) => n.endsWith(".tsx"))) {
  add(`src/app-tutorial/${name}`, { copy: path.join(skillDir, "templates", name) });
}

// 3. Packages.
const installed = (name) => existsSync(path.join(workspace, "node_modules", name, "package.json"));
if (!["remotion", "@remotion/cli", "@remotion/media", "react", "playwright", "typescript"].every(installed)) {
  console.log("installing npm packages ...");
  run("npm", ["install", "--no-audit", "--no-fund", "--loglevel=error"]);
}

// 4. Browsers: one for recording, one for rendering.
const require = createRequire(packageFile);
const opens = async () => {
  try {
    await (await require("playwright").chromium.launch()).close();
    return true;
  } catch (err) {
    return /Executable doesn't exist/.test(err.message) ? false : fail(`Chromium does not start: ${err.message}`);
  }
};
if (!(await opens())) {
  console.log("downloading Chromium for Playwright ...");
  run("npx", ["playwright", "install", "chromium"]);
  if (!(await opens())) fail("Chromium was downloaded but still does not start");
}
run("npx", ["remotion", "browser", "ensure"], { stdio: ["ignore", "ignore", "inherit"] });

console.log(`\nWorkspace ready: ${workspace}`);
