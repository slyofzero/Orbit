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

/** True when every live (non-suspended) question has been seen: answered, skipped, or visited in this sitting. */
export function allSeen(
  items: readonly {
    latest: string | null;
    lastOutcome?: string | null;
    question: { id: string; suspended_at: number | null };
  }[],
  outcomes: Readonly<Record<string, string>> = {},
  visited: readonly string[] = [],
): boolean {
  const seen = new Set(visited);
  return items.every((x) => {
    if (x.question.suspended_at !== null) return true;
    const id = x.question.id;
    return x.latest !== null || x.lastOutcome === "skipped" || outcomes[id] !== undefined || seen.has(id);
  });
}

/** Does the day open strict? Yes while any live question is still unseen (neither answered nor skipped), unless
 *  the day was willingly submitted (`submitted !== null && !failsAfter(warnings)`). Getting kicked out of full
 *  screen (`failsAfter(warnings)`) keeps it strict while unseen questions remain so Review can't reveal them. */
export function opensStrict(
  day: StrictDay,
  items: readonly {
    latest: string | null;
    lastOutcome?: string | null;
    question: { suspended_at: number | null };
  }[],
): boolean {
  const live = items.filter((x) => x.question.suspended_at === null);
  if (live.length === 0) return false;
  const anyUnseen = live.some((x) => x.latest === null && x.lastOutcome !== "skipped");
  if (!anyUnseen) return false;
  if (day.submitted !== null && !failsAfter(day.warnings)) return false;
  return true;
}

/** Questions opened in an earlier sitting and left unanswered (marked `skipped`, with no counted answer).
 *  On reopening a strict sitting, these are locked as skipped (Show answer only, nothing recorded). */
export function lockedSkippedIds(
  items: readonly {
    question: { id: string; suspended_at: number | null };
    latest: string | null;
    lastOutcome?: string | null;
  }[],
): Set<string> {
  const locked = new Set<string>();
  for (const item of items) {
    if (item.question.suspended_at === null && item.latest === null && item.lastOutcome === "skipped") {
      locked.add(item.question.id);
    }
  }
  return locked;
}

/** How a question of the sitting stands: this sitting's answer, else what was saved before. While the wrong ones are
 *  practised again (`again`) only the new answer counts, so each starts out open. */
export const standingOf = <T extends string>(
  outcomes: Readonly<Record<string, T>>,
  item: { question: { id: string }; latest: T | null; lastOutcome?: T | null },
  again: boolean,
): T | null => outcomes[item.question.id] ?? (again ? null : (item.lastOutcome ?? item.latest));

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

export interface SessionResultItem {
  id: string;
  number: number;
  stem: string;
  marks: number;
  negativeMarks: number;
  suspended: boolean;
}

export interface WrongItemSummary {
  id: string;
  number: number;
  stem: string;
  marksLost: number;
}

export interface SessionResultsSummary {
  right: number;
  wrong: number;
  skipped: number;
  earlier: number;
  total: number;
  answered: number;
  scorePct: number | null; // correct / (right + wrong + skipped)
  accuracy: number | null; // correct / (right + wrong)
  attemptedPct: number | null; // (right + wrong) / (right + wrong + skipped)
  timeMs: number;
  marks: number;
  wrongItems: WrongItemSummary[];
}

/** Computes right, wrong, skipped, total time, net marks and the wrong list for the results card. */
export function summarizeSessionResults(
  items: readonly SessionResultItem[],
  outcomes: Readonly<Record<string, string>>,
  timeOf: (id: string) => number,
  earlier: ReadonlySet<string> = new Set(),
): SessionResultsSummary {
  let right = 0;
  let wrong = 0;
  let skipped = 0;
  let earlierCount = 0;
  let total = 0;
  let timeMs = 0;
  let marks = 0;
  const wrongItems: WrongItemSummary[] = [];

  for (const item of items) {
    if (item.suspended) continue;
    total++;
    const outcome = outcomes[item.id];
    if (earlier.has(item.id)) {
      earlierCount++;
      continue;
    }
    if (outcome === "correct") {
      right++;
      marks += item.marks;
      timeMs += Math.max(0, timeOf(item.id));
    } else if (outcome === "incorrect") {
      wrong++;
      marks -= item.negativeMarks;
      timeMs += Math.max(0, timeOf(item.id));
      wrongItems.push({
        id: item.id,
        number: item.number,
        stem: item.stem,
        marksLost: item.negativeMarks,
      });
    } else {
      skipped++;
    }
  }

  const answered = right + wrong;
  const eligible = answered + skipped;
  return {
    right,
    wrong,
    skipped,
    earlier: earlierCount,
    total,
    answered,
    scorePct: eligible > 0 ? Math.round((right / eligible) * 100) : null,
    accuracy: answered > 0 ? Math.round((right / answered) * 100) : null,
    attemptedPct: eligible > 0 ? Math.round((answered / eligible) * 100) : null,
    timeMs,
    marks: Math.round(marks * 100) / 100,
    wrongItems,
  };
}
