"use client";
// String of rooftop lights across the top of Focus: at least 5 bulbs, or one per round when there are more.
// Lit bulbs glow warm gold; unlit bulbs are pale gray-blue and drawn in full with room for their glow.

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cx } from "@/components/utils/cx";
import { stringLightPoints } from "@/lib/rooftop";

export function FocusLights({ lit, className }: { lit: boolean[]; className?: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1440);
  const rawId = useId();
  const glowId = `fc-sl-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(320, Math.round(el.clientWidth)));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const small = width < 900;
  const bulbs = useMemo(() => {
    const count = Math.max(5, lit.length);
    return Array.from({ length: count }, (_, index) => Boolean(lit[index]));
  }, [lit]);

  const geometry = useMemo(() => stringLightPoints(bulbs.length, width, small, -10, width + 10), [bulbs, width, small]);

  // Extra vertical room below the lowest sag point so bulbs (42px tall) and their halos are never clipped.
  const height = small ? 124 : 152;

  return (
    <div ref={wrapRef} className={cx("pointer-events-none w-full overflow-visible", className)} aria-hidden="true">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block h-auto w-full overflow-visible"
        preserveAspectRatio="xMidYMin meet"
      >
        <defs>
          <radialGradient id={glowId}>
            <stop offset="0" stopColor="#ffc670" stopOpacity="0.55" />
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
          const isLit = bulbs[index];
          return (
            <g key={index} transform={`translate(${point.x} ${point.y}) scale(${geometry.scale})`}>
              <circle cx={0} cy={26} r={58} fill={`url(#${glowId})`} opacity={isLit ? 1 : 0} />
              <rect x={-5} y={0} width={10} height={11} rx={2} fill="var(--wood-dark)" />
              <path
                d="M-6 11C-17 18-15 42 0 42S17 18 6 11Z"
                fill={isLit ? "var(--glow)" : "var(--bulb-off)"}
                opacity={isLit ? 1 : 0.92}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
