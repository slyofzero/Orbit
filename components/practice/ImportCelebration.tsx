"use client";
// The short "loaded!" transition after questions or mocks are imported, whatever their type: the rooftop
// sky fades in, paper lanterns rise calmly, the counts fade up, then it dissolves into the tab that is now
// filled. It lives in the Practice page (not the onboarding it was started from), because the onboarding
// disappears the moment the first question lands. Calls `onDone` when it is over.
// With reduced motion it shows nothing and finishes at once. Animations: styles/animations/import-celebration.css.

import { useEffect, useRef, type CSSProperties } from "react";
import { City, Moon, Sky, Wall } from "@/components/rooftop";
import { txt } from "@/components/utils";

export const CELEBRATE_MS = 1800;

/** What was just loaded (the numbers `pack.import` returned, added up over every file). */
export interface Celebration {
  questions: number;
  mocks: number;
}

const LANTERNS = [
  { x: -72, y: 8, scale: 0.78, fill: "var(--brick)", delay: 0.08 },
  { x: 0, y: -10, scale: 1, fill: "var(--glow)", delay: 0.02 },
  { x: 72, y: 12, scale: 0.72, fill: "var(--brick)", delay: 0.14 },
];

const plural = (n: number, one: string, many = `${one}s`) => `**${n}** ${n === 1 ? one : many}`;

export function ImportCelebration({
  summary,
  onDone,
  duration = CELEBRATE_MS,
}: {
  summary: Celebration;
  onDone?: () => void;
  duration?: number; // ms
}) {
  const done = useRef(onDone);
  done.current = onDone;
  const still = typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (still) return void done.current?.();
    // it ends when its own fade has finished (onAnimationEnd below), so a slow start never cuts the fade; this is the backup
    const t = window.setTimeout(() => done.current?.(), duration + 2000);
    return () => clearTimeout(t);
  }, [still, duration]);

  if (still) return null;

  const parts = [
    summary.questions > 0 && plural(summary.questions, "question"),
    summary.mocks > 0 && plural(summary.mocks, "mock test"),
  ].filter(Boolean);

  return (
    <div
      role="status"
      aria-live="polite"
      onAnimationEnd={(e) => e.target === e.currentTarget && done.current?.()}
      // --celebrate-ms drives every timing in styles/animations/import-celebration.css
      style={{ "--celebrate-ms": `${duration}ms` } as CSSProperties}
      className="fixed inset-0 z-[100] grid animate-celebrate-out place-items-center overflow-hidden"
    >
      <div
        data-paused=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 animate-celebrate-in bg-[linear-gradient(var(--sky-1)_18%,var(--sky-2)_55%,var(--sky-3)_76%,var(--sky-4)_91%)]"
      >
        <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMax slice" className="block size-full">
          <Sky width={1200} height={800} kites={false} drift={false} />
          <g transform="translate(970 190) scale(0.72)">
            <Moon />
          </g>
          <City width={1200} height={800} />
          <Wall width={1200} height={800} />
        </svg>
      </div>

      <div className="relative grid place-items-center gap-4 px-6 text-center">
        <svg viewBox="-120 -68 240 120" aria-hidden="true" className="h-28 w-56 overflow-visible">
          {LANTERNS.map((lantern, index) => (
            <g
              key={index}
              className="animate-celebrate-lantern"
              style={{ animationDelay: `${Math.round(duration * lantern.delay)}ms` }}
            >
              <g transform={`translate(${lantern.x} ${lantern.y}) scale(${lantern.scale})`}>
                <path d="M-12 -14Q0 -24 12 -14L15 8L9 18H-9L-15 8Z" fill={lantern.fill} />
                <path
                  d="M-4 -17L-5 17M4 -17L5 17"
                  fill="none"
                  stroke="#00000022"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <rect x={-9} y={17} width={18} height={4} rx={1.5} fill="var(--wood-dark)" />
                <circle cx={0} cy={9} r={4} fill="#fff3c4" />
              </g>
            </g>
          ))}
        </svg>

        <div className="grid animate-celebrate-text justify-items-center gap-1 rounded-[14px] bg-sheet px-6 py-4 text-ink shadow-[0_6px_0_var(--wood-dark)]">
          <span className="font-body text-sm font-medium text-gray">Loaded</span>
          <span className="font-display text-xl font-semibold text-ink sm:text-2xl">
            {txt(parts.join(" and ") || "Your file")}
          </span>
        </div>
      </div>
    </div>
  );
}
