// Suspended questions: shown in practice dimmed, with the answer open, and left out of new mock attempts, the plan, the
// Mistake log and every statistic until brought back, with the reason the user picked (docs/STATS.md §6). Queries: `manage.suspendQuestion`, `manage.restoreQuestion`.

import type { IsoDate } from "@/types/tables";

/** The reasons the dropdown offers, in order. The value is stored, so never rename one; add new ones freely. */
export const SUSPEND_REASONS = [
  { value: "out_of_syllabus", label: "Out of syllabus" },
  { value: "irrelevant", label: "Irrelevant" },
  { value: "duplicate", label: "Repeat of another question" },
  { value: "wrong", label: "Question or answer is wrong" },
  { value: "unclear", label: "Unclear or incomplete" },
  { value: "other", label: "Other" },
] as const;
export type SuspendReason = (typeof SUSPEND_REASONS)[number]["value"];

export const isSuspendReason = (v: unknown): v is SuspendReason => SUSPEND_REASONS.some((r) => r.value === v);

/** A stored reason in words (one this version doesn't know reads as "Other"). */
export const suspendLabel = (reason: string | null) =>
  SUSPEND_REASONS.find((r) => r.value === reason)?.label ?? "Other";

/** One plan day a suspended question was on (`questions.suspended_links`). By plan and date, not day id: SQLite can
 *  give a deleted day's id to a new day. */
export interface SuspendedLink {
  plan: string;
  date: IsoDate;
  position: number;
  answer: number | null; // the answer that ticked it; null = not ticked
  done_at: number | null;
  group?: string | null; // its group on that day (migration 11); absent in links saved before
}
