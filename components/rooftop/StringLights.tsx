"use client";
import { useId, useMemo } from "react";
import { stringLightPoints } from "@/lib/rooftop";

/** String of bulbs across a width; each boolean in `lit` lights its matching bulb. */
export function StringLights({
  lit,
  width = 900,
  small = width < 900,
  startX = -10,
  endX = width + 10,
}: {
  lit: boolean[];
  width?: number;
  small?: boolean;
  startX?: number;
  endX?: number;
}) {
  const rawId = useId();
  const glowId = `rt-sl-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const geometry = useMemo(
    () => stringLightPoints(lit.length, width, small, startX, endX),
    [lit.length, width, small, startX, endX],
  );

  return (
    <g>
      <defs>
        <radialGradient id={glowId}>
          <stop offset="0" stopColor="#ffc670" stopOpacity="0.5" />
          <stop offset="1" stopColor="#ffc670" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path
        d={geometry.wirePath}
        fill="none"
        stroke="var(--wood-dark)"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {geometry.points.map((point, index) => {
        const isLit = lit[index];
        return (
          <g key={index} transform={`translate(${point.x} ${point.y}) scale(${geometry.scale})`}>
            <circle cx={0} cy={26} r={58} fill={`url(#${glowId})`} opacity={isLit ? 1 : 0} />
            <rect x={-5} y={0} width={10} height={11} rx={2} fill="var(--wood-dark)" />
            <path
              d="M-6 11C-17 18-15 42 0 42S17 18 6 11Z"
              fill={isLit ? "var(--glow)" : "var(--wall-dark)"}
              stroke="var(--wood-dark)"
              strokeWidth={1.5}
              opacity={isLit ? 1 : 0.7}
            />
          </g>
        );
      })}
    </g>
  );
}
