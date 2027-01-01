import React, { useEffect, useState } from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  useCurrentFrame,
  useDelayRender,
  useVideoConfig,
} from "remotion";

/** One entry of captions.json. Times are on the FINAL video timeline. */
export type Caption = { start_ms: number; end_ms: number; text: string };

export type PersianFont = "yekan-bakh" | "vazir" | "vazirmatn";

/**
 * Private family names, so that a copy of a font installed on this machine can
 * never hide a bundled file that failed to load. Static files cover a weight
 * range, so that the browser never fakes a weight.
 */
const FONTS: Record<PersianFont, { family: string; files: { name: string; weight: string }[] }> = {
  "yekan-bakh": {
    family: "YekanBakhTutorial",
    files: [
      { name: "YekanBakhNoEn-SemiBold.woff2", weight: "100 600" },
      { name: "YekanBakhNoEn-Bold.woff2", weight: "700 900" },
    ],
  },
  vazir: {
    family: "VazirTutorial",
    files: [
      { name: "Vazir-Medium.woff2", weight: "100 600" },
      { name: "Vazir-Bold.woff2", weight: "700 900" },
    ],
  },
  vazirmatn: {
    family: "VazirmatnTutorial",
    files: [{ name: "Vazirmatn.woff2", weight: "100 900" }],
  },
};

/** Yekan Bakh NoEn has no Latin letters, % or @: those come from Vazirmatn. */
const withFallback = (font: PersianFont) =>
  font === "vazirmatn" ? [FONTS.vazirmatn] : [FONTS[font], FONTS.vazirmatn];

export const fontStack = (font: PersianFont): string =>
  withFallback(font)
    .map((f) => `"${f.family}"`)
    .join(", ");

/** Holds the render until the font has loaded. Returns true once text can be measured. */
export const usePersianFont = (font: PersianFont): boolean => {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const [handle] = useState(() => delayRender(`Loading font ${font}`));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const wanted = withFallback(font).flatMap((f) =>
      [600, 700].map(async (weight) => {
        const faces = await document.fonts.load(`${weight} 40px "${f.family}"`, "سلام Aa");
        if (faces.length === 0) throw new Error(`@font-face for ${f.family} was not found`);
      }),
    );
    Promise.all(wanted)
      .then(() => setReady(true))
      .catch((err) => cancelRender(err));
  }, [cancelRender, font]);

  // Runs after the re-render with ready=true, so measured layouts are final.
  useEffect(() => {
    if (ready) continueRender(handle);
  }, [ready, handle, continueRender]);

  return ready;
};

/** `fontDir` is the public folder that holds the font files. */
export const PersianFontFace: React.FC<{ font: PersianFont; fontDir: string }> = ({ font, fontDir }) => (
  <style>
    {withFallback(font)
      .flatMap(({ family, files }) =>
        files.map(
          ({ name, weight }) => `@font-face {
    font-family: "${family}";
    src: url("${fontDir}/${name}") format("woff2");
    font-weight: ${weight};
    font-style: normal;
    font-display: block;
  }`,
        ),
      )
      .join("\n")}
  </style>
);

const PERSIAN = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const RLM = "\u200F";

/**
 * `unicode-bidi: plaintext` takes each line's direction from its first strong
 * letter and ignores dir="rtl". A Persian line that opens with an English word
 * ("Dashboard را باز کنید") would therefore be laid out left to right. An
 * invisible right-to-left mark at the start of each Persian line prevents that.
 */
export const rtlText = (text: string): string =>
  text
    .split("\n")
    .map((line) => (PERSIAN.test(line) ? RLM + line : line))
    .join("\n");

export type RtlSubtitleProps = {
  captions: Caption[];
  /** e.g. staticFile("tutorials/my-app/fonts") */
  fontDir: string;
  font?: PersianFont;
  fontSize?: number;
  /** Distance from the bottom edge, in px. */
  bottomMargin?: number;
  maxWidth?: number;
  /** Length of the fade/slide at each end, in frames. */
  transitionFrames?: number;
};

export const RtlSubtitle: React.FC<RtlSubtitleProps> = ({
  captions,
  fontDir,
  font = "vazirmatn",
  fontSize = 42,
  bottomMargin = 64,
  maxWidth = 1400,
  transitionFrames = 6,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  usePersianFont(font);

  const toFrame = (ms: number) => Math.round((ms / 1000) * fps);
  const active = captions.find(
    (c) => frame >= toFrame(c.start_ms) && frame < toFrame(c.end_ms),
  );

  let pill: React.ReactNode = null;
  if (active) {
    const start = toFrame(active.start_ms);
    const end = toFrame(active.end_ms);
    // Very short captions get a shorter transition, so they still reach 100%.
    const t = Math.max(1, Math.min(transitionFrames, Math.floor((end - start) / 3)));
    const options = {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.bezier(0.16, 1, 0.3, 1),
    } as const;
    const enter = interpolate(frame, [start, start + t], [0, 1], options);
    const exit = interpolate(frame, [end - t, end], [1, 0], options);

    pill = (
      <div
        dir="rtl"
        lang="fa"
        style={{
          unicodeBidi: "plaintext",
          fontFamily: fontStack(font),
          fontSize,
          fontWeight: 600,
          lineHeight: 1.65,
          color: "#ffffff",
          textAlign: "center",
          whiteSpace: "pre-line",
          textWrap: "balance",
          maxWidth,
          padding: "12px 36px",
          borderRadius: 22,
          backgroundColor: "rgba(10, 13, 22, 0.82)",
          boxShadow: "0 8px 30px rgba(0, 0, 0, 0.28)",
          opacity: Math.min(enter, exit),
          translate: `0px ${(1 - enter) * 16}px`,
        }}
      >
        {rtlText(active.text)}
      </div>
    );
  }

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <PersianFontFace font={font} fontDir={fontDir} />
      <AbsoluteFill
        style={{
          justifyContent: "flex-end",
          alignItems: "center",
          paddingBottom: bottomMargin,
        }}
      >
        {pill}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
