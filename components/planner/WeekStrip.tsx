"use client";
// The Days tab's week strip: Monday to Sunday of the open day's week (lib/planner.ts weekOf). Each day shows
// its weekday, date and a bar of how much got done, coloured by its state (won green, partial amber, missed
// red); a day that reached the streak target (STREAK_PART, 70%: it counts for the streak, docs/PLANS.md §4) is green too. Click a day to open it; ‹ › step a week, Today jumps back. The ← / → keys step a day (components/utils/useArrowNav.ts).

import { Button, Card, IconButton } from "@/components/ui";
import { IconChevronLeft, IconChevronRight } from "@/components/icons";
import { cx } from "@/components/utils";
import { useArrowNav } from "@/components/utils/useArrowNav";
import { WEEKDAYS_SHORT, addDays, formatLong, parseIso, weekday, type IsoDate } from "@/lib/dates";
import { dayState, weekOf, type DayState, type PlannerDay } from "@/lib/planner";
import { STREAK_PART } from "@/lib/runway";

const BAR: Record<DayState, string> = {
  won: "bg-green",
  partial: "bg-amber",
  missed: "bg-red",
  pending: "bg-accent",
  rest: "bg-gray",
};

export function WeekStrip({
  picked,
  onPick,
  today,
  byDate,
}: {
  picked: IsoDate;
  onPick: (d: IsoDate) => void;
  today: IsoDate;
  byDate: Map<IsoDate, PlannerDay>;
}) {
  useArrowNav(
    () => onPick(addDays(picked, -1)),
    () => onPick(addDays(picked, 1)),
  );
  return (
    <Card className="flex items-center gap-2 rounded-[22px] p-2.5! shadow-card">
      <IconButton label="Previous week" size="sm" onClick={() => onPick(addDays(picked, -7))}>
        <IconChevronLeft />
      </IconButton>
      <div className="grid min-w-0 flex-1 grid-cols-7 gap-1.5 max-[640px]:gap-0.5">
        {weekOf(picked).map((date) => {
          const d = byDate.get(date);
          const total = d ? d.tasks_total + d.questions_total : 0;
          const done = d ? d.tasks_done + d.questions_done : 0;
          const state = d ? dayState(d, today) : null;
          const hit = total > 0 && done / total >= STREAK_PART; // counts for the streak: green
          const isPicked = date === picked;
          return (
            <Button
              key={date}
              variant="ghost"
              onClick={() => onPick(date)}
              aria-pressed={isPicked}
              aria-label={`${formatLong(date)}${total ? `, ${done} of ${total} done` : ""}`}
              className={cx(
                "h-auto! flex-col! gap-1! rounded-[14px]! px-1! py-2!",
                isPicked && "bg-accent-soft! ring-2 ring-accent",
                date === today && !isPicked && "ring-1 ring-hi",
              )}
            >
              <span className="text-[0.72rem] font-semibold text-gray uppercase">{WEEKDAYS_SHORT[weekday(date)]}</span>
              <span
                className={cx(
                  "font-display text-[1.2rem] leading-none font-bold tabular-nums",
                  // today: a darker gold in light theme, so it reads on the pale fill
                  date === today ? "text-[color-mix(in_srgb,var(--hi)_72%,black)] dark:text-hi" : "text-ink",
                  !d && "opacity-40",
                )}
              >
                {parseIso(date).d}
              </span>
              <span className="h-1.5 w-full max-w-[56px] overflow-hidden rounded-full bg-line">
                <span
                  className={cx("block h-full rounded-full", hit ? BAR.won : state ? BAR[state] : "bg-gray")}
                  style={{ width: total ? `${Math.max(6, (done / total) * 100)}%` : "0%" }}
                />
              </span>
            </Button>
          );
        })}
      </div>
      <div className="flex flex-none items-center gap-1.5">
        <Button variant="soft" size="sm" disabled={picked === today} onClick={() => onPick(today)}>
          Today
        </Button>
        <IconButton label="Next week" size="sm" onClick={() => onPick(addDays(picked, 7))}>
          <IconChevronRight />
        </IconButton>
      </div>
    </Card>
  );
}
