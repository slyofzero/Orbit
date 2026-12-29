"use client";
// A month calendar: a 6×7 grid (Monday first) with ‹ Today › above it.
// Each day shows a coloured line under its number (green when done with a check, red with "left" when work is left,
// filled accent box on today, brick box on exam/milestone days, plain line ahead, outside days faded).
// Pure display: what a day holds comes in through `days`, and clicking a day calls `onSelect`.

import { useState, type ReactNode } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { Heading } from "@/components/ui/Heading";
import { IconCheck, IconChevronLeft, IconChevronRight } from "@/components/icons";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { resolveCalendarDay, type CalendarDay, type CalendarTone } from "@/lib/calendarLook";
import { MONTHS, WEEKDAYS_SHORT, addMonths, formatDate, monthGrid, parseIso, type IsoDate } from "@/lib/dates";

export type { CalendarDay, CalendarTone };

const LINE: Record<CalendarTone, string> = {
  blue: "bg-blue",
  green: "bg-green",
  amber: "bg-amber",
  accent: "bg-accent",
  red: "bg-red",
  hi: "bg-hi",
  neutral: "bg-line",
};

const DOT: Record<CalendarTone, string> = {
  blue: "bg-blue",
  green: "bg-green",
  amber: "bg-amber",
  accent: "bg-accent",
  red: "bg-red",
  hi: "bg-hi",
  neutral: "bg-gray",
};

const CELL =
  "relative flex min-h-[58px] min-w-0 cursor-pointer flex-col items-start gap-0.5 rounded-[10px] border-0 px-2 py-[5px] text-left font-body leading-tight text-ink transition-colors duration-100 hover:bg-sheet-2 focus-visible:bg-sheet-2 focus-visible:outline-none max-[600px]:min-h-[52px] max-[600px]:px-1 max-[600px]:py-1";

const firstOf = (date: IsoDate) => date.slice(0, 8) + "01";

export function Calendar({
  today,
  selected,
  onSelect,
  days = {},
  legend,
  actions,
}: {
  today: IsoDate;
  selected: IsoDate;
  onSelect: (date: IsoDate) => void;
  days?: Record<IsoDate, CalendarDay>;
  /** the key under the grid: one coloured dot per entry */
  legend?: { tone: CalendarTone; label: ReactNode }[];
  /** extra buttons in the header, after › */
  actions?: ReactNode;
}) {
  // The month shown follows the selected day; ‹ › move it without changing the selection.
  const [view, setView] = useState(firstOf(selected));
  const [seen, setSeen] = useState(selected);
  if (seen !== selected) {
    setSeen(selected);
    setView(firstOf(selected));
  }
  const { y, m } = parseIso(view);
  const grid = monthGrid(y, m);

  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Heading level={2} className="min-w-0 flex-1 text-xl max-[600px]:text-lg">
          {`${MONTHS[m - 1]} ${y}`}
        </Heading>
        <IconButton label="Previous month" className="size-11 sm:size-9" onClick={() => setView(addMonths(view, -1))}>
          <IconChevronLeft />
        </IconButton>
        <Button
          variant="soft"
          size="sm"
          className="min-h-[44px] sm:min-h-[36px]"
          onClick={() => {
            setView(firstOf(today));
            onSelect(today);
          }}
        >
          Today
        </Button>
        <IconButton label="Next month" className="size-11 sm:size-9" onClick={() => setView(addMonths(view, 1))}>
          <IconChevronRight />
        </IconButton>
        {actions}
      </div>

      <div className="grid grid-cols-7 gap-y-1 gap-x-[2px] max-[600px]:gap-x-0">
        {WEEKDAYS_SHORT.map((weekday) => (
          <span
            key={weekday}
            className="truncate px-2 py-1.5 text-left text-sm font-semibold text-gray max-[600px]:px-1 max-[600px]:text-center"
          >
            {weekday}
          </span>
        ))}
        {grid.map(({ date, inMonth }) => {
          const day = days[date];
          const isToday = date === today;
          const isSelected = date === selected;
          const look = resolveCalendarDay({
            date,
            formattedDate: formatDate(date),
            inMonth,
            isToday,
            day,
          });
          const dayNumber = parseIso(date).d;

          return (
            <button
              key={date}
              type="button"
              aria-pressed={isSelected}
              aria-label={look.ariaLabel}
              onClick={() => onSelect(date)}
              className={cx(
                CELL,
                !inMonth && "text-gray opacity-50 hover:bg-sheet-2/60 focus-visible:bg-sheet-2/60",
                isSelected && "bg-sheet-2 shadow-[0_0_0_2px_var(--accent)] hover:bg-sheet-2 focus-visible:bg-sheet-2",
              )}
            >
              <span className="flex h-[27px] w-full min-w-0 items-center gap-1.5 max-[600px]:gap-1">
                <span
                  className={cx(
                    "font-display text-lg leading-[27px] font-semibold tabular-nums",
                    look.boxStyle === "accent" &&
                      "-ml-1 inline-grid min-w-[34px] place-items-center rounded-[9px] bg-accent px-1.5 text-on-accent max-[600px]:-ml-0.5 max-[600px]:min-w-[30px] max-[600px]:px-1",
                    look.boxStyle === "exam" &&
                      "-ml-1 inline-grid min-w-[34px] place-items-center rounded-[9px] bg-brick-dark px-1.5 text-cream max-[600px]:-ml-0.5 max-[600px]:min-w-[30px] max-[600px]:px-1",
                    look.boxStyle === "plain" && look.kind === "left" && "max-[600px]:text-red",
                  )}
                >
                  {dayNumber}
                </span>
                {look.showCheck && (
                  <IconCheck className="size-4 shrink-0 text-green max-[600px]:size-3.5" aria-hidden="true" />
                )}
                {look.showLeftText && (
                  <span
                    aria-hidden="true"
                    className="truncate text-sm font-semibold whitespace-nowrap text-red max-[600px]:hidden"
                  >
                    left
                  </span>
                )}
                {look.showTag && day?.tag && (
                  <span
                    aria-hidden="true"
                    className="truncate text-sm font-semibold whitespace-nowrap text-red max-[600px]:hidden"
                  >
                    {txt(day.tag)}
                  </span>
                )}
              </span>

              {look.lineTone !== "none" && (
                <span aria-hidden="true" className={cx("mt-0.5 h-1 w-full rounded-[4px]", LINE[look.lineTone])} />
              )}

              {inMonth && day?.label && (
                <span aria-hidden="true" className="mt-0.5 w-full truncate text-sm text-gray max-[600px]:hidden">
                  {txt(day.label)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {legend && legend.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1.5 text-sm text-gray">
          {legend.map((item, index) => (
            <span key={index} className="inline-flex items-center gap-1.5">
              <span className={cx("size-2 rounded-full", DOT[item.tone])} />
              {txt(item.label)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
