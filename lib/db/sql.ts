// The small database interface every query is written against. The worker implements it over
// SQLite WASM (lib/db/worker.ts); scripts/checks/helpers.ts implements it over bun:sqlite, so the same
// queries are tested without a browser.

export type SqlValue = string | number | null | Uint8Array;
/** Positional parameters, bound to the `?` marks in order. */
export type Bind = readonly SqlValue[];
export type Row = Record<string, SqlValue>;

export interface Sql {
  /** Every row of a SELECT. */
  all<T = Row>(query: string, params?: Bind): T[];
  /** The first row of a SELECT, or undefined. */
  get<T = Row>(query: string, params?: Bind): T | undefined;
  /** Runs one INSERT / UPDATE / DELETE and returns how many rows it changed. */
  run(query: string, params?: Bind): number;
  /** Runs a script of several statements (schema, migrations). No parameters, no results. */
  exec(script: string): void;
}

/** Every table in db/platform/ and lib/platform/courses.ts (not the search index). bun run check keeps this list exact. */
export const TABLES = [
  "apps",
  "item_kinds",
  "app_setups",
  "settings",
  "items",
  "tags",
  "item_tags",
  "item_links",
  "files",
  "item_files",
  "subjects",
  "topics",
  "topic_ratings",
  "question_banks",
  "questions",
  "question_suspensions",
  "question_bookmarks",
  "question_mcq",
  "question_msq",
  "question_nat",
  "question_str",
  "question_code",
  "question_tags",
  "question_images",
  "mocks",
  "mock_sections",
  "mock_items",
  "mock_attempts",
  "mock_attempt_items",
  "question_answers",
  "plans",
  "plan_days",
  "plan_day_kinds",
  "milestones",
  "tasks",
  "task_ticks",
  "practice_sets",
  "practice_set_questions",
  "practice_set_ticks",
  "plan_day_revisits",
  "question_revisits",
  "plan_day_pending",
  "day_routines",
  "day_routine_ticks",
  "question_stats",
  "plan_day_progress",
  "task_steps",
  "courses",
  "course_items",
  "course_questions",
  "course_submissions",
  "course_marks",
  "course_posts",
  "course_notes",
  "course_item_states",
  "course_members",
  "restore_points",
  "restore_point_images",
  "restore_images",
  "restore_current",
  "restore_edits",
] as const;
export type TableName = (typeof TABLES)[number];

/** Runs `fn` inside one transaction: all of it is saved, or none of it. */
export function transaction<T>(sql: Sql, fn: () => T): T {
  sql.exec("BEGIN IMMEDIATE");
  try {
    const out = fn();
    sql.exec("COMMIT");
    return out;
  } catch (e) {
    sql.exec("ROLLBACK");
    throw e;
  }
}
