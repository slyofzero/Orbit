"use client";
// The wall calendar for /plan: binding rings at the top, indigo header with month arrows and countdown,
// Mon-Sun grid with continuous topic lines per week, and footer links to the list and important dates.

import { useMemo, type CSSProperties } from "react";
import { IconChevronLeft, IconChevronRight, IconClock, IconList, IconStar } from "@/components/icons";
import { Button, Heading, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import {
  MONTHS,
  WEEKDAYS_SHORT,
  daysBetween,
  daysInMonth,
  formatLong,
  parseIso,
  toIso,
  weekday,
  type IsoDate,
} from "@/lib/dates";
import type { MilestoneData } from "@/lib/milestones";
import type { PlannerDay } from "@/lib/planner";

function CalendarMural() {
  return (
    <svg
      viewBox="0 0 220 96"
      aria-hidden="true"
      className="pointer-events-none absolute right-6 bottom-0 h-full w-auto opacity-15"
    >
      <circle cx="155" cy="86" r="24" fill="#fff" />
      <circle cx="155" cy="86" r="46" fill="none" stroke="#fff" strokeWidth="1.5" strokeDasharray="3 5" />
      <circle cx="155" cy="86" r="68" fill="none" stroke="#fff" strokeWidth="1.2" />
      <g stroke="#fff" strokeWidth="3" strokeLinecap="round">
        <path d="M155 52V40M155 120V132M121 86H109M189 86H201M131 62L122 53M179 62L188 53" />
      </g>
      <path d="M78 24l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fff" />
      <path d="M196 18l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" fill="#fff" />
    </svg>
  );
}

function shortTitle(day: PlannerDay | undefined): string {
  if (!day) return "Nothing planned";
  if (day.title) return day.title;
  if (day.kind === "buffer") return "Rest day";
  return day.kind.charAt(0).toUpperCase() + day.kind.slice(1);
}

function leftCount(day: PlannerDay): number {
  return Math.max(0, day.tasks_total - day.tasks_done);
}

/** The header's colour, by month (January first, then again from July). */
const MONTH_COLORS = ["#3d6b86", "#77496c", "#3b6a54", "#80502f", "#a5432d", "#574a88"];

const ymOf = (d: IsoDate) => {
  const { y, m } = parseIso(d);
  return y * 12 + (m - 1);
};

export function PlanCalendar({
  plan,
  days,
  milestones,
  today,
  selected,
  onSelect,
  month,
  onMonth,
  onOpenDates,
}: {
  plan: { name: string; starts_on: IsoDate; ends_on: IsoDate };
  days: PlannerDay[];
  milestones: MilestoneData[];
  today: IsoDate;
  selected: IsoDate;
  onSelect: (date: IsoDate) => void;
  month: number;
  onMonth: (next: number) => void;
  onOpenDates: () => void;
}) {
  const byDate = useMemo(() => new Map(days.map((d) => [d.on_date, d])), [days]);
  const msByDate = useMemo(() => {
    const map = new Map<IsoDate, MilestoneData>();
    for (const ms of milestones) {
      if (!map.has(ms.on_date)) map.set(ms.on_date, ms);
    }
    return map;
  }, [milestones]);

  const firstYm = ymOf(plan.starts_on);
  const lastYm = ymOf(plan.ends_on);
  const todayYm = ymOf(today);
  const year = Math.floor(month / 12);
  const monIndex = month % 12;
  const monNum = monIndex + 1;
  const firstDate = toIso(year, monNum, 1);
  const pad = weekday(firstDate);
  const totalDays = daysInMonth(year, monNum);

  // Countdown target: last upcoming milestone, or the plan's end date.
  const target = useMemo(() => {
    const upcoming = [...milestones].sort((a, b) => a.on_date.localeCompare(b.on_date));
    const last = upcoming.at(-1);
    if (last && last.on_date >= today) {
      return {
        date: last.on_date,
        label: byDate.get(last.on_date)?.kind === "exam" || /\bexam\b/i.test(last.name) ? "the exam" : last.name,
      };
    }
    return { date: plan.ends_on, label: byDate.get(plan.ends_on)?.kind === "exam" ? "the exam" : plan.name };
  }, [milestones, plan.ends_on, plan.name, today, byDate]);

  const daysLeft = Math.max(0, daysBetween(today, target.date));

  const labelFor = (date: IsoDate): string => {
    const d = byDate.get(date);
    const ms = msByDate.get(date);
    if (ms && d?.kind !== "exam" && d?.kind !== "mock") return ms.name;
    return shortTitle(d);
  };

  const rows = Math.ceil((pad + totalDays) / 7);

  return (
    <section
      aria-label="Plan calendar"
      className="relative flex min-w-0 flex-1 flex-col rounded-[14px] bg-sheet text-ink shadow-[0_7px_0_var(--wood-dark)] min-[900px]:h-full"
    >
      {/* Binding rings along the top edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[26px] -top-[11px] z-10 h-6 rounded-[4px] bg-[repeating-linear-gradient(90deg,var(--cream)_0_6px,transparent_6px_44px)] drop-shadow-[0_2px_0_rgba(0,0,0,0.33)]"
      />

      {/* Header, in the month's own colour */}
      <header
        style={{ backgroundColor: MONTH_COLORS[monIndex % 6] }}
        className="relative flex shrink-0 items-center gap-1.5 overflow-hidden rounded-t-[14px] px-6 pt-5 pb-3 text-cream max-[899px]:flex-wrap max-[899px]:justify-center max-[899px]:px-2.5 max-[899px]:pt-[18px] max-[899px]:pb-2.5"
      >
        <CalendarMural />
        <div className="relative flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous month"
            disabled={month <= firstYm}
            onClick={() => onMonth(Math.max(firstYm, month - 1))}
            className="grid size-11 cursor-pointer place-items-center rounded-[11px] text-cream transition-colors hover:bg-white/15 focus-visible:bg-white/15 focus-visible:outline-none disabled:cursor-default disabled:opacity-30 [&_svg]:size-5"
          >
            <IconChevronLeft />
          </button>
          <Heading
            level={1}
            className="min-w-[8.2em] text-center font-display text-[28px]! leading-[1.2]! font-semibold text-cream! max-[899px]:min-w-[7.5em] max-[899px]:text-xl!"
            aria-live="polite"
          >
            {`${MONTHS[monIndex]} ${year}`}
          </Heading>
          <button
            type="button"
            aria-label="Next month"
            disabled={month >= lastYm}
            onClick={() => onMonth(Math.min(lastYm, month + 1))}
            className="grid size-11 cursor-pointer place-items-center rounded-[11px] text-cream transition-colors hover:bg-white/15 focus-visible:bg-white/15 focus-visible:outline-none disabled:cursor-default disabled:opacity-30 [&_svg]:size-5"
          >
            <IconChevronRight />
          </button>
          {month !== todayYm && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                onSelect(today);
                onMonth(todayYm);
              }}
              className="ml-1 bg-white/15! text-cream! hover:bg-white/25! focus-visible:bg-white/25!"
            >
              Back to today
            </Button>
          )}
        </div>
        <Text
          as="p"
          className="relative ml-auto text-base text-cream! max-[899px]:ml-0 max-[899px]:w-full max-[899px]:text-center max-[899px]:text-sm"
        >
          <span className="mr-1 font-display text-[28px] font-semibold max-[899px]:text-xl">{daysLeft}</span>
          {txt(daysLeft === 1 ? `day until ${target.label}` : `days until ${target.label}`)}
        </Text>
      </header>

      {/* Mon-Sun grid */}
      <div
        className="grid min-h-0 flex-1 grid-cols-7 gap-y-1 px-4 pt-2 pb-1.5 [grid-template-rows:auto_repeat(var(--rows),minmax(0,1fr))] max-[899px]:px-2 max-[899px]:[grid-template-rows:auto_repeat(var(--rows),minmax(70px,1fr))]"
        style={{ "--rows": rows } as CSSProperties}
      >
        {WEEKDAYS_SHORT.map((wd) => (
          <span key={wd} className="pl-2 text-sm leading-6 font-semibold text-gray max-[600px]:pl-[5px]">
            {wd}
          </span>
        ))}
        {Array.from({ length: pad }, (_, index) => (
          <span key={`pad-${index}`} aria-hidden="true" />
        ))}
        {Array.from({ length: totalDays }, (_, index) => {
          const dayNum = index + 1;
          const date = toIso(year, monNum, dayNum);
          const inPlan = date >= plan.starts_on && date <= plan.ends_on;
          if (!inPlan) {
            return (
              <div
                key={date}
                className="flex min-h-[44px] flex-col rounded-[10px] px-2 py-[5px] text-gray opacity-50 max-[600px]:px-[5px] max-[600px]:py-1"
              >
                <span className="font-display text-xl leading-[27px] font-semibold">{dayNum}</span>
              </div>
            );
          }

          const d = byDate.get(date);
          const ms = msByDate.get(date);
          const isToday = date === today;
          const isExam = d?.kind === "exam";
          const isSelected = date === selected;
          const isPast = date < today;
          const left = d && isPast ? leftCount(d) : 0;
          const state = isToday ? "today" : isExam ? "exam" : !isPast ? "future" : left > 0 ? "left" : "done";

          // Continuous line across consecutive days in the same week row with the same title.
          const col = (pad + index) % 7;
          const myLabel = labelFor(date);
          const sameAs = (offset: number) => {
            const otherDayNum = dayNum + offset;
            if (otherDayNum < 1 || otherDayNum > totalDays) return false;
            const otherDate = toIso(year, monNum, otherDayNum);
            if (otherDate < plan.starts_on || otherDate > plan.ends_on) return false;
            return labelFor(otherDate) === myLabel;
          };
          const isFrom = col === 0 || !sameAs(-1);
          let run = 1;
          while (col + run < 7 && sameAs(run)) run += 1;
          const isTo = col + run - 1 === col;

          const ariaLabel = [
            formatLong(date),
            shortTitle(d),
            isToday ? "Today" : state === "left" ? `${left} left over` : state === "done" ? "Finished" : "",
          ]
            .filter(Boolean)
            .join(". ");

          const barColor =
            state === "exam"
              ? "bg-[#a5432d]"
              : state === "done"
                ? "bg-leaf"
                : state === "left"
                  ? "bg-brick"
                  : "bg-line";

          return (
            <button
              key={date}
              type="button"
              aria-pressed={isSelected}
              aria-label={ariaLabel}
              onClick={() => onSelect(date)}
              className={cx(
                "relative flex min-h-[44px] cursor-pointer flex-col rounded-[10px] px-2 py-[5px] text-left leading-tight text-ink transition-colors hover:bg-sheet-2 focus-visible:bg-sheet-2 focus-visible:outline-none max-[600px]:py-1 max-[600px]:pr-0 max-[600px]:pl-[5px]",
                isSelected && "bg-sheet-2 shadow-[0_0_0_2px_var(--accent)]",
              )}
            >
              <span className="flex h-[27px] shrink-0 items-center gap-[7px] max-[600px]:gap-1">
                <span
                  className={cx(
                    "font-display text-xl leading-[27px] font-semibold",
                    isToday &&
                      "-ml-1 min-w-[34px] rounded-[9px] bg-accent px-1.5 text-center text-on-accent max-[600px]:-ml-0.5 max-[600px]:min-w-[30px] max-[600px]:px-1",
                    !isToday && isExam && "-ml-1 min-w-[34px] rounded-[9px] bg-[#a5432d] px-1.5 text-center text-cream",
                    !isToday && !isExam && state === "left" && "max-[600px]:text-red",
                  )}
                >
                  {dayNum}
                </span>
                {isToday ? (
                  <span className="truncate text-sm font-semibold whitespace-nowrap text-ink max-[600px]:hidden">
                    Today
                  </span>
                ) : state === "left" ? (
                  <span className="truncate text-sm font-semibold whitespace-nowrap text-red max-[600px]:hidden">
                    {`${left} left`}
                  </span>
                ) : isExam || ms ? (
                  <IconStar
                    className={cx(
                      "size-[17px] shrink-0 text-accent",
                      isExam ? "max-[600px]:hidden" : "max-[600px]:size-[14px]",
                    )}
                  />
                ) : d?.kind === "mock" ? (
                  <IconClock className="size-[17px] max-[600px]:size-[14px] shrink-0 text-accent" />
                ) : null}
              </span>

              {/* Continuous status line */}
              <span
                aria-hidden="true"
                className={cx(
                  "absolute top-[35px] h-[4px]",
                  barColor,
                  isFrom ? "left-2 rounded-l-[4px] max-[600px]:left-1" : "left-0",
                  isTo ? "right-2 rounded-r-[4px] max-[600px]:right-1" : "right-0",
                )}
              />

              {/* Topic title once per run */}
              {isFrom && (
                <span
                  className={cx(
                    "pointer-events-none absolute top-10 left-2 z-10 truncate text-sm text-gray max-[600px]:left-[5px]",
                    run < 2 && "max-[600px]:hidden",
                  )}
                  style={{ width: `calc(${run * 100}% - 16px)` }}
                >
                  {txt(myLabel)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Footer actions */}
      <footer className="flex shrink-0 flex-wrap gap-[7px] px-4 pt-1 pb-[13px] max-[899px]:px-2 max-[899px]:pb-3">
        <Button size="sm" variant="soft" href="/plan/list" icon={<IconList />}>
          See it as a list
        </Button>
        <Button size="sm" variant="soft" onClick={onOpenDates} icon={<IconStar />}>
          Important dates
        </Button>
      </footer>
    </section>
  );
}
