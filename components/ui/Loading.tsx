"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { txt } from "@/components/utils/txt";
import { cx } from "@/components/utils/cx";

/** Holds a page's (or a panel's) place while its data loads, so a page change shows at once and the data
 *  follows. Invisible for the first 250 ms, then fades in: a quick load never flashes it.
 *  page = a whole page or tab: keeps a tall empty block in the page and shows the loader in the middle of the
 *  screen (drawn on <body>, so a page's header or slide-in animation can't push it to the top) ·
 *  panel = the same look, in place (a card, a demo) · inline = a small row inside a card. */
export function Loading({
  label = "Loading…",
  size = "page",
  className,
}: {
  label?: string;
  size?: "page" | "panel" | "inline";
  className?: string;
}) {
  const [body, setBody] = useState<HTMLElement | null>(null);
  useEffect(() => setBody(document.body), []);

  const content = (where: string) => (
    <div
      role="status"
      aria-live="polite"
      className={cx(
        "flex items-center justify-center gap-3 text-gray motion-safe:animate-loading-in",
        size === "inline" ? "py-4 text-[0.9rem]" : "flex-col text-[0.95rem]",
        where,
      )}
    >
      <Orrery className={size === "inline" ? "w-[2.6em]" : "w-44"} />
      <span>{txt(label)}</span>
    </div>
  );

  if (size === "inline") return content(cx(className));
  if (size === "panel") return content(cx("min-h-[40vh] w-full", className));
  return (
    <>
      <div aria-hidden className={cx("min-h-[40vh] w-full", className)} />
      {body && createPortal(content("pointer-events-none fixed inset-0 z-30"), body)}
    </>
  );
}

/** Orbit (as a path) of an ellipse around the middle of the 100-wide box, for `offset-path`. */
const orbit = (rx: number, ry: number) =>
  `path("M ${50 - rx} 50 a ${rx} ${ry} 0 1 1 ${2 * rx} 0 a ${rx} ${ry} 0 1 1 ${-2 * rx} 0")`;

/** Rides an orbit; a negative delay spreads the planets out instead of starting them in a line. */
const ride = (rx: number, ry: number, delay: string): CSSProperties => ({
  offsetPath: orbit(rx, ry),
  offsetRotate: "0deg",
  animationDelay: delay,
});

/** A tiny solar system: a glowing sun, three tilted orbits (in the text colour) and three planets in the
 *  special colours, the outer one with a moon. Theme tokens only, so it follows light / dark and warm.
 *  Reduced motion: the planets stand still (animations are motion-safe). Animations: styles/animations/loading.css. */
function Orrery({ className }: { className?: string }) {
  return (
    <svg viewBox="0 18 100 64" className={cx("h-auto shrink-0 overflow-visible", className)} aria-hidden>
      <g transform="rotate(-16 50 50)">
        <g fill="none" stroke="currentColor" strokeWidth="0.8" opacity="0.35">
          <ellipse cx="50" cy="50" rx="20" ry="10" />
          <ellipse cx="50" cy="50" rx="32" ry="15" />
          <ellipse cx="50" cy="50" rx="45" ry="21" />
        </g>

        <circle
          cx="50"
          cy="50"
          r="6.5"
          className="origin-center [transform-box:fill-box] motion-safe:animate-loading-sun"
          style={{ fill: "var(--warm-d)", filter: "drop-shadow(0 0 4px var(--warm-c))" }}
        />

        <circle
          r="2.6"
          className="motion-safe:animate-loading-orbit-1"
          style={{ ...ride(20, 10, "-0.3s"), fill: "var(--special-a)" }}
        />
        <circle
          r="3.4"
          className="motion-safe:animate-loading-orbit-2"
          style={{ ...ride(32, 15, "-1.7s"), fill: "var(--special-b)" }}
        />
        <g className="motion-safe:animate-loading-orbit-3" style={ride(45, 21, "-2.6s")}>
          <circle r="3" style={{ fill: "var(--special-c)" }} />
          <g className="motion-safe:animate-loading-moon">
            <circle cx="6.5" cy="0" r="1.2" fill="currentColor" />
          </g>
        </g>
      </g>
    </svg>
  );
}
