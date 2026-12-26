// Strict mode of a plan day's practice page (/practice/day?date=, docs/PLANS.md §2d), as pure rules: whether a day opens
// strict, and what is remembered about it. The day runs in full screen until it is submitted; Pause leaves full screen
// and hides the questions. What is remembered is one row of the settings table (`strict_days`), so it needs no table of
// its own and goes with every backup: plan day id → { warnings, submitted }.

import { failsAfter } from "@/lib/exam";

export interface StrictDay {
  /** times full screen was left without pausing, since the day was last (re)opened */
  warnings: number;
  /** when the day's practice was submitted (ms); null = not yet */
  submitted: number | null;
}
export const NOT_SUBMITTED: StrictDay = { warnings: 0, submitted: null };

/** The most days remembered; the ones written longest ago go first. */
export const STRICT_DAYS_MAX = 1000;

const whole = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

/** The saved text → the days, oldest written first. Null when it isn't what `writeStrictDays` writes. */
export function readStrictDays(text: string): Map<string, StrictDay> | null {
  if (!text) return new Map();
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(raw) || raw.length > STRICT_DAYS_MAX) return null;
  const out = new Map<string, StrictDay>();
  for (const row of raw) {
    if (!Array.isArray(row) || row.length !== 3) return null;
    const [id, warnings, submitted] = row as unknown[];
    if (typeof id !== "string" || !id || !whole(warnings) || (submitted !== null && !whole(submitted))) return null;
    out.set(id, { warnings, submitted });
  }
  return out;
}

/** The days with `id` changed to `next`, as text to save. A day back at the start isn't kept. */
export function writeStrictDays(days: ReadonlyMap<string, StrictDay>, id: string, next: StrictDay): string {
  const rows = [...days].filter(([k]) => k !== id);
  if (next.warnings > 0 || next.submitted !== null) rows.push([id, next]);
  if (!rows.length) return "";
  return JSON.stringify(rows.slice(-STRICT_DAYS_MAX).map(([k, d]) => [k, d.warnings, d.submitted]));
}

/** Full screen was left without pausing: one more warning, and past the allowed ones (the mock tests' rule,
 *  lib/exam.ts) the day is submitted as it stands. */
export function leftFullScreen(day: StrictDay, now: number): StrictDay {
  if (day.submitted !== null) return day;
  const warnings = day.warnings + 1;
  return { warnings, submitted: failsAfter(warnings) ? now : null };
}

/** Does the day open strict? Yes until it is submitted, as long as a question that counts has no answer yet. A day
 *  whose questions were all answered (every day finished before strict mode existed) just opens to look through. */
export function opensStrict(
  day: StrictDay,
  items: readonly { latest: string | null; question: { suspended_at: number | null } }[],
): boolean {
  return day.submitted === null && items.some((x) => x.question.suspended_at === null && x.latest === null);
}

/** The numbers of the Submit dialog. `skipped` = opened and left without an answer; `unopened` = places in
 *  the list never opened. Neither stops the day from being submitted. */
export function submitCounts(
  items: readonly { id: string; suspended: boolean }[],
  outcomes: Readonly<Record<string, string>>,
  visited: readonly string[],
) {
  const seen = new Set(visited);
  const n = { right: 0, wrong: 0, skipped: 0, unopened: [] as number[] };
  items.forEach((x, i) => {
    if (x.suspended) return;
    const o = outcomes[x.id];
    if (o === "correct") n.right++;
    else if (o === "incorrect") n.wrong++;
    else if (o === "skipped" || seen.has(x.id)) n.skipped++;
    else n.unopened.push(i);
  });
  return n;
}
