import React, { useLayoutEffect, useRef, useState } from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { fontStack, PersianFontFace, rtlText, usePersianFont, type PersianFont } from "./RtlSubtitle";

export type Focus = { x: number; y: number; zoom: number };

const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(Math.max(min, max), v));

/**
 * Camera for a focus point: centres it, but never shows past the recording's
 * edges. Use with `transformOrigin: "0 0"`, `translate` and `scale`.
 */
export const getCamera = (focus: Focus, width: number, height: number) => {
  const scale = Math.max(1, focus.zoom);
  return {
    scale,
    tx: clamp(width / 2 - focus.x * scale, width - width * scale, 0),
    ty: clamp(height / 2 - focus.y * scale, height - height * scale, 0),
  };
};

/** Where a recording pixel ends up on screen for a given focus. */
export const toScreen = (focus: Focus, width: number, height: number) => {
  const { scale, tx, ty } = getCamera(focus, width, height);
  return { x: focus.x * scale + tx, y: focus.y * scale + ty };
};

export type CalloutBadgeProps = {
  text: string;
  /** Optional step number or short title, shown above the text. */
  label?: string;
  /** SCREEN position to point at: toScreen(focus, width, height). */
  x: number;
  y: number;
  startFrame: number;
  endFrame: number;
  /** e.g. staticFile("tutorials/my-app/fonts") */
  fontDir: string;
  font?: PersianFont;
  accent?: string;
  /** Gap between the focus point and the badge, in px. */
  offset?: number;
  /** Minimum distance from the top, left and right edges. */
  safeMargin?: number;
  /** Space kept free at the bottom for the subtitle. */
  bottomReserved?: number;
  maxWidth?: number;
};

/** Render it OUTSIDE the zoomed layer, so that its text is never scaled. */
export const CalloutBadge: React.FC<CalloutBadgeProps> = ({
  text,
  label,
  x,
  y,
  startFrame,
  endFrame,
  fontDir,
  font = "vazirmatn",
  accent = "#3b82f6",
  offset = 120,
  safeMargin = 60,
  bottomReserved = 230,
  maxWidth = 620,
}) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const fontReady = usePersianFont(font);
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const visible = frame >= startFrame && frame < endFrame;

  // offsetWidth/Height ignore CSS scaling, so this is right in the Studio too.
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) setBox({ w: el.offsetWidth, h: el.offsetHeight });
  }, [fontReady, visible, text, label, maxWidth]);

  // Above the target when there is room, otherwise below; then clamp.
  const above = y - offset - box.h;
  const left = clamp(x - box.w / 2, safeMargin, width - safeMargin - box.w);
  const top = clamp(
    above >= safeMargin ? above : y + offset,
    safeMargin,
    height - bottomReserved - box.h,
  );

  const options = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
  const enter = interpolate(frame, [startFrame, startFrame + 10], [0, 1], {
    ...options,
    easing: Easing.bezier(0.34, 1.4, 0.64, 1),
  });
  const fade = Math.min(
    interpolate(frame, [startFrame, startFrame + 5], [0, 1], options),
    interpolate(frame, [endFrame - 8, endFrame], [1, 0], options),
  );

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <PersianFontFace font={font} fontDir={fontDir} />
      {visible ? (
        <div
          ref={ref}
          dir="rtl"
          lang="fa"
          style={{
            position: "absolute",
            left,
            top,
            width: "max-content",
            maxWidth,
            boxSizing: "border-box",
            padding: "14px 28px",
            borderRadius: 18,
            borderRight: `8px solid ${accent}`,
            backgroundColor: "rgba(255, 255, 255, 0.97)",
            boxShadow: "0 12px 40px rgba(10, 13, 22, 0.3)",
            color: "#10131c",
            fontFamily: fontStack(font),
            lineHeight: 1.6,
            textAlign: "right",
            opacity: fade,
            scale: String(0.85 + enter * 0.15),
          }}
        >
          {label ? (
            <div
              style={{
                unicodeBidi: "plaintext",
                textAlign: "right",
                fontSize: 24,
                fontWeight: 700,
                color: accent,
              }}
            >
              {rtlText(label)}
            </div>
          ) : null}
          <div
            style={{
              unicodeBidi: "plaintext",
              textAlign: "right",
              fontSize: 34,
              fontWeight: 700,
              textWrap: "balance",
            }}
          >
            {rtlText(text)}
          </div>
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
