"use client";
// The row above a practice question. Left, one panel of stat blocks: how many times the question was shown (every
// visit: right, wrong and skipped, practice and mocks), the average time per visit (avgPerVisit) and the success rate
// (right ÷ answered, skips left out: accuracy). Right, its own panel: this visit's active time, ticking while the clock
// runs (it stops once the question is answered), with a ring that fills up to the average and turns amber past it
// (with no average yet, the ring sweeps once a minute). A question answered in an earlier sitting shows "Answered"
// instead: nothing is timed on it. Rules: docs/STATS.md §4. The clock: components/utils/useSittingClock.ts.

import { useEffect, useState, type ReactNode } from "react";
import { IconBars, IconCheck, IconRepeat } from "@/components/icons";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { accuracy, avgPerVisit, formatClock, formatDuration } from "@/lib/stats";

type Tone = "blue" | "violet" | "green" | "amber" | "red" | "gray";
const BUBBLE: Record<Tone, string> = {
  blue: "bg-blue-soft text-blue",
  violet: "bg-violet-soft text-violet",
  green: "bg-green-soft text-green",
  amber: "bg-amber-soft text-amber",
  red: "bg-red-soft text-red",
  gray: "bg-sheet-2 text-gray",
};
const VALUE: Record<Tone, string> = {
  blue: "text-ink",
  violet: "text-ink",
  green: "text-green",
  amber: "text-amber",
  red: "text-red",
  gray: "text-gray",
};

/** Green from 70% right, amber from 40%, red below; grey when there is no rate yet. */
const rateTone = (rate: number | null): Tone =>
  rate === null ? "gray" : rate >= 70 ? "green" : rate >= 40 ? "amber" : "red";

const CAPTION = "text-[0.68rem] leading-none font-bold tracking-[0.06em] text-gray uppercase";

function Stat({
  icon,
  tone,
  label,
  value,
  slot,
}: {
  /** the value's fixed width (a Tailwind w-[…] class), so a longer value never moves what comes after it */
  slot: string;
  icon: ReactNode;
  tone: Tone;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className={cx("grid size-7 shrink-0 place-items-center rounded-lg [&>svg]:size-3.5", BUBBLE[tone])}>
        {icon}
      </span>
      <div className="flex items-baseline gap-1.5">
        <span className={CAPTION}>{txt(label)}</span>
        <span className="flex items-baseline gap-2">
          <span
            className={cx(
              "shrink-0 font-display text-[0.85rem] leading-none font-bold whitespace-nowrap tabular-nums",
              slot,
              VALUE[tone],
            )}
          >
            {txt(value)}
          </span>
        </span>
      </div>
    </div>
  );
}

const R = 20;
const C = 2 * Math.PI * R;

export function QuestionTimer({
  id,
  timeOf,
  answered = false,
  visits = 0,
  timeMs = 0,
  right = 0,
  wrong = 0,
}: {
  id: string;
  /** active ms of this visit so far (useSittingClock) */
  timeOf: (id: string) => number;
  /** answered in an earlier sitting: no clock, just "Answered" */
  answered?: boolean;
  /** stored visits so far, their total active time, and how many were right / wrong */
  visits?: number;
  timeMs?: number;
  right?: number;
  wrong?: number;
}) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  // never shown before: 0 visits, and NA where there is nothing to average
  const avg = avgPerVisit(timeMs, visits);
  const rate = accuracy(right, wrong);
  const now = timeOf(id);
  const over = !answered && avg !== null && now > avg;
  const fill = answered ? 1 : avg ? Math.min(now / avg, 1) : (now % 60_000) / 60_000;
  const note = answered
    ? "in an earlier sitting"
    : avg === null
      ? "no average yet"
      : over
        ? `+${formatClock(now - avg)} over average`
        : `${formatClock(avg - now)} to average`;

  return (
    <div className="flex flex-wrap items-stretch gap-3">
      <div className="glass-card flex flex-1 flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line px-3 py-1.5">
        <Stat slot="w-[1.75rem]" icon={<IconRepeat />} tone="blue" label="Visits" value={String(visits)} />
        <Stat
          slot="w-[3.4rem]"
          icon={<IconBars />}
          tone="violet"
          label="Avg / visit"
          value={avg === null ? "NA" : formatDuration(avg)}
        />
        <Stat
          slot="w-[2.4rem]"
          icon={<IconCheck />}
          tone={rateTone(rate)}
          label="Success"
          value={rate === null ? "NA" : `${rate}%`}
        />
      </div>
      <div
        className={cx(
          // a fixed width: the clock and the note changing never resize the panel
          "glass-card ml-auto flex w-[16rem] max-w-full items-center gap-2 rounded-xl border px-3 py-1.5 transition-colors",
          over ? "border-amber/60" : "border-accent/50",
        )}
      >
        <svg viewBox="0 0 48 48" className="size-7 shrink-0 -rotate-90" aria-hidden="true">
          <circle cx="24" cy="24" r={R} fill="none" strokeWidth="5" className="stroke-line" />
          <circle
            cx="24"
            cy="24"
            r={R}
            fill="none"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - fill)}
            className={answered ? "stroke-gray" : over ? "stroke-amber" : "stroke-accent"}
          />
        </svg>
        <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
          {answered ? (
            <span className="shrink-0 font-display text-[0.85rem] leading-none font-bold text-ink">
              {txt("Answered")}
            </span>
          ) : (
            <>
              <span className={cx(CAPTION, "shrink-0")}>{txt("This visit")}</span>
              <span
                className={cx(
                  "w-[4.5ch] shrink-0 font-display text-[0.85rem] leading-none font-bold tabular-nums",
                  over ? "text-amber" : "text-ink",
                )}
              >
                {txt(formatClock(now))}
              </span>
            </>
          )}
          <span className={cx("min-w-0 truncate text-[0.72rem]", over ? "text-amber" : "text-gray")}>{txt(note)}</span>
        </div>
      </div>
    </div>
  );
}
