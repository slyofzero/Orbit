"use client";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { WEEKDAYS_SHORT, parseIso, weekday, type IsoDate } from "@/lib/dates";
import { weekOf, type PlannerDay } from "@/lib/planner";
import { moonPhasePath } from "@/lib/todayScene";

export type MoonWeekDay = {
  date: string;
  weekday: string;
  day: number;
  done: number;
  total: number;
  state: "past" | "today" | "future" | "rest";
};

/** The week around a day, as the strip shows it. */
export function moonWeekDays(picked: IsoDate, byDate: Map<IsoDate, PlannerDay>, today: IsoDate): MoonWeekDay[] {
  return weekOf(picked).map((date) => {
    const entry = byDate.get(date);
    return {
      date,
      weekday: WEEKDAYS_SHORT[weekday(date)],
      day: parseIso(date).d,
      done: entry ? entry.tasks_done + entry.questions_done : 0,
      total: entry ? entry.tasks_total + entry.questions_total : 0,
      state: date === today ? "today" : date < today ? "past" : !entry || entry.kind === "buffer" ? "rest" : "future",
    };
  });
}

/** Seven-day strip of small moons; each moon fills to its share of tasks done. */
export function MoonWeek({
  days,
  selected,
  onSelect,
  onPrevious,
  onNext,
  className,
}: {
  days: MoonWeekDay[];
  selected: string;
  onSelect: (date: string) => void;
  onPrevious?: () => void;
  onNext?: () => void;
  className?: string;
}) {
  return (
    <div
      className={cx(
        "grid max-w-[420px] grid-cols-[26px_repeat(7,minmax(0,1fr))_26px] items-center max-[900px]:max-w-none max-[900px]:grid-cols-[28px_repeat(7,minmax(0,1fr))_28px]",
        className,
      )}
      role="group"
      aria-label="Week of days"
    >
      <button
        type="button"
        onClick={onPrevious}
        disabled={!onPrevious}
        aria-label="Week before"
        className="grid min-h-[44px] cursor-pointer place-items-center rounded-xl text-[28px] leading-none text-on-sky hover:bg-sheet/15 focus-visible:bg-sheet/15 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-30"
      >
        {"\u2039"}
      </button>

      {days.slice(0, 7).map((item) => {
        const fraction = item.total > 0 ? item.done / item.total : 0;
        const phase = moonPhasePath(fraction, 13);
        const isSelected = item.date === selected;
        const isToday = item.state === "today";
        const isLate = item.state === "past" && item.total > 0 && item.done < item.total;
        const statusText = item.total > 0 ? `${item.done} of ${item.total} done` : "nothing planned";
        const shortWeekday = item.weekday.slice(0, 2);

        return (
          <button
            key={item.date}
            type="button"
            aria-pressed={isSelected}
            aria-label={`${item.weekday}, ${item.date}, ${statusText}`}
            onClick={() => onSelect(item.date)}
            className={cx(
              "grid min-h-[86px] cursor-pointer content-center justify-items-center gap-1 rounded-[14px] px-0 py-1.5 font-body text-base leading-none font-semibold text-on-sky tabular-nums transition-colors duration-150 focus-visible:outline-none max-[900px]:min-h-[78px]",
              isSelected ? "bg-on-sky/20" : "hover:bg-on-sky/10 focus-visible:bg-on-sky/10",
            )}
          >
            <span className={cx("text-sm font-medium", isSelected ? "text-on-sky" : "text-on-sky-2")}>
              {txt(shortWeekday)}
            </span>
            <svg viewBox="-15 -15 30 30" className="size-[30px] overflow-visible" aria-hidden="true">
              <circle
                r={13}
                fill="var(--today-dark)"
                stroke={isToday ? "var(--today-lit)" : "var(--today-edge)"}
                strokeWidth={isToday ? 2.2 : 1.2}
              />
              {phase.kind === "full" && <circle r={13} fill={isLate ? "var(--today-late)" : "var(--today-lit)"} />}
              {phase.kind === "arc" && <path d={phase.path} fill={isLate ? "var(--today-late)" : "var(--today-lit)"} />}
            </svg>
            <span className="text-base font-semibold">{item.day}</span>
          </button>
        );
      })}

      <button
        type="button"
        onClick={onNext}
        disabled={!onNext}
        aria-label="Week after"
        className="grid min-h-[44px] cursor-pointer place-items-center rounded-xl text-[28px] leading-none text-on-sky hover:bg-sheet/15 focus-visible:bg-sheet/15 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-30"
      >
        {"\u203a"}
      </button>
    </div>
  );
}
