"use client";
// A week as seven day buttons, Monday to Sunday: what is on each day shows as dots, today has a gold edge. ‹ › step a
// week, Today jumps back, and ← / → step a day from anywhere on the page. The planner's own strip
// (components/planner/WeekStrip.tsx) shows progress bars instead.

import { Button, IconButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { IconChevronLeft, IconChevronRight } from "@/components/icons";
import { cx } from "@/components/utils/cx";
import { useArrowNav } from "@/components/utils/useArrowNav";
import { WEEKDAYS_SHORT, addDays, formatLong, parseIso, weekday, type IsoDate } from "@/lib/dates";

/** What is on a day: how many things, how many of them done, and whether something is overdue. */
export interface DayMark {
  total: number;
  done: number;
  late?: boolean;
}

export function WeekDays({
  picked,
  onPick,
  today,
  marks,
  noun = ["thing", "things"],
}: {
  picked: IsoDate;
  onPick: (d: IsoDate) => void;
  today: IsoDate;
  marks: ReadonlyMap<IsoDate, DayMark>;
  /** what is counted, one and many: "2 of 3 readings done" */
  noun?: [string, string];
}) {
  useArrowNav(
    () => onPick(addDays(picked, -1)),
    () => onPick(addDays(picked, 1)),
  );
  const monday = addDays(picked, -weekday(picked));
  return (
    <Card className="flex items-center gap-2 rounded-[22px] p-2.5! shadow-card">
      <IconButton label="Previous week" size="sm" onClick={() => onPick(addDays(picked, -7))}>
        <IconChevronLeft />
      </IconButton>
      <div className="grid min-w-0 flex-1 grid-cols-7 gap-1.5 max-[640px]:gap-0.5">
        {[0, 1, 2, 3, 4, 5, 6].map((n) => {
          const date = addDays(monday, n);
          const m = marks.get(date);
          const isPicked = date === picked;
          return (
            <Button
              key={date}
              variant="ghost"
              onClick={() => onPick(date)}
              aria-pressed={isPicked}
              aria-label={`${formatLong(date)}${m ? `, ${m.done} of ${m.total} ${noun[m.total === 1 ? 0 : 1]} done` : ""}`}
              className={cx(
                "h-auto! flex-col! gap-1! rounded-[14px]! px-1! py-2!",
                isPicked && "bg-accent-soft! ring-2 ring-accent",
                date === today && !isPicked && "ring-1 ring-hi",
              )}
            >
              <span className="text-[0.72rem] font-semibold text-gray uppercase">{WEEKDAYS_SHORT[n]}</span>
              <span
                className={cx(
                  "font-display text-[1.2rem] leading-none font-bold tabular-nums",
                  date === today ? "text-[color-mix(in_srgb,var(--hi)_72%,black)] dark:text-hi" : "text-ink",
                  !m && "opacity-40",
                )}
              >
                {parseIso(date).d}
              </span>
              <span className="flex h-1.5 items-center justify-center gap-1">
                {m &&
                  Array.from({ length: Math.min(4, m.total) }, (_, i) => (
                    <i
                      key={i}
                      className={cx(
                        "size-1.5 rounded-full",
                        i < m.done ? "bg-green" : m.late ? "bg-red" : "border border-gray",
                      )}
                    />
                  ))}
              </span>
            </Button>
          );
        })}
      </div>
      <div className="flex flex-none items-center gap-1.5">
        <Button
          variant="soft"
          size="sm"
          className="max-[640px]:hidden!"
          disabled={picked === today}
          onClick={() => onPick(today)}
        >
          Today
        </Button>
        <IconButton label="Next week" size="sm" onClick={() => onPick(addDays(picked, 7))}>
          <IconChevronRight />
        </IconButton>
      </div>
    </Card>
  );
}
