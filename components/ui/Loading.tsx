"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { txt } from "@/components/utils/txt";
import { cx } from "@/components/utils/cx";

/** What takes the loader's place fades in, instead of being there all at once. */
function useFadeInNext() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const block = ref.current;
    const parent = block?.parentElement;
    if (!block || !parent) return;
    return () => {
      const before = new Set<Element>(parent.children);
      queueMicrotask(() => {
        if (block.isConnected || !parent.isConnected) return; // still loading, or the whole page is gone
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        for (const next of parent.children)
          if (!before.has(next)) next.animate([{ opacity: 0 }, {}], { duration: 320, easing: "ease-out" });
      });
    };
  }, []);
  return ref;
}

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
  const place = useFadeInNext();

  const content = (where: string) => (
    <div
      role="status"
      aria-live="polite"
      className={cx(
        "flex items-center justify-center motion-safe:animate-loading-in",
        size === "inline"
          ? "gap-2.5 py-4 text-sm font-medium text-ink/80"
          : size === "panel"
            ? "flex-col gap-3.5 text-base font-medium text-ink"
            : "flex-col gap-4 text-[18px] font-medium text-on-sky",
        where,
      )}
    >
      <OrbitMark className={size === "inline" ? "size-7" : "size-[78px]"} />
      <span
        className={cx(
          size !== "inline" && "font-display tracking-[0.01em]",
          size === "page" && "drop-shadow-[0_2px_10px_rgba(13,22,48,0.45)]",
        )}
      >
        {txt(label)}
      </span>
    </div>
  );

  if (size === "inline") return content(cx(className));
  if (size === "panel") return content(cx("min-h-[40vh] w-full", className));
  return (
    <>
      <div ref={place} aria-hidden className={cx("min-h-[40vh] w-full", className)} />
      {body && createPortal(content("pointer-events-none fixed inset-0 z-30"), body)}
    </>
  );
}

/** Ringed planet with a tiny glowing star gliding around its tilted orbit (transform-only).
 *  Under reduced motion or [data-paused], it stays still. Animations: styles/animations/loading.css. */
function OrbitMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 84 84" className={cx("shrink-0 overflow-visible", className)} aria-hidden="true">
      {/* Soft breathing glow behind the planet */}
      <circle
        cx="42"
        cy="42"
        r="27"
        fill="var(--glow)"
        className="origin-center [transform-box:fill-box] motion-safe:animate-loading-pulse"
        style={{ opacity: 0.28 }}
      />

      {/* Tilted elliptical orbit path */}
      <g transform="rotate(-18 42 42)">
        {/* Back half of the ring */}
        <path
          d="M 8 42 A 34 12 0 0 1 76 42"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.32"
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* Planet core (matches the rooftop moon & Orbit brand) */}
        <circle cx="42" cy="42" r="16" fill="var(--glow)" />
        <circle cx="37" cy="37" r="3" fill="var(--wood-dark)" fillOpacity="0.16" />
        <circle cx="48" cy="45" r="2.2" fill="var(--wood-dark)" fillOpacity="0.14" />
        <circle cx="45" cy="35" r="1.4" fill="var(--wood-dark)" fillOpacity="0.12" />

        {/* Front half of the ring */}
        <path
          d="M 76 42 A 34 12 0 0 1 8 42"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.82"
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* Orbiting star traveling cleanly on a circular group squashed to the ring's aspect */}
        <g transform="translate(42 42) scale(1 0.35)">
          <g className="motion-safe:animate-loading-orbit" style={{ transformOrigin: "0px 0px" }}>
            <circle cx="34" cy="0" r="6" fill="var(--cream)" />
          </g>
        </g>
      </g>
    </svg>
  );
}
