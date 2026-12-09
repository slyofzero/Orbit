"use client";
// The Planner's day clock: how long is left to finish today's plan (the day ends at 3 AM IST, not midnight;
// docs/PLANS.md §3b), how much of it is done, and one line towards the next goal (the 70% that keeps the
// streak, then the full day). It ticks from the wall clock, and calls `onDayOver` once the day ends so the
// page moves on to the new day. Hidden when today has nothing planned. Rules: lib/dayClock.ts.

import { useEffect, useRef, useState } from "react";
import { Card, Pill, ProgressRing, Rich, Text } from "@/components/ui";
import { IconSparkle } from "@/components/icons";
import { cx, txt } from "@/components/utils";
import { useQuery } from "@/lib/db/client";
import type { IsoDate } from "@/lib/dates";
import { dayClockView, type DayClockTone } from "@/lib/dayClock";
import { STREAK_PART } from "@/lib/runway";

const TIME_TONE: Record<DayClockTone, string> = {
  calm: "text-ink",
  late: "text-amber",
  urgent: "text-red animate-pulse",
  done: "text-green",
};

export function DayClock({ today, onDayOver }: { today: IsoDate; onDayOver: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const { data: day } = useQuery("dashboard.day", { date: today, today });
  const { data: hero } = useQuery("dashboard.hero", { today });

  const done = day ? day.tasks.filter((t) => t.done).length + day.questions.answered : 0;
  const total = day ? day.tasks.length + day.questions.total : 0;
  const view = dayClockView({ now, today, done, total, streak: hero?.streak ?? 0 });

  const over = useRef(onDayOver);
  over.current = onDayOver;
  const fired = useRef(false);
  useEffect(() => {
    if (view.left > 0 || fired.current) return;
    fired.current = true;
    over.current();
  }, [view.left]);

  if (!day?.day || total === 0) return null;
  const share = done / total;
  return (
    <Card className="mb-5 flex animate-card-in flex-wrap items-center gap-x-5 gap-y-3 rounded-[22px] shadow-card">
      <ProgressRing
        value={done}
        max={total}
        label="Share of today's plan done"
        tone={view.tone === "done" ? "green" : share >= STREAK_PART ? "hi" : "accent"}
        className="size-[68px]"
      >
        {`${Math.round(share * 100)}%`}
      </ProgressRing>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Text as="span" variant="hint">
            {view.tone === "done" ? "Today's plan is done" : "Time left for today's plan"}
          </Text>
          {view.late && view.tone !== "done" && <Pill tone="amber">Extra hours</Pill>}
        </div>
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span
            className={cx("font-display text-[2rem] leading-tight font-bold tabular-nums", TIME_TONE[view.tone])}
            role="timer"
            aria-live="off"
          >
            {txt(view.text)}
          </span>
          <Text as="span" variant="hint">{`Finish by ${view.until}`}</Text>
        </div>
        <Text variant="muted" className="mt-0.5 flex items-center gap-1.5">
          <IconSparkle className="size-4 flex-none text-accent" />
          <Rich text={view.message} />
        </Text>
      </div>
      <Text as="span" variant="hint" className="tabular-nums">{`${done} of ${total} done`}</Text>
    </Card>
  );
}
