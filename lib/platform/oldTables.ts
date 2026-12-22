// Writes the platform database's rows in the shape of the first Orbit database: the `tables` of a progress.json
// (lib/backup.ts). The file keeps that shape so every Orbit, old backups and the tools that read them go on working.
// The way back in is lib/platform/moveData.ts. Ids that were counters there are numbered from the row order here, so
// they mean something only inside one file.
// 🔴 Only what the exam app and the core hold today has a place in that shape. Once another app saves items or tasks of its
// own, the file needs a new part for them.

import type { BackupTable } from "@/lib/backup";
import type { Row, Sql } from "@/lib/db/sql";
import type { SuspendedLink } from "@/lib/suspend";

const LIMIT = 2_000_000;

/** Tables whose rows are the same in both. */
const SAME: ReadonlySet<BackupTable> = new Set<BackupTable>([
  "subjects",
  "topics",
  "topic_ratings",
  "settings",
  "question_mcq",
  "question_msq",
  "question_nat",
  "question_str",
  "question_code",
  "question_images",
  "mock_attempts",
  "mock_attempt_items",
  "question_revisits",
  "day_routines",
  "day_routine_ticks",
]);

/** Numbers for the rows of a table whose ids are text here: counted in the order they were saved, so a file that is
 *  imported and exported again has the same ones. */
const numbered = (table: string) => `(SELECT id, row_number() OVER (ORDER BY rowid) AS n FROM ${table})`;
/** A day's number: the days in order, counted. */
const DAYS =
  "WITH d AS (SELECT id, plan_id, on_date, row_number() OVER (ORDER BY plan_id, on_date) AS n FROM plan_days)";
/** A written task's number: by day, then its place on it. A day's linked questions are tasks too, but not in the file. */
const TASKS = `${DAYS}, t AS (
      SELECT id, day_id, position, body, row_number() OVER (ORDER BY plan_id, on_date, position, rowid) AS n FROM tasks
      WHERE app_id = 'exam' AND day_id IS NOT NULL AND id NOT IN (SELECT task_id FROM practice_sets))`;
const EXAM_PLANS = "SELECT id FROM plans WHERE app_id = 'exam'";

const SELECTS: Partial<Record<BackupTable, string>> = {
  tags: `SELECT i.n AS id, t.name FROM tags t JOIN ${numbered("tags")} i ON i.id = t.id ORDER BY i.n`,
  packs: "SELECT id, name, file_name, file_hash, imported_at, updated_at FROM v_banks",
  images: "SELECT hash, mime, width, height, added_at, bytes FROM files WHERE mime LIKE 'image/%'",
  questions: `SELECT id, type, topic_id, bank_id AS pack_id, pool, marks, negative_marks, difficulty, stem, explanation,
      content_hash, legacy_id, created_at, updated_at, retired_at, suspended_at, suspend_reason, suspended_links,
      bookmarked_at, bookmark_note, suspend_of FROM v_questions ORDER BY seq`,
  question_tags: `SELECT x.question_id, i.n AS tag_id FROM question_tags x JOIN ${numbered("tags")} i ON i.id = x.tag_id
      ORDER BY x.question_id, i.n`,
  mocks: `SELECT id, bank_id AS pack_id, name, instructions, minutes, full_screen, position, legacy_id, created_at,
      updated_at, retired_at FROM v_mocks`,
  mock_sections: `SELECT i.n AS id, s.mock_id, s.name, s.position, s.minutes
      FROM mock_sections s JOIN ${numbered("mock_sections")} i ON i.id = s.id ORDER BY i.n`,
  mock_items: `SELECT s.n AS section_id, i.question_id, i.position
      FROM mock_items i JOIN ${numbered("mock_sections")} s ON s.id = i.section_id ORDER BY s.n, i.position, i.question_id`,
  question_answers: `SELECT i.n AS id, a.question_id, a.recorded_at, a.outcome, a.time_ms, a.attempt_id
      FROM question_answers a JOIN ${numbered("question_answers")} i ON i.id = a.id ORDER BY i.n`,
  plans: `SELECT id, name, description, starts_on, ends_on, is_active, created_at, updated_at, original_milestones
      FROM plans WHERE app_id = 'exam'`,
  plan_days: `${DAYS} SELECT d.n AS id, v.plan_id, v.on_date, v.title, v.note, v.kind, v.hours
      FROM d JOIN v_days v ON v.id = d.id WHERE d.plan_id IN (${EXAM_PLANS}) ORDER BY d.n`,
  milestones: `SELECT i.n AS id, m.plan_id, m.name, m.short, m.on_date, m.note
      FROM milestones m JOIN ${numbered("milestones")} i ON i.id = m.id WHERE m.plan_id IN (${EXAM_PLANS}) ORDER BY i.n`,
  plan_tasks: `${TASKS} SELECT t.n AS id, d.n AS day_id, t.position, t.body FROM t JOIN d ON d.id = t.day_id ORDER BY t.n`,
  plan_task_ticks: `${TASKS} SELECT t.n AS task_id, k.done_at FROM task_ticks k JOIN t ON t.id = k.task_id ORDER BY t.n`,
  plan_day_questions: `${DAYS} SELECT d.n AS day_id, l.question_id, l.position, l.group_name
      FROM v_day_questions l JOIN d ON d.id = l.day_id ORDER BY d.n, l.position, l.question_id`,
  plan_question_ticks: `${DAYS} SELECT d.n AS day_id, k.question_id, a.n AS answer_id, k.done_at
      FROM v_day_question_ticks k JOIN d ON d.id = k.day_id JOIN ${numbered("question_answers")} a ON a.id = k.answer_id
      ORDER BY d.n, k.question_id`,
  plan_day_revisits: `${DAYS} SELECT d.n AS day_id, r.revisit_on, r.chosen_at
      FROM plan_day_revisits r JOIN d ON d.id = r.day_id`,
  plan_day_pending: `${DAYS} SELECT d.n AS day_id, p.question_id, p.position
      FROM plan_day_pending p JOIN d ON d.id = p.day_id`,
};

/** The rows one table of a progress.json gets. */
export function oldRows(sql: Sql, table: BackupTable): Row[] {
  const query = SAME.has(table) ? `SELECT * FROM ${table}` : SELECTS[table];
  if (!query) throw new Error(`No rows are written for "${table}".`);
  const rows = sql.all<Row>(`${query} LIMIT ${LIMIT}`);
  if (table === "questions")
    for (const r of rows)
      if (typeof r.suspended_links === "string") r.suspended_links = oldLinks(sql, r.suspended_links);
  return rows;
}

/** A suspended question's days, with the answers' numbers in the file. */
function oldLinks(sql: Sql, text: string): string {
  return JSON.stringify(
    (JSON.parse(text) as SuspendedLink[]).map((l) => ({
      ...l,
      answer:
        l.answer === null
          ? null
          : sql.get<{ n: number }>(
              "SELECT count(*) AS n FROM question_answers WHERE rowid <= (SELECT rowid FROM question_answers WHERE id = ?)",
              [l.answer],
            )?.n || null,
    })),
  );
}
