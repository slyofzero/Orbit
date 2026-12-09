"use client";
// The Days tab's open day: date tile, "Today" / "Tomorrow" / weekday with the day lock, the kind and a
// copy-as-AI-prompt button, then the day's title, its note (cut short when long, with More) and its tasks,
// folded so a long day stays short (lib/planner.ts foldTasks): the ones still to do first, the first
// TASKS_SHOWN of them with "Show N more", ticked ones in an "N done" fold. Tick all sits in the list's header.
// The day's practice (questions, mistakes, topics, the mock) is beside it: components/planner/DaySide.tsx.

import { useState } from "react";
import {
  Button,
  Card,
  Checkbox,
  CopyButton,
  DateTile,
  Disclosure,
  Heading,
  Loading,
  Pill,
  ProgressBar,
  Text,
} from "@/components/ui";
import { KIND_LABEL, KIND_PILL } from "@/components/dashboard/kit";
import { DayLock } from "@/components/plan/DayParts";
import { useMutation, useQuery } from "@/lib/db/client";
import { WEEKDAYS_SHORT, formatLong, parseIso, weekday, type IsoDate } from "@/lib/dates";
import { dayHelpPrompt } from "@/lib/dashboard";
import { cardLabel, emptyDayNote, foldTasks } from "@/lib/planner";

const TASKS_SHOWN = 6; // tasks still to do shown before "Show N more"
const NOTE_SHOWN = 180; // a longer note is cut here, with More

export function DayPanel({
  date,
  today,
  hour,
  plan,
}: {
  date: IsoDate;
  today: IsoDate;
  hour: number;
  plan: { starts_on: IsoDate; ends_on: IsoDate };
}) {
  const { data } = useQuery("dashboard.day", { date, today });
  const [fullNote, setFullNote] = useState(false);
  const day = data?.day;
  const note = day?.note ?? "";
  const longNote = note.length > NOTE_SHOWN;
  return (
    <Card className="rounded-[22px] shadow-card">
      <div className="flex items-center gap-3.5">
        <DateTile big={String(parseIso(date).d)} small={WEEKDAYS_SHORT[weekday(date)]} highlight={date === today} />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Heading level={2} className="text-[1.35rem]">
              {cardLabel(date, today)}
            </Heading>
            <DayLock date={date} today={today} hour={hour} />
          </div>
          <Text variant="hint">{formatLong(date)}</Text>
        </div>
        {day && data && (
          <span className="ml-auto flex flex-none items-center gap-2">
            <Pill tone={KIND_PILL[day.kind]}>{KIND_LABEL[day.kind]}</Pill>
            <CopyButton
              hint="Copy this day as a prompt for an AI chat"
              text={() =>
                dayHelpPrompt({
                  date,
                  kindLabel: KIND_LABEL[day.kind],
                  hours: day.hours,
                  title: day.title,
                  note: day.note,
                  tasks: data.tasks.map((t) => t.body),
                  topics: data.topics.map((t) => t.name),
                  questions: data.questions.total,
                })
              }
            />
          </span>
        )}
      </div>

      {!data && <Loading size="inline" label="Loading the day…" />}
      {data && !day && (
        <Text variant="muted" className="mt-4">
          {`Nothing is planned for this day. ${emptyDayNote(date, plan)}`.trim()}
        </Text>
      )}
      {data && day && (
        <>
          {(day.title || day.hours) && (
            <div className="mt-4 flex flex-wrap items-baseline gap-x-1.5">
              {day.title && (
                <Text as="span" className="text-[1.15rem] font-bold">
                  {day.title}
                </Text>
              )}
              {day.hours ? (
                <Text as="span" variant="hint" className="whitespace-nowrap">
                  {`· ${day.hours} h`}
                </Text>
              ) : null}
            </div>
          )}
          {note && (
            <div className="mt-1">
              <Text variant="hint">{longNote && !fullNote ? `${note.slice(0, NOTE_SHOWN).trimEnd()}…` : note}</Text>
              {longNote && (
                <Button variant="ghost" size="sm" className="-ml-2" onClick={() => setFullNote(!fullNote)}>
                  {fullNote ? "Less" : "More"}
                </Button>
              )}
            </div>
          )}
          <Tasks dayId={day.id} tasks={data.tasks} />
        </>
      )}
    </Card>
  );
}

type Task = { id: number; body: string; done: boolean };

function Tasks({ dayId, tasks }: { dayId: number; tasks: Task[] }) {
  const { run: tickTask } = useMutation("plan.tickTask");
  const { run: tickDay } = useMutation("plan.tickDay");
  const [all, setAll] = useState(false);
  if (tasks.length === 0)
    return (
      <Text variant="muted" className="mt-4">
        No tasks on this day.
      </Text>
    );
  const { todo, hidden, done } = foldTasks(tasks, TASKS_SHOWN, all);
  const left = tasks.length - done.length;
  const allDone = left === 0;
  const box = (t: Task) => (
    <Checkbox
      key={t.id}
      variant="task"
      checked={t.done}
      burst={left === 1 && !t.done ? 60 : 12}
      onChange={(d) => tickTask({ taskId: t.id, done: d })}
      label={t.body}
    />
  );
  return (
    <div className="mt-5">
      <div className="mb-2 flex items-center gap-3">
        <Heading level={3} className="text-[1.05rem]">
          Tasks
        </Heading>
        <Text as="span" variant="hint" className="tabular-nums">{`${done.length} of ${tasks.length} done`}</Text>
        <div className="max-w-[160px] min-w-[60px] flex-1">
          <ProgressBar
            label="Tasks done"
            showLabel={false}
            showValue={false}
            value={done.length}
            max={tasks.length}
            tone={allDone ? "green" : "accent"}
          />
        </div>
        <Button variant="soft" size="sm" className="ml-auto" onClick={() => tickDay({ dayId, done: !allDone })}>
          {allDone ? "Untick all" : "Tick all"}
        </Button>
      </div>
      {allDone ? <Text variant="muted">Every task is ticked. Well done.</Text> : todo.map(box)}
      {hidden > 0 && (
        <Button variant="ghost" size="sm" className="mt-1" onClick={() => setAll(true)}>
          {`Show ${hidden} more`}
        </Button>
      )}
      {all && left > TASKS_SHOWN && (
        <Button variant="ghost" size="sm" className="mt-1" onClick={() => setAll(false)}>
          Show fewer
        </Button>
      )}
      {done.length > 0 && (
        <Disclosure className="mt-3 rounded-[16px]" title={`${done.length} done`}>
          {done.map(box)}
        </Disclosure>
      )}
    </div>
  );
}
