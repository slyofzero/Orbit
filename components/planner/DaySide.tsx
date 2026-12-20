"use client";
// The Days tab's side column, under the day clock: the open day's Practice (its linked questions, with
// "Unlink this day" while the day isn't locked, "Add more questions" once it is (AddQuestions, issue #203); its mistakes and pending catch-up; topic shortcuts; the mock) and Up next (the
// next planned days after the open one, one click to open each). Also CatchUp, the card under the open day
// (left column) when it is today: mistakes due now and work left undone on past days.

import { useMemo, useState } from "react";
import { Button, Card, DateTile, Heading, Text } from "@/components/ui";
import { KIND_LABEL } from "@/components/dashboard/kit";
import { MainEvent } from "@/components/plan/DayParts";
import { DayCatchUp } from "@/components/plan/DayCatchUp";
import { useUnlinkDay } from "@/components/planner/DayBody";
import { AddQuestions } from "@/components/planner/PlanActions";
import { txt } from "@/components/utils";
import { useQuery } from "@/lib/db/client";
import { dayLock } from "@/lib/dashboard";
import { WEEKDAYS_SHORT, formatShort, parseIso, weekday, type IsoDate } from "@/lib/dates";
import { cardLabel, dayCount, pendingSummary, type PlannerDay } from "@/lib/planner";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Today only, under the open day (left column): what else is waiting besides today's own plan, side by side.
 *  Mistakes from earlier days due now (Practise, Mistake log) and work left undone on past days (Open Pending).
 *  Nothing when both are zero. */
export function CatchUp({ today, days }: { today: IsoDate; days: PlannerDay[] }) {
  const { data: due } = useQuery("mistakes.due", { today });
  const pending = pendingSummary(days, today);
  if (due === undefined || (!due && !pending.items)) return null;
  return (
    <Card className="rounded-[22px] shadow-card">
      <Heading level={3} className="mb-3 text-[1.05rem]">
        Catch up today
      </Heading>
      <div className="grid gap-3 sm:grid-cols-2">
        {due > 0 && (
          <div className="grid content-between gap-3 rounded-[16px] border border-line p-4">
            <div>
              <span className="block font-display text-[2rem] leading-none font-bold text-ink tabular-nums">{due}</span>
              <Text variant="hint" className="mt-1">
                {`${due === 1 ? "mistake" : "mistakes"} due for another try`}
              </Text>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button variant="special" size="sm" href={`/practice/day?date=${today}&mistakes=due`}>
                Practise
              </Button>
              <Button variant="ghost" size="sm" href="/planner?tab=mistakes">
                Mistake log
              </Button>
            </div>
          </div>
        )}
        {pending.items > 0 && (
          <div className="grid content-between gap-3 rounded-[16px] border border-line p-4">
            <div>
              <span className="block font-display text-[2rem] leading-none font-bold text-ink tabular-nums">
                {pending.items}
              </span>
              <Text variant="hint" className="mt-1">
                {`${pending.items === 1 ? "item" : "items"} left undone on ${plural(pending.days, "past day")}`}
              </Text>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button variant="soft" size="sm" href="/planner?tab=pending">
                Open Pending
              </Button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

export function PracticeCard({ date, today, hour }: { date: IsoDate; today: IsoDate; hour: number }) {
  const { data } = useQuery("dashboard.day", { date, today });
  const unlinkDay = useUnlinkDay(today, hour);
  const [adding, setAdding] = useState(false);
  const clock = useMemo(() => ({ today, hour }), [today, hour]);
  const day = data?.day;
  if (!data || !day) return null;
  const { questions, topics } = data;
  const locked = dayLock(date, today, hour) === "locked";
  return (
    <Card className="rounded-[22px] shadow-card">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <Heading level={3} className="text-[1.05rem]">
          Practice
        </Heading>
        <Text as="span" variant="hint">
          {formatShort(date)}
        </Text>
      </div>
      {questions.total > 0 ? (
        <MainEvent
          date={date}
          total={questions.total}
          answered={questions.answered}
          correct={questions.correct}
          onUnlink={locked ? undefined : () => void unlinkDay(day.id)}
          onAddMore={locked ? () => setAdding(true) : undefined}
        />
      ) : (
        <>
          <Text variant="muted">No questions are linked to this day.</Text>
          {locked && (
            <Button variant="soft" size="sm" className="mt-2" onClick={() => setAdding(true)}>
              Add questions
            </Button>
          )}
        </>
      )}
      {locked && <AddQuestions open={adding} onClose={() => setAdding(false)} clock={clock} date={date} />}
      <DayCatchUp date={date} />
      {(topics.length > 0 || day.kind === "mock") && (
        <div className="mt-3 flex flex-wrap gap-2">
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
        </div>
      )}
    </Card>
  );
}

export function UpNext({
  from,
  today,
  days,
  onPick,
}: {
  from: IsoDate;
  today: IsoDate;
  days: PlannerDay[];
  onPick: (d: IsoDate) => void;
}) {
  const next = days.filter((d) => d.on_date > from).slice(0, 3);
  if (next.length === 0) return null;
  return (
    <Card className="rounded-[22px] shadow-card">
      <Heading level={3} className="mb-2 text-[1.05rem]">
        Up next
      </Heading>
      <div className="grid gap-1">
        {next.map((d) => (
          <Button
            key={d.on_date}
            variant="ghost"
            onClick={() => onPick(d.on_date)}
            className="h-auto! justify-start! gap-3! rounded-[14px]! px-2! py-2! text-left"
          >
            <DateTile size="sm" big={String(parseIso(d.on_date).d)} small={WEEKDAYS_SHORT[weekday(d.on_date)]} />
            <span className="grid min-w-0 flex-1">
              <span className="truncate font-semibold text-ink">{txt(d.title ?? KIND_LABEL[d.kind])}</span>
              <span className="text-[0.82rem] font-normal text-gray">
                {txt(`${cardLabel(d.on_date, today)} · ${dayCount(d)}`)}
              </span>
            </span>
          </Button>
        ))}
      </div>
    </Card>
  );
}
