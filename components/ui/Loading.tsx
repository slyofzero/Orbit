"use client";

import { useEffect, useId, useState } from "react";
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
        size === "inline" ? "py-4 text-sm" : "flex-col text-base",
        where,
      )}
    >
      <ChaiGlass className={size === "inline" ? "w-5" : "w-[44px]"} />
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

/** Cutting-chai glass that slowly fills and empties (transform-only).
 *  Under reduced motion or [data-paused], it stays still at 70% full.
 *  Animations: styles/animations/loading.css. */
function ChaiGlass({ className }: { className?: string }) {
  const rawId = useId();
  const clipId = `chai-glass-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <svg viewBox="0 0 40 64" className={cx("h-auto shrink-0 overflow-visible", className)} aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <path d="M3 2H37L31 60H9Z" />
        </clipPath>
      </defs>
      <path d="M3 2H37L31 60H9Z" fill="currentColor" fillOpacity="0.16" />
      <g clipPath={`url(#${clipId})`}>
        <rect
          x="3"
          y="2"
          width="34"
          height="58"
          fill="var(--glow)"
          className="origin-bottom [transform-box:fill-box] motion-safe:animate-loading-chai"
          style={{ transform: "scaleY(0.7)" }}
        />
      </g>
      <path
        d="M3 2L9 60H31L37 2"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.6"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
