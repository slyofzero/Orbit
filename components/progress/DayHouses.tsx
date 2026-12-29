"use client";
// The last 14 days drawn as little buildings matching the mockup's `.bars`: a repeating grid of lit windows on a
// leaf-dark block (~43px wide, height scaled by count up to 145px). Hover or focus a building for its date and counts.

import { Tooltip } from "@/components/ui";
import { formatShort } from "@/lib/dates";
import { accuracy, formatDurationSpaced, formatPct, type DayActivity } from "@/lib/stats";

const MAX_HEIGHT = 145;

const WINDOW_STYLE = {
  background:
    "linear-gradient(90deg, transparent 50%, var(--leaf-dark) 50%) 0 0 / 16px 100%, linear-gradient(transparent 9px, var(--leaf-dark) 9px) 3px 4px / 100% 18px, #ffd27d",
  boxShadow: "inset 0 5px 0 var(--leaf-dark), inset 0 0 0 4px var(--leaf-dark)",
} as const;

export function DayHouses({ days }: { days: DayActivity[] }) {
  const peak = Math.max(4, ...days.map((day) => day.answered));

  return (
    <div
      className="mt-3 flex h-[170px] items-end gap-1.5"
      role="img"
      aria-label={`Questions answered on each of the last ${days.length} days`}
    >
      {days.map((day, index) => {
        const dayNum = day.day.slice(8).replace(/^0/, "");
        const isToday = index === days.length - 1;
        const height = day.answered === 0 ? 3 : Math.max(12, Math.round((day.answered / peak) * MAX_HEIGHT));
        const tip = day.answered
          ? `**${formatShort(day.day)}**${isToday ? " (today)" : ""}: ${day.answered} answered, ${formatPct(accuracy(day.correct, day.answered - day.correct))} right, ${formatDurationSpaced(day.time_ms)}`
          : `**${formatShort(day.day)}**${isToday ? " (today)" : ""}: nothing answered`;

        return (
          <Tooltip key={day.day} content={tip} placement="top" className="flex h-full min-w-0 flex-1">
            <div
              tabIndex={0}
              aria-label={tip.replace(/\*\*/g, "")}
              className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1 rounded-[4px] focus-visible:outline-none"
            >
              {day.answered === 0 ? (
                <div className="h-[3px] w-full max-w-[43px] rounded-t-[3px] bg-leaf-dark/80 transition-colors group-hover:bg-glow group-focus-visible:bg-glow" />
              ) : (
                <div
                  className="w-full max-w-[43px] rounded-t-[3px] transition-transform duration-150 group-hover:-translate-y-0.5 group-focus-visible:-translate-y-0.5 motion-reduce:transition-none"
                  style={{ ...WINDOW_STYLE, height: `${height}px` }}
                />
              )}
              <span
                className={
                  isToday
                    ? "text-[14px] leading-none font-semibold text-on-sky tabular-nums"
                    : "text-[14px] leading-none text-on-sky-2 tabular-nums"
                }
              >
                {dayNum}
              </span>
            </div>
          </Tooltip>
        );
      })}
    </div>
  );
}
