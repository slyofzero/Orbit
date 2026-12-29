"use client";
// The Programming page's picture: a red clay floor with a kolam, drawn in rice powder round rows of dots. The line goes
// round one more ring of dots as questions are solved, and closes when all of them are (lib/kolam.ts).

import { useMemo } from "react";
import { cx } from "@/components/utils/cx";
import { kolam } from "@/lib/kolam";

const REACH = 12;
const ROWS = 2;

export function KolamFloor({ solved, total, className }: { solved: number; total: number; className?: string }) {
  const { dots, lines } = useMemo(() => kolam(REACH, ROWS, total ? solved / total : 0), [solved, total]);
  const wide = REACH * 2 + 3;
  const high = ROWS * 2 + 2.4;
  return (
    <div
      role="img"
      aria-label={`A kolam that grows with every solved question: ${solved} of ${total} solved`}
      className={cx("px-4 py-3", className)}
    >
      <svg viewBox={`${-wide} ${-high} ${wide * 2} ${high * 2}`} className="block w-full" aria-hidden="true">
        {dots.map((dot) => (
          <circle
            key={`${dot.x},${dot.y}`}
            cx={dot.x}
            cy={dot.y}
            r={dot.done ? 0.17 : 0.13}
            fill="var(--cream)"
            opacity={dot.done ? 1 : 0.45}
          />
        ))}
        {lines.map((line) => (
          <path
            key={line.slice(0, 24)}
            d={line}
            pathLength={1}
            fill="none"
            stroke="var(--cream)"
            strokeWidth={0.15}
            strokeLinecap="round"
            className="kolam-line"
          />
        ))}
      </svg>
    </div>
  );
}
