// The Mistake log (docs/PLANS.md §2b): its shape, the Planner tab's cards and the "Revisit" choices. Pure; the SQL is in
// lib/db/queries/mistakes.ts.

import { addDays, formatShort, weekday, WEEKDAYS_SHORT, type IsoDate } from "@/lib/dates";
import { previewText } from "@/lib/manage";
import type { Difficulty, PlanDayKind, QuestionType } from "@/types/tables";

/** What a date's mistakes tile counts (components/plan/DayCatchUp.tsx): the questions of one plan day still wrong. */
export interface MistakeGroup {
  day_id: string;
  on_date: IsoDate; // the day they were got wrong on: the date itself, or an earlier one whose mistakes come back
  wrong: number;
}

/** One mistake or skipped question of one plan day, as `mistakes.log` reads it. A question on several days has a row for each. */
export interface MistakeRow {
  day_id: string;
  on_date: IsoDate;
  title: string | null;
  kind: PlanDayKind;
  id: string; // the question
  stem: string; // its start
  topic: string | null;
  subject?: string | null;
  revisit_on: IsoDate | null; // null = off
  skipped?: number; // 1 = skipped (never answered right/wrong yet); 0/undefined = wrong
}

/** One card of the Planner's Mistake log tab: a day and its questions that are still wrong or skipped. */
export interface MistakeDay extends Pick<MistakeRow, "day_id" | "on_date" | "title" | "kind"> {
  questions: Pick<MistakeRow, "id" | "stem" | "topic" | "subject" | "revisit_on" | "skipped">[];
  revisits: { on: IsoDate | null; wrong: number }[]; // when they come back, soonest first; null = off (last). Several
  // when some are also on another day that decides their date
}

const byDate = (a: IsoDate | null, b: IsoDate | null) =>
  a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? -1 : 1;

