// When the browser's first database may be deleted (lib/db/worker.ts does it). Right after a move that is certain: every
// row was compared (lib/platform/open.ts). For a browser that moved before Orbit deleted it, this looks again.

import type { Sql } from "@/lib/db/sql";

const newest = (sql: Sql, ...times: string[]) =>
  sql.get<{ t: number | null }>(`SELECT max(t) AS t FROM (${times.join(" UNION ALL ")})`)!.t ?? 0;
const SHARED = [
  "SELECT max(recorded_at) AS t FROM question_answers",
  "SELECT max(updated_at) FROM questions",
  "SELECT max(updated_at) FROM plans",
  "SELECT max(updated_at) FROM settings",
  "SELECT max(saved_at) FROM day_routines",
  "SELECT max(done_at) FROM day_routine_ticks",
  "SELECT max(created_at) FROM restore_points",
];

/** Nothing was done in the first database after its data moved to `now`. An older Orbit, left open in a tab, can still
 *  have written to it: then its newest answer isn't in `now`, or its newest change is later than any there. */
export function nothingNewIn(old: Sql, now: Sql): boolean {
  const last = old.get<{ q: string; t: number }>(
    "SELECT question_id AS q, recorded_at AS t FROM question_answers ORDER BY recorded_at DESC, id DESC LIMIT 1",
  );
  if (last && !now.get("SELECT 1 FROM question_answers WHERE question_id = ? AND recorded_at = ?", [last.q, last.t]))
    return false;
  const before = newest(
    old,
    ...SHARED,
    "SELECT max(done_at) FROM plan_task_ticks",
    "SELECT max(done_at) FROM plan_question_ticks",
  );
  const after = newest(
    now,
    ...SHARED,
    "SELECT max(done_at) FROM task_ticks",
    "SELECT max(done_at) FROM practice_set_ticks",
  );
  return before <= after;
}

/** The file on disk reads back whole. */
export const isSound = (sql: Sql) =>
  sql.get<{ quick_check: string }>("PRAGMA quick_check(1)")!.quick_check === "ok" &&
  !sql.get("PRAGMA foreign_key_check");
