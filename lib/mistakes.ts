// The Mistake log of a plan day (docs/PLANS.md §2b): its shape and the "Revisit" choices. Pure; the SQL is in
// lib/db/queries/mistakes.ts.

import { addDays, formatShort, type IsoDate } from "@/lib/dates";

/** One line of a date's Mistake log: the questions of one plan day that are still wrong. */
export interface MistakeGroup {
  day_id: number;
  on_date: IsoDate; // the day they were got wrong on: the date itself, or an earlier one whose mistakes come back
  wrong: number;
  revisit_on: IsoDate | null; // the chosen date or the default; null = off
}

/** How many days later mistakes can come back. */
export const REVISIT_DAYS = [1, 2, 3, 5, 7, 14, 30] as const;
/** When a day's mistakes come back unless you choose: this many days after the day, or after the date its questions
 *  were last answered for the first time when that is later. */
export const REVISIT_DEFAULT = 3;
export const REVISIT_OFF = "off";

/** The "Revisit" list of a day: Off, then one date per REVISIT_DAYS, counted from the day, or from today once the day
 *  is past (so a choice is never already over). A saved date that isn't one of them is listed too. */
export function revisitOptions(
  day: IsoDate,
  today: IsoDate,
  saved: IsoDate | null,
): { value: IsoDate | typeof REVISIT_OFF; label: string }[] {
  const from = day > today ? day : today;
  const dates = REVISIT_DAYS.map((n) => ({
    value: addDays(from, n),
    label: `After ${n} day${n === 1 ? "" : "s"} (${formatShort(addDays(from, n))})`,
  }));
  const other = saved && !dates.some((d) => d.value === saved);
  return [
    { value: REVISIT_OFF, label: "Off" },
    ...(other ? [{ value: saved, label: `On ${formatShort(saved)}` }] : []),
    ...dates,
  ];
}
