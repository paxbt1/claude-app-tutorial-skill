import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";

/** x/y are recording pixels (1920x1080); frame is on the FINAL timeline. */
export type ClickEvent = { frame: number; x: number; y: number };

export type ClickRippleProps = {
  clicks: ClickEvent[];
  color?: string;
  /** Final ring diameter in px. */
  size?: number;
  durationInFrames?: number;
};

/**
 * Expanding rings at recorded click positions.
 * Render it INSIDE the zoomed layer that holds the recording, so that the rings
 * stay on their target while the camera moves.
 */
export const ClickRipple: React.FC<ClickRippleProps> = ({
  clicks,
  color = "#f97316",
  size = 130,
  durationInFrames = 22,
}) => {
  const frame = useCurrentFrame();

  const ring = (age: number, delay: number, scaleTo: number, width: number) => {
    const progress = interpolate(age, [delay, durationInFrames], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.cubic),
    });
    // Fades late, so that the ring is still clear when it is large.
    const fade = interpolate(age, [durationInFrames * 0.4, durationInFrames], [1, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    return (
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: "50%",
          border: `${width}px solid ${color}`,
          // The white edge keeps the ring visible on a button of the same colour.
          boxShadow: "0 0 0 2px rgba(255, 255, 255, 0.85), inset 0 0 0 2px rgba(255, 255, 255, 0.85)",
          opacity: age < delay ? 0 : fade,
          scale: String(0.15 + progress * (scaleTo - 0.15)),
        }}
      />
    );
  };

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {clicks.map((click, i) => {
        const age = frame - click.frame;
        if (age < 0 || age >= durationInFrames) return null;
        return (
          <div
            key={`${click.frame}-${i}`}
            style={{
              position: "absolute",
              left: click.x - size / 2,
              top: click.y - size / 2,
              width: size,
              height: size,
            }}
          >
            <div
              style={{
                position: "absolute",
                inset: size * 0.36,
                borderRadius: "50%",
                backgroundColor: color,
                opacity: interpolate(age, [0, durationInFrames * 0.7], [0.55, 0], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                }),
              }}
            />
            {ring(age, 0, 1, 6)}
            {ring(age, 5, 0.75, 4)}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
