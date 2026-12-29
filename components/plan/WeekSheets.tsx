"use client";
// A week's days hanging as pinned sheets on a sagging cord (/plan/list): four on the top cord,
// three plus a sun summary postcard on the bottom cord. Single column with a vertical cord on phones.

import type { CSSProperties, ReactNode } from "react";
import { Peg, RopeRow, useWindowWidth } from "@/components/rooftop/RopeRow";
import { KIND_LABEL } from "@/components/dashboard/kit";
import { IconCheck } from "@/components/icons";
import { Button, Heading, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { WEEKDAYS_SHORT, parseIso, weekday, type IsoDate } from "@/lib/dates";
import type { MilestoneData } from "@/lib/milestones";
import { dayLock } from "@/lib/dashboard";
import type { PlanDayKind } from "@/types/tables";

export type WeekSheetDay = {
  id: string | null;
  on_date: IsoDate;
  title: string | null;
  kind: PlanDayKind;
  tasks: { id: string; body: string; done: boolean }[];
  questions_total: number;
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const KIND_COLOR: Record<PlanDayKind, string> = {
  study: "#3d6b86",
  light: "#3b6a54",
  mock: "#a5432d",
  crunch: "#80502f",
  buffer: "#80502f",
  exam: "#b5761c",
  taper: "#77496c",
};

const KIND_ART: Record<PlanDayKind, ReactNode> = {
  study: (
    <>
      <path d="M8 40V12Q20 6 32 12Q44 6 56 12V40Q44 34 32 40Q20 34 8 40Z" fill="#fff6e0" />
      <path
        d="M32 12V40M14 18Q21 15 27 18M14 25Q21 22 27 25M37 18Q44 15 50 18M37 25Q44 22 50 25"
        stroke="#3d6b86"
        strokeWidth="2"
        fill="none"
      />
    </>
  ),
  light: (
    <>
      <path d="M12 6H44V42H12Z" fill="#fff6e0" />
      <path d="M18 14l3 3 5-6M18 26l3 3 5-6M31 15H39M31 27H39" stroke="#3b6a54" strokeWidth="2.5" fill="none" />
      <path d="M52 6l5 3L44 34l-6 4 1-7Z" fill="#f6b64b" />
    </>
  ),
  taper: (
    <>
      <path d="M32 8a17 17 0 1 1-16 11" stroke="#fff6e0" strokeWidth="5" fill="none" />
      <path d="M10 9l5 13 11-7Z" fill="#fff6e0" />
      <path d="M32 17V26L38 30" stroke="#f6b64b" strokeWidth="3.5" fill="none" />
    </>
  ),
  mock: (
    <>
      <circle cx="32" cy="27" r="17" fill="#fff6e0" />
      <path d="M27 4H37M32 4V10M47 12L51 8" stroke="#fff6e0" strokeWidth="4" />
      <path d="M32 27V16M32 27L39 31" stroke="#a5432d" strokeWidth="3" fill="none" />
    </>
  ),
  buffer: (
    <>
      <path d="M14 18H44V28A15 15 0 0 1 14 28Z" fill="#fff6e0" />
      <path d="M44 21h4a5 5 0 0 1 0 11h-6" stroke="#fff6e0" strokeWidth="3.5" fill="none" />
      <path d="M23 13q-4-4 0-8M33 13q-4-4 0-8" stroke="#fff6e0" strokeWidth="2.5" fill="none" />
      <path d="M17 22H41V27A12 12 0 0 1 17 27Z" fill="#c67b45" />
    </>
  ),
  crunch: (
    <>
      <path d="M14 18H44V28A15 15 0 0 1 14 28Z" fill="#fff6e0" />
      <path d="M44 21h4a5 5 0 0 1 0 11h-6" stroke="#fff6e0" strokeWidth="3.5" fill="none" />
      <path d="M17 22H41V27A12 12 0 0 1 17 27Z" fill="#c67b45" />
    </>
  ),
  exam: <path d="M32 3l7.5 14.5 16 2.5-11.5 11.5 2.5 16L32 40l-14.5 7.5 2.5-16L8.5 20l16-2.5Z" fill="#fff6e0" />,
};

const TILTS = [-1.1, 0.8, -0.5, 1.2, 0.9, -1, 0.6];

function DaySheet({
  day,
  index,
  weekTitle,
  milestones,
  today,
  hour,
  onEdit,
}: {
  day: WeekSheetDay;
  index: number;
  weekTitle: string;
  milestones: MilestoneData[];
  today: IsoDate;
  hour: number;
  onEdit: (date: IsoDate) => void;
}) {
  const isToday = day.on_date === today;
  const isPast = day.on_date < today;
  const locked = dayLock(day.on_date, today, hour) === "locked";
  const left = day.tasks.filter((t) => !t.done).length;
  const more = day.tasks.length > 6 ? day.tasks.length - 5 : 0;
  const shownTasks = day.tasks.slice(0, more ? 5 : 6);
  const tag = isToday ? "Today" : isPast && day.tasks.length > 0 ? (left > 0 ? `${left} left` : "Done") : "";
  const dayNum = parseIso(day.on_date).d;
  const wd = WEEKDAYS_SHORT[weekday(day.on_date)];
  const tilt = TILTS[index % TILTS.length];
  const ms = milestones.filter((m) => m.on_date === day.on_date);

  return (
    <article
      style={{ "--tilt": `${tilt}deg` } as CSSProperties}
      className={cx(
        "rope-card relative flex origin-top flex-col rounded-[5px] bg-sheet text-ink transition-[rotate] duration-[250ms] hover:rotate-0 min-[900px]:rotate-(--tilt) motion-reduce:transition-none",
        isToday && "is-now",
      )}
    >
      <Peg />

      {/* Coloured top band */}
      <div
        style={{ backgroundColor: KIND_COLOR[day.kind] }}
        className="flex items-center gap-2.5 rounded-t-[5px] px-3 pt-3.5 pb-[9px] text-cream"
      >
        <svg
          viewBox="0 0 64 50"
          aria-hidden="true"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-[35px] w-[44px] shrink-0 max-[1100px]:min-[900px]:hidden"
        >
          {KIND_ART[day.kind]}
        </svg>
        <div className="grid min-w-0 grid-cols-[auto_1fr] items-baseline gap-x-1.5 leading-[1.15]">
          <span className="text-sm font-medium">{wd}</span>
          <span className="font-display text-[28px] leading-none font-semibold">{dayNum}</span>
          <span className="col-span-2 text-sm text-cream/90 capitalize">{KIND_LABEL[day.kind]}</span>
        </div>
        {tag && (
          <span
            className={cx(
              "ml-auto self-start rounded-[7px] px-2 text-sm leading-6 font-semibold whitespace-nowrap",
              isToday
                ? "bg-glow text-book-ink"
                : left > 0 && isPast
                  ? "bg-cream text-brick-dark"
                  : "bg-white/20 text-cream",
            )}
          >
            {tag}
          </span>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col px-3.5 pt-[9px]">
        {day.title && day.title !== weekTitle && day.title !== "Mock test" && day.title !== "Exam day" && (
          <Heading level={3} className="mb-1 line-clamp-2 text-base! leading-tight! font-semibold text-ink">
            {txt(day.title)}
          </Heading>
        )}
        {ms.map((m) => (
          <Text key={m.id} as="p" className="mb-1 font-display text-base leading-tight font-semibold text-ink">
            {txt(m.name)}
          </Text>
        ))}

        {day.tasks.length > 0 ? (
          <ul className="m-0 grid list-none gap-1.5 p-0">
            {shownTasks.map((task) => (
              <li
                key={task.id}
                className={cx(
                  "grid grid-cols-[18px_1fr] items-start gap-2 text-sm leading-[1.3]",
                  task.done ? "text-gray" : "text-ink",
                )}
              >
                {task.done ? (
                  <IconCheck className="size-[18px] text-leaf" />
                ) : (
                  <span
                    aria-hidden="true"
                    className={cx(
                      "mt-[3px] ml-[2px] size-3.5 rounded-full border-[1.8px]",
                      isPast ? "border-red bg-red/15" : "border-gray",
                    )}
                  />
                )}
                <span className="line-clamp-2 min-w-0 break-words">{txt(task.body)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Text as="p" className="text-sm text-gray">
            {day.kind === "exam" ? "Nothing to study. Good luck!" : "Nothing planned. Put your feet up."}
          </Text>
        )}
        {more > 0 && (
          <Text as="p" className="mt-1 pl-[26px] text-sm text-gray">
            {`and ${more} more`}
          </Text>
        )}
        {day.questions_total > 0 && (
          <Text as="p" className="mt-1.5 pl-[26px] text-sm text-gray">
            {plural(day.questions_total, "item")}
          </Text>
        )}
      </div>

      {/* Footer actions */}
      <div className="mt-auto flex gap-1 px-1.5 pt-[5px] pb-1.5">
        <Button
          size="sm"
          variant="ghost"
          href={`/today?day=${day.on_date}`}
          className="min-h-11! px-[9px]! text-accent! hover:underline"
        >
          Open
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onEdit(day.on_date)}
          className="min-h-11! px-[9px]! text-accent! hover:underline"
        >
          {locked ? "View" : "Edit"}
        </Button>
      </div>
    </article>
  );
}

function WeekPostcard({ done, total }: { done: number; total: number }) {
  const frac = total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
  const sunY = Math.round(104 - 66 * frac);
  return (
    <div
      role="group"
      aria-label={`${done} of ${total} tasks done this week`}
      className="rope-card relative rounded-[5px] bg-sheet p-2.5 pb-3 text-ink min-[900px]:rotate-[1.6deg]"
    >
      <Peg />
      <svg viewBox="0 0 200 130" aria-hidden="true" className="block w-full rounded-[3px]">
        <rect width="200" height="130" fill="#f3b26b" />
        <circle cx="100" cy={sunY} r="42" fill="#f8c98a" />
        <circle cx="100" cy={sunY} r="26" fill="#fff0c4" />
        <path d="M0 92Q40 62 86 84T200 74V130H0Z" fill="#a4604f" />
        <path d="M0 108Q60 86 112 102T200 96V130H0Z" fill="#6f3f48" />
        <path d="M34 98v-14h16v14M62 96v-20h14v20M140 100v-18h18v18" fill="#4d2b38" />
        <path d="M69 76l-4-8h8Z" fill="#4d2b38" />
        <path d="M41 88h3M67 82h3M147 88h3" stroke="#ffd98a" strokeWidth="4" />
      </svg>
      <Text as="p" className="mt-2 px-1 text-sm text-gray">
        <span className="font-display text-xl font-semibold text-ink">{`${done} of ${total}`}</span> tasks done this
        week
      </Text>
    </div>
  );
}

export function WeekSheets({
  days,
  weekTitle,
  milestones,
  today,
  hour,
  onEdit,
}: {
  days: WeekSheetDay[];
  weekTitle: string;
  milestones: MilestoneData[];
  today: IsoDate;
  hour: number;
  onEdit: (date: IsoDate) => void;
}) {
  const total = days.reduce((sum, d) => sum + d.tasks.length, 0);
  const done = days.reduce((sum, d) => sum + d.tasks.filter((t) => t.done).length, 0);
  const phone = useWindowWidth() < 900;

  const sheet = (day: WeekSheetDay, index: number) => (
    <DaySheet
      key={day.on_date}
      day={day}
      index={index}
      weekTitle={weekTitle}
      milestones={milestones}
      today={today}
      hour={hour}
      onEdit={onEdit}
    />
  );
  const card = <WeekPostcard key="week" done={done} total={total} />;

  if (phone) return <RopeRow columns={1}>{[...days.map(sheet), card]}</RopeRow>;
  return (
    <div className="grid gap-[26px]">
      <RopeRow columns={4}>{days.slice(0, 4).map(sheet)}</RopeRow>
      <RopeRow columns={4}>{[...days.slice(4).map((day, i) => sheet(day, i + 4)), card]}</RopeRow>
    </div>
  );
}
