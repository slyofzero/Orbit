// Restore points: the rules and wording (the queries are in lib/db/queries/restorePoints.ts, docs/STORAGE.md §6).

import { formatDate, todayIST } from "@/lib/dates";
import { clockTime } from "@/lib/routineFile";

/** How many restore points of each kind are kept (the oldest goes first): this many from single edits, and this many
 *  from big changes, so small edits never push out the copy from before an import. "Latest" and the one the user is
 *  on are extra. */
export const RESTORE_KEEP = 10;
/** Steps of one job within this long of each other (question files loaded together, a mock moved up three places) share
 *  the first one's restore point. */
export const RESTORE_MERGE_MS = 60_000;

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** "Tue, 22 Dec 2026, 10:31" in IST. */
export function pointTime(ms: number): string {
  const minutes = (Math.floor(ms / 60_000) + 330) % 1440;
  return `${formatDate(todayIST(ms))}, ${clockTime(minutes)}`;
}

/** The file name of a version's zip: "orbit-version-2026-12-22-1122.zip". Not "orbit-backup-…": that is the name of a
 *  backup of the newest data, and an old version must not be taken for one. */
export const versionFileName = (ms: number): string =>
  `orbit-version-${todayIST(ms)}-${pointTime(ms).slice(-5).replace(":", "")}.zip`;

/** "9.3 GB", "1.7 MB", "40 KB". */
export function sizeText(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  return bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

/** "GATE 2027 · 5813 questions · 960 answers". */
export function pointContents(p: { plan: string | null; questions: number; answers: number }): string {
  return `${p.plan ?? "No plan"} · ${plural(p.questions, "question")} · ${plural(p.answers, "answer")}`;
}

/** What was done after a restore point and leaves the screen with a rollback, or "" when nothing. */
export function sinceText(p: { answersSince: number; ticksSince: number }): string {
  return [
    p.answersSince ? plural(p.answersSince, "answer") : "",
    p.ticksSince ? plural(p.ticksSince, "ticked task") : "",
  ]
    .filter(Boolean)
    .join(" and ");
}
