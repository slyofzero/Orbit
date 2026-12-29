"use client";
// The launch sequence shown once after a plan is imported: the rooftop sky behind, one kite rising
// calmly, the title fading up, and the whole overlay then dissolves into the dashboard underneath.
// Calls `onDone` when it's over. `duration` (ms) scales every part of it. `duration={Infinity}` keeps
// it on screen for good (dev: tweaking the look): the kite rises on a gentle loop.
// With reduced motion it shows nothing and finishes at once. Animations: styles/animations/launch.css.

import { useEffect, useRef, type CSSProperties } from "react";
import { City, Kite, Moon, Sky, Wall } from "@/components/rooftop";
import { cx, txt } from "@/components/utils";

export const LAUNCH_MS = 1500;
const LOOP_MS = 1500;

export function LaunchWarp({
  title,
  onDone,
  duration = LAUNCH_MS,
}: {
  title: string;
  onDone?: () => void;
  duration?: number; // ms; Infinity = stays until removed
}) {
  const done = useRef(onDone);
  done.current = onDone;
  const still = typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const forever = !Number.isFinite(duration);
  const ms = forever ? LOOP_MS : Math.max(200, duration);

  useEffect(() => {
    if (still) return void done.current?.();
    if (forever) return;
    // it ends when its own fade has finished (onAnimationEnd below), so a slow start never cuts the fade; this is the backup
    const t = window.setTimeout(() => done.current?.(), ms + 2000);
    return () => clearTimeout(t);
  }, [still, forever, ms]);

  if (still) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      onAnimationEnd={(e) => e.target === e.currentTarget && done.current?.()}
      // --launch-ms drives every timing in styles/animations/launch.css
      style={{ "--launch-ms": `${ms}ms` } as CSSProperties}
      className={cx("fixed inset-0 z-[100] grid place-items-center overflow-hidden", !forever && "animate-launch-out")}
    >
      <div
        data-paused=""
        aria-hidden="true"
        className={cx(
          "pointer-events-none absolute inset-0 bg-[linear-gradient(var(--sky-1)_18%,var(--sky-2)_55%,var(--sky-3)_76%,var(--sky-4)_91%)]",
          !forever && "animate-launch-in",
        )}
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

      <div className="relative grid justify-items-center gap-4 px-6 text-center">
        <svg
          viewBox="-44 -50 88 120"
          aria-hidden="true"
          className={cx(
            "h-28 w-20 overflow-visible animate-launch-kite",
            forever && "[animation-iteration-count:infinite]",
          )}
        >
          <g transform="scale(0.95)">
            <Kite primary="var(--brick)" secondary="var(--glow)" />
          </g>
        </svg>
        <div
          className={cx(
            "grid justify-items-center gap-1 rounded-[14px] bg-sheet px-6 py-4 text-ink shadow-[0_6px_0_var(--wood-dark)]",
            !forever && "animate-launch-title",
          )}
        >
          <span className="font-body text-sm font-medium text-gray">Opening your plan</span>
          <span className="font-display text-xl font-semibold text-ink sm:text-2xl">{txt(title)}</span>
        </div>
      </div>
    </div>
  );
}
