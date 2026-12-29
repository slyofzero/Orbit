"use client";
// The dashboard hero ("runway"): a warm paper card with a big headline, a line under it, stat chips on
// the right, and a track of one tick per day with milestone flags hanging under it.
// What goes in it (how much of a day got done, where flags sit) is worked out by the caller (lib/runway.ts).

import { useEffect, useState, type ReactNode } from "react";
import { cx, txt } from "@/components/utils";

export type RunwayTick = "scored" | "past" | "today" | "ms" | "future";
export interface RunwayFlag {
  key: string | number;
  name: string;
  pct: number; // 0–100 along the track
  long: string; // e.g. "15 days to go"
  short: string; // e.g. "15d" (phones)
  next?: boolean; // highlighted with a dot
  flip?: boolean; // label hangs to the left (near the right end)
  level?: 0 | 1; // phones: alternate rows so neighbours don't overlap
}

// heights: desktop / phone
const TICK: Record<RunwayTick, string> = {
  future: "h-[14px] bg-line max-[760px]:h-[22px]",
  past: "h-4 bg-gray max-[760px]:h-[26px]",
  scored: "h-[18px] max-[760px]:h-[30px]", // colour: partColor
  today: "h-8 bg-accent max-[760px]:h-[54px]",
  ms: "h-8 bg-ink max-[760px]:h-[54px]",
};

/** Red at 0, through orange, yellow and lime, to green at 1 (oklch mixes by hue, so the middle isn't muddy). */
const partColor = (part: number) => `color-mix(in oklch, var(--green) ${Math.round(part * 100)}%, var(--red))`;

export function Runway({
  title,
  sub,
  stats,
  ticks,
  flags = [],
  label,
}: {
  title: ReactNode;
  sub?: ReactNode;
  stats?: ReactNode; // e.g. <RunwayStat …/> chips
  /** empty = no track; `part` (0–1) colours a `scored` day from red to green */
  ticks: { key: string; state: RunwayTick; part?: number; title?: string }[];
  flags?: RunwayFlag[];
  label: string; // what the track shows, for screen readers
}) {
  return (
    <section
      aria-label={label}
      className="relative mb-[18px] overflow-hidden rounded-[14px] bg-sheet px-6 py-[22px] text-ink shadow-[0_6px_0_var(--wood-dark)] max-[760px]:mb-[26px] max-[560px]:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 max-[760px]:gap-7 max-[560px]:gap-4">
        <div>
          <h1 className="font-display text-2xl leading-[1.05] font-semibold tracking-[-0.02em] text-ink">
            {txt(title)}
          </h1>
          {sub && (
            <p className="mt-1.5 max-w-[60ch] text-sm text-gray max-[760px]:mt-3 max-[760px]:text-base">{txt(sub)}</p>
          )}
        </div>
        {stats && (
          <div className="flex flex-wrap gap-3.5 max-[560px]:w-full max-[560px]:flex-nowrap max-[560px]:gap-2">
            {stats}
          </div>
        )}
      </div>

      {ticks.length > 0 && (
        <div className="relative mt-3 pb-14 max-[760px]:mt-[30px] max-[760px]:pb-[130px]">
          <div className="flex h-8 items-end gap-[2px] max-[760px]:h-[54px]" aria-hidden="true">
            {ticks.map((t, i) => (
              <i
                key={t.key}
                title={t.title}
                className={cx(
                  "min-w-[2px] flex-1 origin-bottom rounded-[2px]",
                  TICK[t.state],
                  t.state !== "today" && "animate-tick-grow",
                )}
                style={{
                  animationDelay: t.state === "today" ? undefined : `${i * 7}ms`,
                  backgroundColor: t.state === "scored" ? partColor(t.part ?? 0) : undefined,
                }}
              />
            ))}
          </div>
          {flags.map((f) => (
            <div
              key={f.key}
              style={{ left: `${f.pct}%` }}
              className={cx(
                "absolute top-9 flex min-w-[112px] flex-col gap-0.5 border-ink max-[760px]:min-w-0",
                f.flip
                  ? "ml-[2px] -translate-x-full items-end border-r-2 pr-2.5 text-right max-[760px]:pr-2"
                  : "border-l-2 pl-2.5 max-[760px]:pl-2",
                f.level === 1
                  ? "max-[760px]:top-[112px] max-[760px]:before:absolute max-[760px]:before:-top-[54px] max-[760px]:before:h-[54px] max-[760px]:before:w-[2px] max-[760px]:before:bg-ink"
                  : "max-[760px]:top-[58px]",
                f.level === 1 && (f.flip ? "max-[760px]:before:-right-[2px]" : "max-[760px]:before:-left-[2px]"),
              )}
            >
              <b
                className={cx(
                  "font-display text-base leading-[1.1] font-semibold",
                  f.next && "inline-flex w-fit items-center rounded-[4px] bg-hi px-1.5 text-hero",
                )}
              >
                {txt(f.name)}
                {f.next && <span aria-hidden="true" className="ml-[7px] inline-block size-[7px] rounded-full bg-red" />}
              </b>
              <span className="text-sm text-gray max-[760px]:hidden">{txt(f.long)}</span>
              <span className="hidden text-sm text-gray max-[760px]:inline">{txt(f.short)}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** A chip in the runway's top right: something visual (a ring, the flame), a big value, a small label. */
export function RunwayStat({
  visual,
  value,
  label,
  title,
}: {
  visual: ReactNode;
  value: ReactNode;
  label: ReactNode;
  title?: string;
}) {
  return (
    <div
      title={title}
      className="flex items-center gap-2.5 rounded-[11px] bg-sheet-2 py-2 pr-3.5 pl-2.5 max-[760px]:gap-3 max-[760px]:py-3 max-[760px]:pr-[18px] max-[760px]:pl-3 max-[560px]:flex-1 max-[560px]:gap-2 max-[560px]:py-2 max-[560px]:pr-2.5 max-[560px]:pl-2"
    >
      {visual}
      <div>
        <b className="block font-display text-lg leading-none font-semibold tabular-nums max-[760px]:text-xl max-[560px]:text-lg">
          {txt(value)}
        </b>
        <small className="text-sm text-gray">{txt(label)}</small>
      </div>
    </div>
  );
}

/** Streak flame: lit and flickering when `on`, muted otherwise. */
export function Flame({
  on,
  className = "size-[30px] max-[760px]:size-10 max-[560px]:size-[30px]",
}: {
  on: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={cx("flex-none", on && "origin-[50%_90%] animate-flicker", className)}
    >
      <path
        className={on ? "fill-warm-c" : "fill-line"}
        d="M20 3c1 6 9 10 9 20a9 9 0 01-18 0c0-4 2-6 3-8 1 3 3 4 4 4-1-6 0-12 2-16z"
      />
      <path
        className={on ? "fill-hi" : "fill-sheet-2"}
        d="M20 20c1 3 5 4 5 8a5 5 0 01-10 0c0-2 1-3 2-4 1 1 2 1 2 1-.5-2-.5-4 1-5z"
      />
    </svg>
  );
}

/** A number that counts up to `n` once. Honours reduced motion. */
export function CountUp({ n }: { n: number }) {
  const [v, setV] = useState(n);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || n <= 0) return setV(n);
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 900);
      setV(Math.round(n * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    setV(0);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [n]);
  return <span className="text-accent tabular-nums">{v}</span>;
}
