"use client";
// The cord of pinned mock notes hanging in the sky above the Practice wall, with previous/next arrows.

import { useCallback, useEffect, useRef, useState } from "react";
import { IconChevronLeft, IconChevronRight } from "@/components/icons";
import { Link } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { useQuery } from "@/lib/db/client";
import type { MockCard } from "@/lib/practice";

const TILTS = ["-rotate-[3deg]", "rotate-[2deg]", "-rotate-[1.5deg]", "rotate-[3deg]"] as const;
const num = (n: number) => String(Math.round(n * 100) / 100);
const shortDuration = (minutes: number) =>
  minutes >= 60 && minutes % 60 === 0 ? `${minutes / 60} h` : `${minutes} min`;

function noteHref(mock: MockCard): string {
  if (mock.latest_attempt) {
    return `/practice/review?attempt=${encodeURIComponent(mock.latest_attempt)}`;
  }
  return "/practice/mocks";
}

export function ShelfMockLine() {
  const { data } = useQuery("practice.mocks");
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
  const [allFit, setAllFit] = useState(true);

  const mocks = data?.mocks ?? [];

  const syncArrows = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setAllFit(el.scrollWidth <= el.clientWidth + 24);
    setCanLeft(el.scrollLeft > 8);
    setCanRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 8);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el || mocks.length === 0) return;
    // open where you are: the last mock you gave, then the ones still to come
    const next = mocks.findIndex((mock) => mock.best === null);
    const note = el.children[next < 0 ? mocks.length - 1 : Math.max(0, next - 1)] as HTMLElement | undefined;
    el.scrollLeft = note ? note.offsetLeft - el.offsetLeft - 16 : 0;
    syncArrows();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(syncArrows);
    observer.observe(el);
    return () => observer.disconnect();
  }, [mocks.length, syncArrows]);

  const slide = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({
      left: dir * Math.max(220, el.clientWidth * 0.65),
      behavior: reduced ? "auto" : "smooth",
    });
  };

  if (!mocks.length) return null;

  return (
    <div
      className={cx(
        "relative grid gap-1",
        allFit ? "grid-cols-1" : "grid-cols-[44px_minmax(0,1fr)_44px] max-[899px]:grid-cols-1",
      )}
    >
      {/* the cord sags across the whole window behind the notes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[-10vw] top-0 h-[26px] max-[899px]:inset-x-[-50vw] max-[899px]:-top-2.5 max-[899px]:h-9 rounded-[0_0_50%_50%/0_0_100%_100%] border-b-[3px] border-cream"
      />
      {!allFit && <LineArrow side="left" disabled={!canLeft} onClick={() => slide(-1)} />}
      <div
        ref={scrollerRef}
        onScroll={syncArrows}
        className={cx(
          "relative z-[1] flex min-w-0 items-start gap-[clamp(16px,3vw,44px)] overflow-x-auto px-2.5 pt-3 pb-3.5 max-[899px]:-mx-4 max-[899px]:gap-3.5 max-[899px]:pb-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          allFit
            ? "justify-center"
            : "[mask-image:linear-gradient(90deg,transparent,#000_34px,#000_calc(100%-34px),transparent)]",
        )}
      >
        {mocks.map((mock, idx) => {
          const done = mock.best !== null;
          return (
            <Link
              key={mock.id}
              href={noteHref(mock)}
              className={cx(
                TILTS[idx % TILTS.length],
                "group relative mt-2.5 block w-[112px] shrink-0 rounded-[3px] bg-cream px-3 pt-6 pb-3.5 text-left font-body text-sm leading-[1.35] text-[#3a261f]! no-underline shadow-[4px_5px_0_#0003] transition-transform duration-200 hover:-translate-y-1 hover:!rotate-0 focus-visible:-translate-y-1 focus-visible:!rotate-0 focus-visible:outline-none max-[899px]:mt-1.5 max-[899px]:w-[94px] max-[899px]:px-[9px] max-[899px]:pt-[18px] max-[899px]:pb-[11px]",
              )}
            >
              <span
                aria-hidden="true"
                className="absolute top-[-9px] left-1/2 h-[26px] w-2.5 -translate-x-1/2 rounded-[3px] bg-brick"
              />
              <span className="block truncate">{txt(mock.name)}</span>
              <span className="block font-display text-[28px] leading-[1.3] font-semibold max-[899px]:text-[20px]">
                {done ? num(mock.best!) : "New"}
              </span>
              <span className="block truncate">
                {done ? `of ${num(mock.marks)}` : `${mock.questions} q, ${shortDuration(mock.minutes)}`}
              </span>
            </Link>
          );
        })}
      </div>
      {!allFit && <LineArrow side="right" disabled={!canRight} onClick={() => slide(1)} />}
    </div>
  );
}

function LineArrow({ side, disabled, onClick }: { side: "left" | "right"; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={side === "left" ? "Earlier mocks" : "Later mocks"}
      className="relative z-10 mt-[22px] grid size-11 max-[899px]:hidden cursor-pointer place-items-center rounded-[10px] text-on-sky transition-[background-color,opacity] hover:bg-on-sky/12 focus-visible:bg-on-sky/12 focus-visible:outline-none disabled:cursor-default disabled:opacity-25"
    >
      {side === "left" ? <IconChevronLeft className="size-6" /> : <IconChevronRight className="size-6" />}
    </button>
  );
}
