"use client";
// Running clock seated on the rooftop moon (`<MoonSeat className="size-[76px]">`). Ticks every second while the
// question is live, fills a ring up to the question's average time, and turns amber past it.

import { useEffect, useState } from "react";
import { MoonSeat } from "@/components/rooftop/MoonSeat";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { avgPerVisit, formatClock } from "@/lib/stats";

const R = 47;
const C = 2 * Math.PI * R;

export function QuestionTimer({
  id,
  timeOf,
  answered = false,
  visits = 0,
  timeMs = 0,
}: {
  id: string;
  timeOf: (id: string) => number;
  answered?: boolean;
  visits?: number;
  timeMs?: number;
  right?: number;
  wrong?: number;
}) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const avg = avgPerVisit(timeMs, visits);
  const now = timeOf(id);
  const over = !answered && avg !== null && now > avg;
  const fill = answered ? 1 : avg ? Math.min(now / avg, 1) : (now % 60_000) / 60_000;
  const note = answered
    ? "answered before"
    : avg === null
      ? "on this question"
      : over
        ? `${formatClock(now - avg)} over avg`
        : `${formatClock(avg - now)} to avg`;

  return (
    <div role="timer" aria-label="Time on this question" className="flex shrink-0 items-center gap-3">
      <span
        className={cx(
          "hidden w-[112px] text-right text-sm leading-tight whitespace-nowrap tabular-nums sm:block",
          over ? "text-amber" : "text-on-sky-2",
        )}
      >
        {txt(note)}
      </span>
      <MoonSeat className="relative grid size-[76px] shrink-0 place-items-center max-[899px]:size-[64px]">
        <svg
          viewBox="0 0 100 100"
          className="pointer-events-none absolute inset-0 size-full -rotate-90"
          aria-hidden="true"
        >
          <circle cx="50" cy="50" r={R} fill="none" strokeWidth="4" className="stroke-line/60" />
          <circle
            cx="50"
            cy="50"
            r={R}
            fill="none"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - fill)}
            className={answered ? "stroke-gray" : over ? "stroke-amber" : "stroke-accent"}
          />
        </svg>
        <span
          className={cx(
            "relative z-10 font-display text-base leading-none font-semibold tabular-nums max-[899px]:text-sm",
            over ? "text-book-accent" : "text-book-ink",
          )}
        >
          {txt(answered ? "Done" : formatClock(now))}
        </span>
      </MoonSeat>
    </div>
  );
}
