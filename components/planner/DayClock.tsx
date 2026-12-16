"use client";
// The Planner's day clock (the Days tab's side column): how long is left to finish today's plan (the day ends
// at 3 AM IST by default, or the hour picked in Settings; docs/PLANS.md §3b), a ring with the share done, the streak, a bar with a tick at
// the 70% that keeps the streak, and one line towards the next goal (the 70%, then the full day). It is always
// today's, whatever day is open. It ticks from the wall clock, and calls `onDayOver` once the day ends so the
// page moves on to the new day. Rules: lib/dayClock.ts.
// A Time left | Pomodoro switch at the top right turns the card into a Pomodoro clock (components/planner/Pomodoro.tsx,
// rounds the student sets). The choice is kept in the browser; a running session still ends (a chime and a toast)
// and shows as a pill while the card shows the time left.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pomodoro, PomodoroPill, usePomodoro } from "@/components/planner/Pomodoro";
import { Card, Pill, ProgressBar, ProgressRing, Rich, Segmented, Text } from "@/components/ui";
import { IconSparkle, IconTomato } from "@/components/icons";
import { cx, txt } from "@/components/utils";
import { useQuery } from "@/lib/db/client";
import type { IsoDate } from "@/lib/dates";
import { dayClockView, type DayClockTone } from "@/lib/dayClock";
import { STREAK_PART } from "@/lib/runway";

const MODE_KEY = "orbit.planner.clockMode"; // "day" | "pomodoro"
type Mode = "day" | "pomodoro";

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
  const [mode, setModeState] = useState<Mode>("day");
  useEffect(() => {
    if (localStorage.getItem(MODE_KEY) === "pomodoro") setModeState("pomodoro");
  }, []);
  const setMode = (m: Mode) => {
    setModeState(m);
    localStorage.setItem(MODE_KEY, m);
  };
  const [pomo, setPomo] = usePomodoro(now);
  const action = (
    <Segmented
      label="Clock"
      size="sm"
      value={mode}
      onChange={setMode}
      segments={[
        { value: "day", label: "Time left" },
        { value: "pomodoro", label: "Pomodoro", icon: <IconTomato /> },
      ]}
    />
  );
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
  // a running Pomodoro stays in sight while the card shows the time left
  const pomoPill = <PomodoroPill pomo={pomo} now={now} />;
  const share = total > 0 ? done / total : 0;
  const dayBody =
    !day.day || total === 0 ? (
      <>
        <div className="flex items-center justify-between gap-2">
          <span className="flex flex-wrap items-center gap-2">
            <Text as="span" variant="hint">
              Today
            </Text>
            {pomoPill}
          </span>
          {action}
        </div>
        <Text className="mt-1">Nothing is planned today. A quiet day is part of the plan too.</Text>
      </>
    ) : (
      <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex flex-wrap items-center gap-2">
            {view.tone === "done" ? (
              <Text as="span" variant="hint">
                Today's plan is done
              </Text>
            ) : view.late ? (
              <Pill tone="amber">Extra hours</Pill>
            ) : (
              <Text as="span" variant="hint">
                Time left for today
              </Text>
            )}
            {pomoPill}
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
              className={cx(
                "block font-display text-[2.6rem] leading-none font-bold tabular-nums",
                TIME_TONE[view.tone],
              )}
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
      </>
    );
  // Both views sit in the same spot, the other one hidden: the card is as tall as the taller one, so switching
  // between Time left and Pomodoro never changes its height.
  return (
    <Card className="rounded-[22px] shadow-card">
      <div className="grid">
        <Layer on={mode === "day"}>{dayBody}</Layer>
        <Layer on={mode === "pomodoro"}>
          <Pomodoro pomo={pomo} now={now} onChange={setPomo} action={action} />
        </Layer>
      </div>
    </Card>
  );
}

/** One of the card's two views, stacked on the other; the hidden one keeps its space but can't be seen or reached. */
function Layer({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <div className={cx("min-w-0 [grid-area:1/1]", !on && "invisible")} aria-hidden={!on || undefined} inert={!on}>
      {children}
    </div>
  );
}
