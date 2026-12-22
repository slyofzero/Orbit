// Emptying the database and putting a whole copy back: shared by restoring a backup, Start fresh (backup.ts) and
// restore points (restorePoints.ts). Always called inside a write query (one transaction).

import { bulkLoad } from "@/lib/platform/bulk";
import type { Row, Sql, TableName } from "@/lib/db/sql";

/** What belongs to the Courses app in the tables every app shares. Its rows (and its own tables, which hang on them)
 *  are left alone by restore points and by importing progress.json: going back to yesterday's plan must not take back
 *  the answers to an assignment. Only Start fresh deletes them; a backup carries them in courses.json. */
const COURSE_ITEMS = "(SELECT id FROM items WHERE app_id = 'courses')";
const NOT_COURSES: Partial<Record<TableName, string>> = {
  items: "app_id <> 'courses'",
  item_files: `item_id NOT IN ${COURSE_ITEMS}`,
  item_tags: `item_id NOT IN ${COURSE_ITEMS}`,
  item_links: `from_id NOT IN ${COURSE_ITEMS} AND to_id NOT IN ${COURSE_ITEMS}`,
};
/** ` WHERE …` for the rows of a table that a copy or a wipe is about. */
export const copied = (t: TableName) => (NOT_COURSES[t] ? ` WHERE ${NOT_COURSES[t]}` : "");
/** A file only courses use (as a condition on `files`): not kept for restore points, not deleted by them. */
export const COURSE_FILE = `EXISTS (SELECT 1 FROM item_files cf WHERE cf.hash = files.hash AND cf.item_id IN ${COURSE_ITEMS})
  AND NOT EXISTS (SELECT 1 FROM question_images qi WHERE qi.hash = files.hash)`;

/** Every table that holds something of the user's outside Courses, parents before the tables that refer to them: the order rows are
 *  put back in. (`apps` and `item_kinds` come with the schema.) */
export const COPY_ORDER = [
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
] as const satisfies readonly TableName[];

/** Caches that triggers keep up to date: never copied, only emptied. */
export const CACHE_TABLES = [
  "question_stats",
  "plan_day_progress",
  "task_steps",
] as const satisfies readonly TableName[];

/** Every table a restore or "start fresh" writes (the copied ones and the caches). */
export const EVERY_TABLE: readonly TableName[] = [...COPY_ORDER, ...CACHE_TABLES];

/** The tables' rows, by table name. */
export type Copy = Partial<Record<TableName, Row[]>>;

/** A table's own columns (the generated ones left out). */
export const columnsOf = (sql: Sql, table: TableName): string[] =>
  sql.all<{ name: string }>(`SELECT name FROM pragma_table_info('${table}') LIMIT 200`).map((c) => c.name);

/** Rows of such a table are copied in the order they were saved, which also breaks ties (two answers at one time). */
export const hasRowid = (sql: Sql, table: TableName): boolean =>
  sql.get<{ wr: number }>(`SELECT wr FROM pragma_table_list('${table}') WHERE schema = 'main'`)?.wr === 0;

/** Empties every table but `keep`: children before the tables they refer to, then the caches. The triggers keep the
 *  search index in step. */
export function wipeAll(sql: Sql, keep: ReadonlySet<TableName> = new Set()) {
  for (const t of [...COPY_ORDER].reverse()) if (!keep.has(t)) sql.run(`DELETE FROM ${t}${copied(t)}`);
  for (const t of CACHE_TABLES) sql.run(`DELETE FROM ${t}`);
}

/** Deletes every course of the user's, with all that is in it. (Their files are left to `wipeAll`.) */
export function wipeCourses(sql: Sql) {
  sql.run("DELETE FROM items WHERE app_id = 'courses'");
}

/** Deletes every stored file but these and the ones courses use. */
export function keepFiles(sql: Sql, hashes: ReadonlySet<string>) {
  for (const { hash } of sql.all<{ hash: string }>(
    `SELECT hash FROM files WHERE NOT EXISTS (SELECT 1 FROM item_files f WHERE f.hash = files.hash) LIMIT 1000000`,
  ))
    if (!hashes.has(hash)) sql.run("DELETE FROM files WHERE hash = ?", [hash]);
}

/** Tables or columns in the copy that this database doesn't have, as errors (none = safe to `replaceAll`). */
export function unknownColumns(sql: Sql, copy: Copy): string[] {
  const errors: string[] = [];
  const known = new Set<string>(COPY_ORDER);
  for (const [t, rows] of Object.entries(copy) as [TableName, Row[]][]) {
    if (!known.has(t)) {
      errors.push(`There is a table this Orbit doesn't know: "${t}".`);
      continue;
    }
    const have = new Set(columnsOf(sql, t));
    const unknown = new Set(rows.flatMap((row) => Object.keys(row)).filter((k) => !have.has(k)));
    if (unknown.size) errors.push(`Table "${t}" has columns this Orbit doesn't know: ${[...unknown].join(", ")}.`);
  }
  return errors;
}

/** 🔴 Replaces everything in the database with a restore point's rows. The caller has checked them (unknownColumns).
 *  `files`: the files to end up with. Those still stored are not written again: a file's name is the hash of its bytes;
 *  the missing ones come back from `restore_images`. */
export function replaceAll(sql: Sql, copy: Copy, files: readonly string[]) {
  bulkLoad(sql, () => putBack(sql, copy, files));
}

function putBack(sql: Sql, copy: Copy, files: readonly string[]) {
  wipeAll(sql, new Set(["files"]));
  keepFiles(sql, new Set(files));
  for (const hash of files)
    sql.run(
      `INSERT INTO files (hash, mime, size, width, height, added_at, bytes)
       SELECT hash, mime, length(bytes), width, height, added_at, bytes FROM restore_images r
       WHERE r.hash = ? AND NOT EXISTS (SELECT 1 FROM files i WHERE i.hash = r.hash)`,
      [hash],
    );
  for (const t of COPY_ORDER)
    for (const row of copy[t] ?? []) {
      const cols = Object.keys(row);
      sql.run(
        `INSERT INTO ${t} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
        cols.map((c) => row[c]),
      );
    }
}
