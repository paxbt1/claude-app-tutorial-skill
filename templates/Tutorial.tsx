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
