// The rules of a practice sitting, as pure functions: where to start, what the question palette shows, what is
// written to `question_answers` when a question is left, and the summary. No clock and no database.

import type { Verdict } from "@/lib/grade";
import type { AnswerOutcome } from "@/types/tables";

/** The colour of one number in the question palette (components/question/QuestionPalette.tsx). */
export type PaletteState = "new" | "seen" | "right" | "wrong" | "suspended";

/** Where a sitting opens: the question with the most recent attempt timestamp (if resuming),
 *  else the first question you have never tried, else the first one. Never a suspended one, unless all are. */
export function startIndex(
  items: {
    latest: "correct" | "incorrect" | null;
    lastOutcome?: "correct" | "incorrect" | "skipped" | null;
    lastAt?: number | null;
    question?: { suspended_at: number | null };
  }[],
): number {
  const live = items.map((x) => (x.question?.suspended_at ?? null) === null);
  let maxAt = -1;
  let lastIdx = -1;
  for (let i = 0; i < items.length; i++) {
    if (!live[i]) continue;
    const at = items[i].lastAt;
    if (at !== undefined && at !== null && at >= maxAt && at > 0) {
      maxAt = at;
      lastIdx = i;
    }
  }
  if (lastIdx >= 0) return lastIdx;
  const i = items.findIndex((x, k) => live[k] && x.latest === null);
  return i < 0 ? Math.max(0, live.indexOf(true)) : i;
}

/** A checked answer as the outcome to store. Nothing answered counts as skipped. */
export const outcomeOf = (v: Verdict): AnswerOutcome => v ?? "skipped";

/** What the palette shows for a question this sitting: its result once answered, "seen" once opened or skipped.
 *  A suspended one is always just that. */
export function paletteState(outcome: AnswerOutcome | undefined, visited: boolean, suspended = false): PaletteState {
  if (suspended) return "suspended";
  if (outcome === "correct") return "right";
  if (outcome === "incorrect") return "wrong";
  return visited || outcome === "skipped" ? "seen" : "new";
}

/** Whether leaving a question stores it as `skipped`: its current attempt has no answer (`answered` = the questions
 *  answered right or wrong; a skipped one is not in it, so it can be answered later) and it still counts in the
 *  sitting (`inSitting`: not deleted, not suspended). */
export function isSkip(id: string, answered: ReadonlySet<string>, inSitting: ReadonlySet<string>): boolean {
  return !answered.has(id) && inSitting.has(id);
}

/** How long a right answer stays on screen before the sitting moves on by itself. */
export const AUTO_NEXT_MS = 1000;

/** Where a sitting moves by itself after an answer: the next question when it was right (and there is one), else
 *  nowhere (null): a wrong answer stays on screen so you can read the explanation. */
export function autoNext(outcome: AnswerOutcome, index: number, total: number): number | null {
  return outcome === "correct" && index + 1 < total ? index + 1 : null;
}

/** The outcomes of the questions still in the sitting: one deleted, suspended or moved away meanwhile no
 *  longer counts. */
export function liveOutcomes(
  outcomes: Record<string, AnswerOutcome>,
  ids: ReadonlySet<string>,
): Record<string, AnswerOutcome> {
  return Object.fromEntries(Object.entries(outcomes).filter(([id]) => ids.has(id)));
}

export interface SessionSummary {
  total: number; // questions in the sitting
  answered: number; // right + wrong, this sitting
  earlier: number; // answered in an earlier sitting: in none of the numbers here but this one
  right: number;
  wrong: number;
  unanswered: number;
  accuracy: number | null; // percent of answered that are right; null = nothing answered
}

/** The end-of-sitting numbers from the outcomes on screen (question id → outcome). `before` = the questions answered
 *  in an earlier sitting: their restored outcomes are not this sitting's work, but they aren't unanswered either. */
export function summarize(
  outcomes: Record<string, AnswerOutcome>,
  total: number,
  before: ReadonlySet<string> = new Set(),
): SessionSummary {
  const all = Object.entries(outcomes).flatMap(([id, o]) => (before.has(id) ? [] : [o]));
  const earlier = Object.keys(outcomes).length - all.length;
  const right = all.filter((o) => o === "correct").length;
  const wrong = all.filter((o) => o === "incorrect").length;
  const answered = right + wrong;
  return {
    total,
    answered,
    earlier,
    right,
    wrong,
    unanswered: Math.max(0, total - answered - earlier),
    accuracy: answered ? Math.round((right / answered) * 100) : null,
  };
}
