"use client";
// The Planner's day clock (the Days tab's side column): how long is left to finish today's plan (the day ends
// at 3 AM IST by default, or the hour picked in Settings; docs/PLANS.md §3b), a ring with the share done, the streak, a bar with a tick at
// the 70% that keeps the streak, and one line towards the next goal (the 70%, then the full day). It is always
// today's, whatever day is open. It ticks from the wall clock, and calls `onDayOver` once the day ends so the
// page moves on to the new day. Rules: lib/dayClock.ts. `action` sits at the top right (the Planner's Day | Routine
// switch, so it costs no extra row).

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Card, Pill, ProgressBar, ProgressRing, Rich, Text } from "@/components/ui";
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

export function DayClock({ today, onDayOver, action }: { today: IsoDate; onDayOver: () => void; action?: ReactNode }) {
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

  // when the day ends, tell the page once (a ref, so a new callback each render doesn't fire it again)
  const over = useRef(onDayOver);
  over.current = onDayOver;
  const fired = useRef(false);
  useEffect(() => {
    if (view.left > 0 || fired.current) return;
    fired.current = true;
    over.current();
  }, [view.left]);

  if (!day) return null;
  if (!day.day || total === 0)
    return (
      <Card className="rounded-[22px] shadow-card">
        <div className="flex items-center justify-between gap-2">
          <Text as="span" variant="hint">
            Today
          </Text>
          {action}
        </div>
        <Text className="mt-1">Nothing is planned today. A quiet day is part of the plan too.</Text>
      </Card>
    );
  const share = done / total;
  return (
    <Card className="rounded-[22px] shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-2">
          <Text as="span" variant="hint">
            {view.tone === "done" ? "Today's plan is done" : "Time left for today"}
          </Text>
          {view.late && view.tone !== "done" && <Pill tone="amber">Extra hours</Pill>}
          {hero && hero.streak > 0 && view.tone !== "late" && <Pill tone="hi">{`${hero.streak}-day streak`}</Pill>}
        </span>
        {action}
      </div>
      <div className="mt-2 flex items-center gap-4">
        <ProgressRing
          value={done}
          max={total}
          label="Share of today's plan done"
          tone={view.tone === "done" ? "green" : share >= STREAK_PART ? "hi" : "accent"}
          className="size-[84px] text-[1rem]"
        >
          {`${Math.round(share * 100)}%`}
        </ProgressRing>
        <div className="min-w-0">
          <span
            className={cx("block font-display text-[2.6rem] leading-none font-bold tabular-nums", TIME_TONE[view.tone])}
            role="timer"
            aria-live="off"
          >
            {txt(view.text)}
          </span>
          <Text as="span" variant="hint">{`Finish by ${view.until} · ${done} of ${total} done`}</Text>
        </div>
      </div>
      {/* the bar, with a tick where the streak starts counting */}
      <div className="relative mt-4">
        <ProgressBar
          label="Today's plan"
          showLabel={false}
          showValue={false}
          value={done}
          max={total}
          tone={view.tone === "done" ? "green" : "special"}
        />
        <span
          aria-hidden="true"
          className="absolute top-[-3px] bottom-[-3px] w-0.5 rounded-full bg-hi"
          style={{ left: `${STREAK_PART * 100}%` }}
        />
      </div>
      <Text variant="muted" className="mt-3 flex items-start gap-1.5">
        <IconSparkle className="mt-0.5 size-4 flex-none text-accent" />
        <Rich text={view.message} />
      </Text>
    </Card>
  );
}