/** The tab's cards: the soonest revisit first (so overdue days lead), then the older day; days that are Off last. */
export function mistakeDays(rows: MistakeRow[]): MistakeDay[] {
  const days = new Map<string, MistakeDay>();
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

/** The tab's three parts, each in the order of `mistakeDays`: `due` = days with mistakes to tackle today (their revisit
 *  date is today or over), `own` = today's own mistakes, `rest` = every other day. Today's day is always `own`: a mistake
 *  of it that is due is also on an earlier day, whose card is in `due`. */
export function mistakeSections(days: MistakeDay[], today: IsoDate): Record<"due" | "own" | "rest", MistakeDay[]> {
  const out = { due: [] as MistakeDay[], own: [] as MistakeDay[], rest: [] as MistakeDay[] };
  for (const d of days) {
    const soonest = d.revisits[0].on;
    out[d.on_date === today ? "own" : soonest !== null && soonest <= today ? "due" : "rest"].push(d);
  }
  return out;
}

// ---- the mending table (components/planner/MistakeList.tsx): each question once, piled by when it comes back ----

/** One mistake or skipped question on the mending table. */
export interface Patch {
  id: string;
  stem: string;
  topic: string | null;
  subject: string | null;
  revisit_on: IsoDate | null; // null = off
  skipped: boolean;
  from: IsoDate; // the latest day it is on
}
export type PileKey = "due" | "tomorrow" | "after" | "week" | "later" | "off";
export interface Pile {
  key: PileKey;
  name: string;
  patches: Patch[]; // the soonest first, then the older day
  late: number; // how many should have come back before today
}

/** Every question of the log once, whatever number of days it is on. */
export function mendPatches(days: MistakeDay[]): Patch[] {
  const patches = new Map<string, Patch>();
  for (const day of days)
    for (const q of day.questions) {
      const was = patches.get(q.id);
      if (was && was.from >= day.on_date) continue;
      const { id, stem, topic, revisit_on } = q;
      patches.set(id, {
        id,
        stem,
        topic,
        subject: q.subject ?? null,
        revisit_on,
        skipped: q.skipped === 1,
        from: day.on_date,
      });
    }
  return [...patches.values()].sort(
    (a, b) => byDate(a.revisit_on, b.revisit_on) || byDate(a.from, b.from) || (a.id < b.id ? -1 : 1),
  );
}

/** The patches by when they come back: at most six piles, however long the log is. Empty ones are left out. */
export function mendPiles(patches: Patch[], today: IsoDate): Pile[] {
  const tomorrow = addDays(today, 1);
  const after = addDays(today, 2);
  const week = addDays(today, 7);
  const pileOf = (on: IsoDate | null): PileKey => {
    if (on === null) return "off";
    if (on <= today) return "due";
    if (on === tomorrow) return "tomorrow";
    if (on === after) return "after";
    return on <= week ? "week" : "later";
  };
  const names: [PileKey, string][] = [
    ["due", "Due today"],
    ["tomorrow", "Tomorrow"],
    ["after", `${WEEKDAYS_SHORT[weekday(after)]}, ${formatShort(after)}`],
    ["week", "Within a week"],
    ["later", "Later"],
    ["off", "Not coming back"],
  ];
  return names
    .map(([key, name]) => {
      const list = patches.filter((patch) => pileOf(patch.revisit_on) === key);
      return {
        key,
        name,
        patches: list,
        late: list.filter((patch) => patch.revisit_on !== null && patch.revisit_on < today).length,
      };
    })
    .filter((pile) => pile.patches.length > 0);
}

/** A mistake with what an AI needs to plan around it, as `mistakeFile` (lib/db/queries/mistakes.ts) reads it. */
export interface MistakeExportRow extends MistakeRow {
  subject: string | null;
  type: QuestionType;
  difficulty: Difficulty;
  marks: number;
  times_wrong: number;
  times_right: number;
  last_answered: IsoDate;
}

const MISTAKES_ABOUT =
  "Questions I answered wrong or skipped on a study day's own practice page and have not got right since. Each question is listed once. " +
  "'days' are the study days it belongs to. 'revisit_on' is the date I plan to redo it (null = not scheduled). " +
  "'status' compares that date with 'as_of': overdue, today, upcoming or off. 'times_wrong' and 'times_right' count every answer, in practice and mock tests. " +
  "Mistakes made only in topic practice or in mock tests are not in this list. Orbit works this list out from the answers: it is for reading and is ignored when a file is imported.";

/** The Mistake log as a file an AI can plan from: `mistake_log` in progress.json and mistakes.json in the zip
 *  (lib/export/zip.ts). Never read back: the answers, ticks and Revisit dates in the backup bring the log back. */
export function mistakesToFile(plan: string, asOf: IsoDate, rows: MistakeExportRow[]) {
  const days = mistakeDays(rows);
  const on = new Map<string, IsoDate[]>();
  for (const r of rows) on.set(r.id, [...(on.get(r.id) ?? []), r.on_date]);
  const questions = [...new Map(rows.map((r) => [r.id, r])).values()]
    .sort((a, b) => byDate(a.revisit_on, b.revisit_on))
    .map((r) => ({
      id: r.id,
      subject: r.subject,
      topic: r.topic,
      type: r.type,
      difficulty: r.difficulty,
      marks: r.marks,
      text: previewText(r.stem, 250),
      days: on.get(r.id)!,
      revisit_on: r.revisit_on,
      status: revisitState(r.revisit_on, asOf),
      times_wrong: r.times_wrong,
      times_right: r.times_right,
      last_answered: r.last_answered,
    }));
  return {
    about: MISTAKES_ABOUT,
    plan,
    as_of: asOf,
    still_wrong: questions.length,
    due: questions.filter((q) => q.status === "overdue" || q.status === "today").length,
    days: days.map((d) => ({
      date: d.on_date,
      title: d.title,
      still_wrong: d.questions.length,
      revisits: d.revisits.map((r) => ({ revisit_on: r.on, questions: r.wrong })),
    })),
    questions,
  };
}
export type MistakeFile = ReturnType<typeof mistakesToFile>;

/** Where a revisit date stands: its date is over, it is today, it is still to come, or there is none. */
export function revisitState(on: IsoDate | null, today: IsoDate): "overdue" | "today" | "upcoming" | "off" {
  return on === null ? "off" : on < today ? "overdue" : on === today ? "today" : "upcoming";
}

/** A date's mistakes: its own still wrong (`own`) and those from earlier days that come back on it (`back`). */
export function mistakeCounts(groups: MistakeGroup[], date: IsoDate): { own: number; back: number } {
  let own = 0;
  let back = 0;
  for (const g of groups) {
    if (g.on_date === date) own += g.wrong;
    else back += g.wrong;
  }
  return { own, back };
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
