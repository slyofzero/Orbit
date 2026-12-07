// The Mistake log (docs/PLANS.md §2b): its shape, the Planner tab's cards and the "Revisit" choices. Pure; the SQL is in
// lib/db/queries/mistakes.ts.

import { addDays, formatShort, type IsoDate } from "@/lib/dates";
import type { PlanDayKind } from "@/types/tables";

/** What a date's one-line Mistake log counts: the questions of one plan day that are still wrong. */
export interface MistakeGroup {
  day_id: number;
  on_date: IsoDate; // the day they were got wrong on: the date itself, or an earlier one whose mistakes come back
  wrong: number;
}

/** One mistake of one plan day, as `mistakes.log` reads it. A question on several days has a row for each. */
export interface MistakeRow {
  day_id: number;
  on_date: IsoDate;
  title: string | null;
  kind: PlanDayKind;
  id: string; // the question
  stem: string; // its start
  topic: string | null;
  revisit_on: IsoDate | null; // null = off
}

/** One card of the Planner's Mistake log tab: a day and its questions that are still wrong. */
export interface MistakeDay extends Pick<MistakeRow, "day_id" | "on_date" | "title" | "kind"> {
  questions: Pick<MistakeRow, "id" | "stem" | "topic" | "revisit_on">[];
  revisits: { on: IsoDate | null; wrong: number }[]; // when they come back, soonest first; null = off (last). Several
  // when some are also on another day that decides their date
}

const byDate = (a: IsoDate | null, b: IsoDate | null) =>
  a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? -1 : 1;

/** The tab's cards: the soonest revisit first (so overdue days lead), then the older day; days that are Off last. */
export function mistakeDays(rows: MistakeRow[]): MistakeDay[] {
  const days = new Map<number, MistakeDay>();
  for (const { day_id, on_date, title, kind, ...q } of rows) {
    let d = days.get(day_id);
    if (!d) days.set(day_id, (d = { day_id, on_date, title, kind, questions: [], revisits: [] }));
    d.questions.push(q);
    const r = d.revisits.find((x) => x.on === q.revisit_on);
    if (r) r.wrong++;
    else d.revisits.push({ on: q.revisit_on, wrong: 1 });
  }
  const list = [...days.values()];
  for (const d of list) d.revisits.sort((a, b) => byDate(a.on, b.on));
  return list.sort((a, b) => byDate(a.revisits[0].on, b.revisits[0].on) || byDate(a.on_date, b.on_date));
}

/** Where a revisit date stands: its date is over, it is today, it is still to come, or there is none. */
export function revisitState(on: IsoDate | null, today: IsoDate): "overdue" | "today" | "upcoming" | "off" {
  return on === null ? "off" : on < today ? "overdue" : on === today ? "today" : "upcoming";
}

/** A date's Mistake log in one line: "**4** mistakes still wrong, **10** to revisit". Null when there are none. */
export function mistakeLine(groups: MistakeGroup[], date: IsoDate): string | null {
  let own = 0;
  let back = 0;
  for (const g of groups) {
    if (g.on_date === date) own += g.wrong;
    else back += g.wrong;
  }
  const word = (n: number) => (n === 1 ? "mistake" : "mistakes");
  if (own) return `**${own}** ${word(own)} still wrong${back ? `, **${back}** to revisit` : ""}`;
  return back ? `**${back}** ${word(back)} to revisit` : null;
}

/** How many days later mistakes can come back. */
export const REVISIT_DAYS = [1, 2, 3, 5, 7, 14, 30] as const;
/** When a day's mistakes come back unless you choose: this many days after the day, or after the date its questions
 *  were last answered for the first time when that is later. */
export const REVISIT_DEFAULT = 3;
export const REVISIT_OFF = "off";

/** "**8** come back on 10 Dec, **2** on 14 Dec, **1** off": a day whose mistakes come back on different dates. */
export function revisitSplit(revisits: MistakeDay["revisits"]): string {
  const part = (r: MistakeDay["revisits"][number], verb: string) =>
    r.on ? `**${r.wrong}**${verb} on ${formatShort(r.on)}` : `**${r.wrong}** off`;
  return revisits.map((r, i) => part(r, i ? "" : r.wrong === 1 ? " comes back" : " come back")).join(", ");
}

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
