"use client";
// What a planner day holds (v1's DayBody): its tasks, the main event (linked questions, with "Unlink this day"
// while the day isn't locked), its mistakes and pending catch-up tiles, topic shortcuts and "Tick all" (the day's own tasks). Used by the Full plan's open day rows.

import { Button, Checkbox, useToast } from "@/components/ui";
import { MainEvent } from "@/components/plan/DayParts";
import { DayCatchUp } from "@/components/plan/DayCatchUp";
import { useMutation, useQuery } from "@/lib/db/client";
import type { ResultOf } from "@/lib/db/queries";
import { dayLock } from "@/lib/dashboard";
import type { IsoDate } from "@/lib/dates";

export type DayData = NonNullable<ResultOf<"dashboard.day">>;

/** "Unlink this day": takes a day's linked questions off it, with Undo on the toast. */
export function useUnlinkDay(today: IsoDate, hour: number) {
  const toast = useToast();
  const { run: unlinkDay } = useMutation("plan.unlinkDay");
  const { run: relinkDay } = useMutation("plan.relinkDay");
  return async (dayId: number) => {
    const r = await unlinkDay({ dayId, today, hour });
    if (!r) return; // the hook already showed the error
    if (!r.ok) return toast(r.error, "error");
    toast(`Unlinked **${r.links.length}** question${r.links.length === 1 ? "" : "s"} from this day.`, "neutral", {
      label: "Undo",
      onClick: async () => {
        const u = await relinkDay({ dayId: r.dayId, links: r.links, ticks: r.ticks, today, hour });
        if (u && !u.ok) toast(`Couldn't undo: ${u.error}`, "error");
      },
    });
  };
}

export function DayBody({ data, date, today, hour }: { data: DayData; date: IsoDate; today: IsoDate; hour: number }) {
  const { run: tickTask } = useMutation("plan.tickTask");
  const { run: tickDay } = useMutation("plan.tickDay");
  const unlinkDay = useUnlinkDay(today, hour);
  const { day, tasks, questions, topics } = data;
  if (!day) return null;
  const allDone = tasks.length > 0 && tasks.every((t) => t.done);
  const locked = dayLock(date, today, hour) === "locked";
  const unlink = () => unlinkDay(day.id);

  return (
    <>
      {tasks.map((t) => (
        <Checkbox
          key={t.id}
          variant="task"
          checked={t.done}
          burst={tasks.every((x) => x.id === t.id || x.done) ? 60 : 12}
          onChange={(done) => tickTask({ taskId: t.id, done })}
          label={t.body}
        />
      ))}
      {questions.total > 0 && (
        <MainEvent
          date={date}
          total={questions.total}
          answered={questions.answered}
          correct={questions.correct}
          onUnlink={locked ? undefined : () => void unlink()}
        />
      )}
      <DayCatchUp date={date} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {topics.map((t) => (
          <Button
            key={t.id}
            variant="soft"
            size="sm"
            className="max-w-full rounded-2xl! text-left leading-snug! whitespace-normal!"
            href={`/practice/session?topic=${encodeURIComponent(t.id)}`}
          >
            {t.name.split("(")[0].trim()}
          </Button>
        ))}
        {day.kind === "mock" && (
          <Button variant="primary" size="sm" href="/practice?tab=mocks">
            Start the mock
          </Button>
        )}
        {tasks.length > 0 && (
          <Button
            variant="soft"
            size="sm"
            className="ml-auto"
            onClick={() => tickDay({ dayId: day.id, done: !allDone })}
          >
            {allDone ? "Untick all" : "Tick all"}
          </Button>
        )}
      </div>
    </>
  );
}

/** An open day row's body: loads the day, then shows it. */
export function RowBody({ date, today, hour }: { date: IsoDate; today: IsoDate; hour: number }) {
  const { data } = useQuery("dashboard.day", { date, today });
  return data ? <DayBody data={data} date={date} today={today} hour={hour} /> : null;
}
