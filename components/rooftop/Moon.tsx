"use client";
import { useId } from "react";

/** Moon at night and sun by day, centred on (0, 0). It draws only and never moves itself. */
export function Moon({ scale = 1 }: { scale?: number }) {
  const rawId = useId();
  const glowId = `rt-mg-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <g transform={scale === 1 ? undefined : `scale(${scale})`}>
      <defs>
        <radialGradient id={glowId}>
          <stop offset="0.2" stopColor="#ffe9c0" stopOpacity="0.42" />
          <stop offset="1" stopColor="#ffe9c0" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="night">
        <circle cx={0} cy={0} r={200} fill={`url(#${glowId})`} />
        <circle cx={0} cy={0} r={62} fill="#fbe7bf" />
        <path d="M18-59A62 62 0 1 1-47 41A66 66 0 0 0 18-59Z" fill="#e9c795" opacity={0.55} />
        <g>
          <circle cx={-18} cy={-20} r={12} fill="#e6c08c" />
          <circle cx={16} cy={8} r={8} fill="#e6c08c" />
          <circle cx={-6} cy={28} r={6} fill="#e6c08c" />
          <circle cx={28} cy={-26} r={5} fill="#e6c08c" />
          <circle cx={-34} cy={8} r={4} fill="#e6c08c" />
        </g>
      </g>
      <g className="day">
        <circle cx={0} cy={0} r={200} fill={`url(#${glowId})`} />
        <circle cx={0} cy={0} r={54} fill="#ffe08a" />
        <path d="M20-50A54 54 0 1 1-46 28A62 62 0 0 0 20-50Z" fill="#f9bd5f" opacity={0.7} />
      </g>
    </g>
  );
}
