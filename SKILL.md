---
name: app-tutorial
description: >-
  Records web app walkthroughs with Playwright and turns them into polished Persian (RTL) tutorial
  videos with Remotion: zooms, click ripples, callouts, local sound effects, synced subtitles and an
  SRT file. Use when the user wants to record an app walkthrough or screen demo, make a Persian/Farsi
  video tutorial with subtitles, get a narration script for an app tutorial, or continue to Phase 2
  after putting their own voiceover files in tutorials/<slug>/audio/. NO TTS is ever generated: the
  user always supplies the voiceover.
---

# App Tutorial

Two phases, with a mandatory stop between them while the user makes the voiceover.

| State of `tutorials/<slug>/audio/` | Run |
| --- | --- |
| Missing or empty | **Phase 1**: plan, record, export the narration pack, then stop |
| Contains audio files | **Phase 2**: sync, build, subtitles, review, render |

`SKILL_DIR` below is the folder that holds this file (normally `~/.claude/skills/app-tutorial`).
Talk to the user in Persian unless they write in another language.

## Hard Rules

- **No TTS.** Never call a TTS API, a local TTS model or any voice-generation tool. Never create placeholder spoken audio.
- **Persian text.** Callouts and subtitles always use `dir="rtl"`, a font from `assets/fonts/` (see [Fonts](#fonts)), `unicode-bidi: plaintext` and bottom safe margins. Pass text through `rtlText()` from `RtlSubtitle.tsx`: `plaintext` ignores `dir`, so a Persian line that opens with an English word would otherwise run left to right.
- **Sound effects.** Use only the files in `assets/sfx/`, copied to `public/tutorials/<slug>/sfx/` and loaded with `staticFile()`. Keep their volume between `0.18` and `0.32`, below the voice.
- **Secrets.** Never log or type a real password or secret on camera. Use a demo account or a saved Playwright `storageState`. The user logs in themselves. Keep `storageState` files out of git.
- **Outputs.** Always deliver both `out/final.mp4` and `out/subtitles.srt`.
- **Existing setup.** Do not reinstall or upgrade Remotion or Playwright, and do not install Python or GPU packages. If something is missing, ask first.
- **Learning.** When the user gives timestamped edits and asks to save a preference, append it as one rule to [Learned Preferences](#learned-preferences). Read that section before every phase: it overrides the defaults here.

## Workspace Layout

Work inside the user's Remotion project. If the current folder has no `remotion` dependency, ask which project to use; do not create one unasked.

```text
<remotion-project>/
  tutorials/<slug>/
    record.mjs              copy of scripts/record-template.mjs, edited for this app
    raw/                    recording.webm, recording.mp4
    moments.json            recorded actions with timestamps and coordinates
    narration.md            Persian script for the user's voice tool
    narration-segments.json
    audio/                  the user's voiceover: 01.wav, 02.wav ... or full.wav
    audio-manifest.json
    audio-splits.json       only for a single full.* file
    sync-plan.json
    captions.json
    out/                    raw-render.mp4, final.mp4, subtitles.srt
  public/tutorials/<slug>/  copies that Remotion reads: fonts/, sfx/, audio/, recording.mp4, JSON files
  src/app-tutorial/         the three templates and Tutorial.tsx, shared by all tutorials
```

## Phase 1 — Plan, Record, and Export Narration Pack

Runs when `tutorials/<slug>/audio/` is missing or empty.

1. **Confirm** the target URL, the demo account or `storageState`, and the steps to show. Ask only for what is missing. If the steps would change real data (send, buy, delete), confirm that too.
2. **Write the recorder.** Copy `SKILL_DIR/scripts/record-template.mjs` to `tutorials/<slug>/record.mjs` and edit `CONFIG` and `steps()`. Call `segment("01")`, `segment("02")` ... where each narration segment begins. Write one action per idea, and keep pauses of 400–700 ms around key clicks (the `click` helper does this).
3. **Test the selectors** before the clean take. Inspect the page to find them; prefer roles, labels and test ids over CSS classes. Then run the whole flow without recording:
   `node tutorials/<slug>/record.mjs --dry-run`
   It performs every step for real, so reset the demo data afterwards if needed.
4. **Record** the clean take at 1920x1080: `node tutorials/<slug>/record.mjs`. This writes `raw/recording.webm` and `moments.json`. Time each segment for its narration: Persian voiceover runs at about 2 to 2.5 words per second, so add `pause()` where the text needs longer.
5. **Convert** to constant 30 fps:
   ```bash
   ffmpeg -y -i tutorials/<slug>/raw/recording.webm -r 30 -c:v libx264 -crf 16 -pix_fmt yuv420p -an -movflags +faststart tutorials/<slug>/raw/recording.mp4
   ```
   Extract a few frames and look at them: no error pages, no private data, no half-loaded screens.
6. **Write `narration-segments.json`** in the shape of `templates/narration-schema.json`.
   - Take `video_start_ms` and `video_end_ms` from `segments` in `moments.json`.
   - `recommended_max_sec` is the clip length in seconds, minus 0.5, rounded down.
   - `focus` is in recording pixels. Use the `x`/`y` of the segment's main action with a zoom of 1.3 to 1.7, or `960, 540, 1` for a full view.
   - `callout_text` is a few words, not the narration.
7. **Write `narration.md`** from `templates/narration-template.md`. Natural spoken Persian, no Markdown or stage directions inside the text blocks, numbers and abbreviations written the way they are spoken. Each text must match `narration_text` exactly and fit `recommended_max_sec`.

### MANDATORY STOP

Do **not** build or render the video yet. Print the paths of `narration.md`, `narration-segments.json` and `raw/recording.mp4`, then ask the user to put their voiceover in `tutorials/<slug>/audio/` and come back for Phase 2. Either form works:

- one file per segment: `01.wav`, `02.wav`, ... (also mp3, m4a, ogg, flac)
- one file for the whole script: `full.wav`

## Phase 2 — Sync User Audio, Build Remotion Composition, Export Subtitles & Video

Runs when `tutorials/<slug>/audio/` contains audio files.

### 1. Measure the audio

`node SKILL_DIR/scripts/build-audio-manifest.mjs tutorials/<slug>`

### 2. Only for a single `full.*` file: find the segment boundaries

Check for a local `faster-whisper`: `python3 -c "import faster_whisper"`.

- **Installed:** transcribe with `word_timestamps=True`. Use a model that is already downloaded (see [Environment Notes](#environment-notes)); never download one without asking. Save this as a temporary script and run `python3 <script> <model-folder> <audio> <words.json>`:
  ```python
  import json, sys
  from faster_whisper import WhisperModel
  model = WhisperModel(sys.argv[1], device="cpu", compute_type="int8", local_files_only=True)
  parts, _ = model.transcribe(sys.argv[2], language="fa", word_timestamps=True)
  words = [{"start_ms": round(w.start * 1000), "end_ms": round(w.end * 1000), "text": w.word.strip()}
           for p in parts for w in p.words]
  json.dump(words, open(sys.argv[3], "w", encoding="utf8"), ensure_ascii=False, indent=1)
  ```
  Match the words to each `narration_text` in order, allowing for recognition errors, and put each boundary in the middle of the silence between two segments.
- **Not installed:** do not install it. Ask the user for the split times or for one file per segment.

Write the result to `audio-splits.json`: `[{ "id": "01", "start_ms": 0, "end_ms": 5200 }, ...]`

### 3. Compute the sync plan

`node SKILL_DIR/scripts/sync-plan.mjs tutorials/<slug>`

Audio shorter than its clip: the idle tail is cut, never before the last action, then the clip speeds up to at most 1.15x. Audio longer than its clip: the clip slows down to at least 0.78x, then the last frame is held (`freeze_tail_ms`), so the voice is never cut off.

Read the warnings. Tell the user about any freeze longer than about 2 seconds and suggest a shorter text or a longer take.

### 4. Write `captions.json`

`[{ "start_ms", "end_ms", "text" }]` on the final timeline.

- Use the user's own text (`narration_text`), never a raw transcript. If the voice clearly says something else, ask which is right.
- Split at punctuation or between phrases: at most about 75 characters and 1 to 6 seconds each.
- Spread a segment's captions between its `audio.start_ms` and `audio.end_ms` in `sync-plan.json`, in proportion to their length in characters. With `faster-whisper`, use the real word times instead: `audio.start_ms + word_ms - audio.offset_ms`.
- Captions must not overlap.

Then run `node SKILL_DIR/scripts/generate-srt.mjs tutorials/<slug>` to get `out/subtitles.srt`.

### 5. Copy the assets

With Node's `fs.cpSync` or the shell, copy into `public/tutorials/<slug>/`:

| From | To |
| --- | --- |
| `SKILL_DIR/assets/fonts/Vazirmatn.woff2` and the files of the chosen font | `fonts/` |
| `SKILL_DIR/assets/sfx/*.wav` | `sfx/` |
| `tutorials/<slug>/raw/recording.mp4` | `recording.mp4` |
| `tutorials/<slug>/audio/*` | `audio/` |
| `tutorials/<slug>/sync-plan.json`, `captions.json` | same names; copy again after every change |

### 6. Build the composition

Copy the three `templates/*.tsx` files to `src/app-tutorial/` and add `Tutorial.tsx` there. If these files already exist, keep the user's changes. The composition needs `@remotion/media`; if the project does not have it, ask before running `npx remotion add @remotion/media`.

This is the tested starting point. It reads everything from the JSON files, so one component serves every tutorial. Adapt the look to the app.

```tsx
// src/app-tutorial/Tutorial.tsx
import { Audio, Video } from "@remotion/media";
import React from "react";
import {
  AbsoluteFill,
  Easing,
  Freeze,
  interpolate,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
  type CalculateMetadataFunction,
} from "remotion";
import { CalloutBadge, getCamera, toScreen, type Focus } from "./CalloutBadge";
import { ClickRipple } from "./ClickRipple";
import { RtlSubtitle, type Caption, type PersianFont } from "./RtlSubtitle";

type Segment = {
  id: string;
  title: string;
  callout_text: string;
  focus: Focus;
  playback_rate: number;
  source_start_frame: number;
  freeze_source_frame: number;
  start_frame: number;
  end_frame: number;
  duration_frames: number;
  play_frames: number;
  freeze_frames: number;
  audio: { file: string; offset_ms: number; duration_ms: number; start_frame: number } | null;
  events: { action: string; frame: number; x: number | null; y: number | null }[];
};
type Plan = {
  fps: number;
  width: number;
  height: number;
  total_frames: number;
  done_frame: number;
  segments: Segment[];
};
export type TutorialProps = {
  slug: string;
  font: PersianFont;
  plan: Plan | null;
  captions: Caption[];
};

const SFX_VOLUME = { click: 0.3, pop: 0.22, whoosh: 0.2, done: 0.28 };
const CAMERA_FRAMES = 22;
const CALLOUT_MAX_FRAMES = 105;
const FULL_VIEW: Focus = { x: 0, y: 0, zoom: 1 };

const file = (slug: string, name: string) => staticFile(`tutorials/${slug}/${name}`);

export const calculateTutorialMetadata: CalculateMetadataFunction<TutorialProps> = async ({ props }) => {
  const load = async (name: string) => {
    const res = await fetch(file(props.slug, name));
    if (!res.ok) throw new Error(`Cannot load ${name} for ${props.slug}: HTTP ${res.status}`);
    return res.json();
  };
  const plan: Plan = await load("sync-plan.json");
  const captions: Caption[] = await load("captions.json");
  return {
    props: { ...props, plan, captions },
    durationInFrames: plan.total_frames,
    fps: plan.fps,
    width: plan.width,
    height: plan.height,
  };
};

/** Glides from one segment's focus to the next, and back to full view at the end. */
const Camera: React.FC<{ plan: Plan; children: React.ReactNode }> = ({ plan, children }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const stops = [
    ...plan.segments.map((s) => ({ frame: s.start_frame, focus: s.focus })),
    { frame: plan.done_frame, focus: FULL_VIEW },
  ];
  const index = Math.max(0, stops.filter((s) => frame >= s.frame).length - 1);
  const from = getCamera(index === 0 ? FULL_VIEW : stops[index - 1].focus, width, height);
  const to = getCamera(stops[index].focus, width, height);
  const progress = interpolate(frame - stops[index].frame, [0, CAMERA_FRAMES], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.inOut(Easing.cubic),
  });
  const mix = (a: number, b: number) => a + (b - a) * progress;
  return (
    <AbsoluteFill
      style={{
        transformOrigin: "0 0",
        translate: `${mix(from.tx, to.tx)}px ${mix(from.ty, to.ty)}px`,
        scale: String(mix(from.scale, to.scale)),
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

const Sfx: React.FC<{ slug: string; name: keyof typeof SFX_VOLUME; frame: number }> = ({ slug, name, frame }) => (
  <Sequence name={`sfx ${name}`} from={frame} durationInFrames={20} layout="none">
    <Audio src={file(slug, `sfx/${name}.wav`)} volume={SFX_VOLUME[name]} />
  </Sequence>
);

export const Tutorial: React.FC<TutorialProps> = ({ slug, font, plan, captions }) => {
  const { fps, width, height } = useVideoConfig();
  if (!plan) return null;
  const recording = file(slug, "recording.mp4");
  const fontDir = file(slug, "fonts");
  const fill = { width, height };
  const presses = plan.segments
    .flatMap((s) => s.events)
    .flatMap((e) =>
      (e.action === "click" || e.action === "fill") && e.x !== null && e.y !== null
        ? [{ frame: e.frame, x: e.x, y: e.y }]
        : [],
    );

  return (
    <AbsoluteFill style={{ backgroundColor: "#0a0d16" }}>
      <Camera plan={plan}>
        {plan.segments.map((s) => (
          <React.Fragment key={s.id}>
            <Sequence name={`clip ${s.id}`} from={s.start_frame} durationInFrames={s.play_frames} premountFor={fps}>
              <Video src={recording} trimBefore={s.source_start_frame} playbackRate={s.playback_rate} muted style={fill} />
            </Sequence>
            {s.freeze_frames > 0 ? (
              <Sequence
                name={`hold ${s.id}`}
                from={s.start_frame + s.play_frames}
                durationInFrames={s.freeze_frames}
                premountFor={fps}
              >
                <Freeze frame={0}>
                  <Video src={recording} trimBefore={s.freeze_source_frame} muted style={fill} />
                </Freeze>
              </Sequence>
            ) : null}
          </React.Fragment>
        ))}
        <ClickRipple clicks={presses} />
      </Camera>

      {plan.segments.map((s, i) => {
        const previous = i === 0 ? FULL_VIEW : plan.segments[i - 1].focus;
        const moves =
          JSON.stringify(getCamera(previous, width, height)) !== JSON.stringify(getCamera(s.focus, width, height));
        const calloutStart = s.start_frame + (moves ? CAMERA_FRAMES : 8);
        const calloutEnd = Math.min(calloutStart + CALLOUT_MAX_FRAMES, s.end_frame, plan.done_frame);
        const showCallout = s.callout_text !== "" && calloutEnd - calloutStart > 20;
        const point = toScreen(s.focus, width, height);
        return (
          <React.Fragment key={s.id}>
            {s.audio ? (
              <Sequence
                name={`voice ${s.id}`}
                from={s.audio.start_frame}
                durationInFrames={Math.ceil((s.audio.duration_ms / 1000) * fps)}
                layout="none"
              >
                <Audio src={file(slug, `audio/${s.audio.file}`)} trimBefore={Math.round((s.audio.offset_ms / 1000) * fps)} />
              </Sequence>
            ) : null}
            {moves ? <Sfx slug={slug} name="whoosh" frame={s.start_frame} /> : null}
            {showCallout ? (
              <>
                <Sfx slug={slug} name="pop" frame={calloutStart} />
                <CalloutBadge
                  text={s.callout_text}
                  label={s.title === s.callout_text ? undefined : s.title}
                  x={point.x}
                  y={point.y}
                  startFrame={calloutStart}
                  endFrame={calloutEnd}
                  fontDir={fontDir}
                  font={font}
                />
              </>
            ) : null}
          </React.Fragment>
        );
      })}
      {presses.map((p, i) => (
        <Sfx key={i} slug={slug} name="click" frame={p.frame} />
      ))}
      <Sfx slug={slug} name="done" frame={plan.done_frame} />
      <RtlSubtitle captions={captions} fontDir={fontDir} font={font} />
    </AbsoluteFill>
  );
};
```

Register it in the project's root file, next to the existing compositions:

```tsx
<Composition
  id="Tutorial-<slug>"
  component={Tutorial}
  calculateMetadata={calculateTutorialMetadata}
  defaultProps={{ slug: "<slug>", font: "yekan-bakh", plan: null, captions: [] }}
  durationInFrames={1}
  fps={30}
  width={1920}
  height={1080}
/>
```

### 7. Check, then pause for review

1. If there is a `tsconfig.json`, run `npx tsc --noEmit`.
2. Render a few stills with `npx remotion still Tutorial-<slug> <file>.png --frame=<n>` and look at them: one during a zoom, one on a click, one with a callout, one with a subtitle that mixes Persian and English. Check that ripples sit on their targets and that nothing covers the action.
3. Confirm that `npx remotion studio` opens the composition.
4. **Stop and ask the user to review the preview** before the full render, unless they told you to render right away.

### 8. Render and normalize

```bash
npx remotion render Tutorial-<slug> tutorials/<slug>/out/raw-render.mp4 --codec=h264 --crf=18
```

```bash
ffmpeg -y -i tutorials/<slug>/out/raw-render.mp4 -c:v copy -af loudnorm=I=-16:TP=-1.5:LRA=11 -c:a aac -b:a 192k -ar 48000 -movflags +faststart tutorials/<slug>/out/final.mp4
```

Keep `-ar 48000`: `loudnorm` otherwise outputs a higher sample rate.

### 9. Verify and deliver

- `ffprobe` on `out/final.mp4`: one video stream (1920x1080, 30 fps), one audio stream, and a duration that matches `total_duration_ms` in `sync-plan.json`.
- `out/subtitles.srt`: not empty, valid UTF-8, last cue inside the video.
- Give the user both paths and ask for timestamped feedback. After an edit, rerun only the steps it affects.

## Fonts

| `font` value | Files in `assets/fonts/` | Notes |
| --- | --- | --- |
| `yekan-bakh` | `YekanBakhNoEn-SemiBold.woff2`, `YekanBakhNoEn-Bold.woff2` | Proprietary, so not in the public repository. Each user adds files they have licensed from fontiran.com. No Latin letters: English words are drawn in Vazirmatn |
| `vazir` | `Vazir-Medium.woff2`, `Vazir-Bold.woff2` | Free licence |
| `vazirmatn` | `Vazirmatn.woff2` (variable) | Free licence (OFL). Also the fallback for the other two, so always copy it |

Use the font that the user or [Learned Preferences](#learned-preferences) names. Otherwise use `yekan-bakh` if its files are present, and `vazirmatn` if not. Use one font for the whole video. Never commit or publish the Yekan Bakh files.

## Environment Notes

- If `SKILL_DIR/LOCAL.md` exists, read it: it lists working tool paths on this machine. Save machine-specific facts there, never in this file.
- The project's own Playwright comes first. If it has none, set `PLAYWRIGHT_MODULE` to the `node_modules/playwright` folder of another install.
- "Executable doesn't exist" means that this Playwright version wants another Chromium build. Use a version that matches, or ask before running `npx playwright install chromium`.
- If `Vazirmatn.woff2` is ever missing, get the variable font from github.com/rastikerdar/vazirmatn.

## Learned Preferences

<!-- One rule per line, newest last. Format: - (YYYY-MM-DD, <slug>) rule -->

_None yet._
