"use client";
// The picked-day card beside the wall calendar on /plan: date, title, task summary, task list with check state,
// linked questions count, and Open / Edit buttons.

import { useState } from "react";
import { IconCheck, IconList, IconQuestions } from "@/components/icons";
import { Button, Heading, Rich, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { addDays, formatLong, type IsoDate } from "@/lib/dates";
import { useQuery } from "@/lib/db/client";
import type { MilestoneData } from "@/lib/milestones";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function formatHours(hours: number): string {
  const totalMin = Math.round(hours * 60);
  if (totalMin <= 0) return "";
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

export function PlanDayCard({
  date,
  today,
  milestones,
  onEdit,
}: {
  date: IsoDate;
  today: IsoDate;
  milestones: MilestoneData[];
  onEdit: (date: IsoDate, dayId: string | null) => void;
}) {
  const { data } = useQuery("dashboard.day", { date, today });
  const [showAll, setShowAll] = useState(false);

  const prefix =
    date === today
      ? "Today, "
      : date === addDays(today, 1)
        ? "Tomorrow, "
        : date === addDays(today, -1)
          ? "Yesterday, "
          : "";
  const dayMilestones = milestones.filter((m) => m.on_date === date);
  const day = data?.day ?? null;
  const tasks = data?.tasks ?? [];
  const questions = data?.questions ?? { total: 0, answered: 0, correct: 0 };
  const left = tasks.filter((t) => !t.done).length;
  const title =
    day?.title ||
    (day?.kind === "buffer"
      ? "Rest day"
      : day
        ? day.kind.charAt(0).toUpperCase() + day.kind.slice(1)
        : "Nothing planned");
  const shown = showAll ? tasks : tasks.slice(0, 8);
  const hiddenCount = tasks.length - shown.length;

  const summary = !tasks.length
    ? day?.kind === "exam"
      ? "Nothing to study. You have done the work."
      : "No tasks. Take it easy."
    : `${date > today ? plural(tasks.length, "task") : left ? `${left} of ${plural(tasks.length, "task")} left` : "Everything done"}${day?.hours ? `, about ${formatHours(day.hours)}` : ""}`;

  return (
    <aside
      aria-live="polite"
      className="flex w-full min-w-0 flex-col rounded-[14px] bg-sheet px-6 py-[22px] text-ink shadow-[0_7px_0_var(--wood-dark)] min-[900px]:max-h-[calc(100%-4px)] min-[900px]:w-[320px] min-[900px]:shrink-0 min-[900px]:self-start min-[900px]:overflow-y-auto"
    >
      <Text variant="muted">{`${prefix}${formatLong(date)}`}</Text>
      <Heading
        level={2}
        className="mt-0.5 mb-1 line-clamp-3 shrink-0 text-[28px]! leading-[1.12]! font-semibold text-ink"
      >
        <Rich text={title} />
      </Heading>

      {dayMilestones.map((ms) => (
        <Text key={ms.id} className="mt-1.5 font-hand text-base text-ink">
          {`${ms.name}${ms.note ? `: ${ms.note}` : ""}`}
        </Text>
      ))}

      <Text variant="muted">{summary}</Text>

      {(tasks.length > 0 || questions.total > 0) && (
        <ul className="mt-3 mb-1 grid list-none p-0">
          {shown.map((task) => (
            <li
              key={task.id}
              className="grid grid-cols-[24px_1fr] items-start gap-2.5 border-t border-line py-[9px] leading-[1.35]"
            >
              {task.done ? (
                <IconCheck className="size-5 text-leaf" />
              ) : (
                <span aria-hidden="true" className="size-5 rounded-[6px] border-2 border-gray" />
              )}
              <span className={cx("line-clamp-3 min-w-0 break-words", task.done ? "text-gray" : "text-ink")}>
                {txt(task.body)}
              </span>
            </li>
          ))}
          {hiddenCount > 0 && (
            <li className="grid grid-cols-[24px_1fr] items-center gap-2.5 border-t border-line py-2">
              <IconList className="size-5 text-gray" />
              <Button size="sm" variant="ghost" className="justify-self-start" onClick={() => setShowAll(true)}>
                {`See all ${tasks.length} tasks`}
              </Button>
            </li>
          )}
          {questions.total > 0 && (
            <li className="grid grid-cols-[24px_1fr] items-center gap-2.5 border-t border-line py-[9px] leading-[1.35] text-ink">
              <IconQuestions className="size-5 text-gray" />
              <span>{`${plural(questions.total, "item")} to practise`}</span>
            </li>
          )}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="primary" href={`/today?day=${date}`}>
          {date === today ? "Open today" : "Open this day"}
        </Button>
        <Button variant="soft" onClick={() => onEdit(date, day?.id ?? null)}>
          Edit
        </Button>
      </div>
    </aside>
  );
}
