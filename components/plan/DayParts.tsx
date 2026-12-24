"use client";
// Pieces of a plan day shared by the dashboard's agenda and the planner (v1): the day lock beside the
// day's name and the "main event" (the day's linked questions). Unfinished work stays on its own day and shows in
// the Planner's Pending tab (docs/PLANS.md §5).

import { Button, ProgressBar, Text, Tooltip } from "@/components/ui";
import { IconLock, IconLockOpen } from "@/components/icons";
import { cx } from "@/components/utils/cx";
import type { IsoDate } from "@/lib/dates";
import { LOCK_NEVER, dayLock, lockHour, lockLabel } from "@/lib/dashboard";

/** v1's lock beside the day's name: green and open before the lock hour today (Settings → Study), red and locked after (and on past days). */
export function DayLock({ date, today, hour }: { date: IsoDate; today: IsoDate; hour: number }) {
  const lock = dayLock(date, today, hour);
  if (lock === "free") return null;
  const tip =
    lock === "open"
      ? lockHour() >= LOCK_NEVER
        ? "**Today stays open all day.** Its tasks and linked questions can be edited until the day ends. Past days are locked."
        : `**Today is open until ${lockLabel()}.** After ${lockLabel()} today's tasks and linked questions can't be edited or unlinked. You can still tick tasks and solve questions. Tomorrow and later days stay editable.`
      : date === today
        ? `**Today is locked after ${lockLabel()}**, so its tasks and linked questions can't be changed. You can still tick tasks and solve questions. Tomorrow and later days stay editable.`
        : "**This day is over**, so its tasks and linked questions can't be changed. You can still tick tasks and solve questions.";
  return (
    <Tooltip content={tip} placement="bottom">
      <span
        tabIndex={0}
        aria-label={lock === "open" ? "Today is open" : "Locked"}
        className={cx(
          "grid size-[30px] place-items-center rounded-full [&_svg]:size-4",
          lock === "open" ? "bg-green-soft text-green" : "bg-red-soft text-red",
        )}
      >
        {lock === "open" ? <IconLockOpen /> : <IconLock />}
      </span>
    </Tooltip>
  );
}

/** v1's "main event": the day's linked questions in a warm gradient frame; faded once all are answered.
 *  "Practise these questions" opens them (/practice/day?date=). `onUnlink` adds v1's "Unlink this day" button (the
 *  planner shows it while the day isn't locked). */
export function MainEvent({
  date,
  total,
  answered,
  correct,
  onUnlink,
  onAddMore,
}: {
  date: IsoDate;
  total: number;
  answered: number;
  correct: number;
  onUnlink?: () => void;
  /** a locked day: shows "Add more questions" under the Practise button (planner Practice card) */
  onAddMore?: () => void;
}) {
  const done = answered >= total;
  return (
    <div
      className={cx(
        "warm special-border mt-3.5 rounded-[16px] border-2 px-4 py-3.5 shadow-[0_12px_28px_-18px_var(--warm-b)] transition-[opacity,filter] duration-300 [--sp-inner:color-mix(in_srgb,var(--warm-c)_6%,var(--sheet))]",
        done && "opacity-50 saturate-[0.35] hover:opacity-85",
      )}
    >
      <Text as="div" className="special-text font-bold">
        {`${done ? "Done" : "Main event"}: your questions for this day`}
      </Text>
      {total > 0 && (
        <Text variant="small" className="mt-0.5">
          {`${answered} of ${total} answered, ${correct} correct`}
        </Text>
      )}
      <div className="mt-2.5">
        <ProgressBar
          label="Questions answered"
          showLabel={false}
          segments={[{ value: answered, max: total, tone: "warm" }]}
        />
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button variant="special" href={`/practice/day?date=${date}`}>
          Practise these questions
        </Button>
        {onUnlink && total > 0 && (
          <Button variant="soft" onClick={onUnlink}>
            Unlink this day
          </Button>
        )}
      </div>
      {onAddMore && (
        <div className="mt-2">
          <Button variant="soft" size="sm" onClick={onAddMore}>
            Add more questions
          </Button>
        </div>
      )}
    </div>
  );
}
