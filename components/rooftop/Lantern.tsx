"use client";
import { useId } from "react";

/** Hanging glass lantern with a candle flame inside and a warm night glow. */
export function Lantern() {
  const rawId = useId();
  const glowId = `rt-lg-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <g>
      <defs>
        <radialGradient id={glowId}>
          <stop offset="0" stopColor="#ffc670" stopOpacity="0.5" />
          <stop offset="1" stopColor="#ffc670" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path
        d="M0-60V0"
        fill="none"
        stroke="var(--wood-dark)"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={0} cy={44} r={130} fill={`url(#${glowId})`} className="night" />
      <rect x={-18} y={0} width={36} height={9} rx={3} fill="var(--wood-dark)" />
      <rect x={-21} y={9} width={42} height={54} rx={5} fill="var(--glow)" />
      <path d="M0 20Q11 36 0 52Q-11 36 0 20Z" fill="#fff6dc" />
      <path
        d="M-21 9V63M21 9V63M-8 9V63M8 9V63"
        fill="none"
        stroke="var(--wood-dark)"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x={-24} y={61} width={48} height={8} rx={3} fill="var(--wood-dark)" />
    </g>
  );
}
