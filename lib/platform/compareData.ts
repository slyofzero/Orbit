// Proves a move lost nothing (lib/platform/moveData.ts): reads the same facts from both databases and compares every
// row. Ids that changed on the way (tasks, answers, tags…) are compared by what they point at.

import type { Row, Sql } from "@/lib/db/sql";

const Q = `id, type, topic_id, pool, marks, negative_marks, difficulty, stem, explanation, content_hash, legacy_id,
  created_at, updated_at, retired_at`;
const same = (table: string, cols = "*") => {
  const sql = `SELECT ${cols} FROM ${table}`;
  return [table, sql, sql] as const;
};
const DAY = "JOIN plan_days d ON d.id = x.day_id";

/** What is compared, the SELECT on today's database, the SELECT on the platform database. */
export const COMPARISONS: readonly (readonly [string, string, string])[] = [
  same("settings"),
  same("subjects"),
  same("topics"),
  same("topic_ratings"),
  same("question_mcq"),
  same("question_msq"),
  same("question_nat"),
  same("question_str"),
  same("question_code"),
  same("question_images"),
  same("question_stats"),
  same("mock_attempts"),
  same("mock_attempt_items"),
  same("question_revisits"),
  [
    "images",
    "SELECT hash, mime, width, height, added_at, hex(bytes) AS b FROM images",
    "SELECT hash, mime, width, height, added_at, hex(bytes) AS b FROM files",
  ],
  ["tags", "SELECT name FROM tags", "SELECT name FROM tags"],
  [
    "packs",
    "SELECT id, name, file_name, file_hash, imported_at AS a, updated_at AS u FROM packs",
    "SELECT id, name, file_name, file_hash, created_at AS a, updated_at AS u FROM question_banks JOIN items USING (id)",
  ],
  ["questions", `SELECT ${Q}, pack_id AS bank FROM questions`, `SELECT ${Q}, bank_id AS bank FROM questions`],
  [
    "bookmarks",
    "SELECT id, bookmark_note AS n, bookmarked_at AS t FROM questions WHERE bookmarked_at IS NOT NULL",
    "SELECT question_id AS id, note AS n, bookmarked_at AS t FROM question_bookmarks",
  ],
  [
    "suspended questions",
    `SELECT id, suspend_reason AS r, suspend_of AS o, suspended_at AS t FROM questions WHERE suspended_at IS NOT NULL`,
    "SELECT question_id AS id, reason AS r, of_id AS o, suspended_at AS t FROM question_suspensions",
  ],
  [
    "suspended questions' days",
    `SELECT q.id, j.value ->> '$.plan' AS p, j.value ->> '$.date' AS d, j.value ->> '$.position' AS n,
            j.value ->> '$.group' AS g, a.recorded_at AS a, iif(a.id IS NULL, NULL, j.value ->> '$.done_at') AS t
     FROM questions q, json_each(q.suspended_links) j LEFT JOIN question_answers a ON a.id = j.value ->> '$.answer'`,
    `SELECT q.question_id AS id, j.value ->> '$.plan' AS p, j.value ->> '$.date' AS d, j.value ->> '$.position' AS n,
            j.value ->> '$.group' AS g, a.recorded_at AS a, j.value ->> '$.done_at' AS t
     FROM question_suspensions q, json_each(q.links) j LEFT JOIN question_answers a ON a.id = j.value ->> '$.answer'`,
  ],
  [
    "question_tags",
    "SELECT x.question_id AS q, t.name FROM question_tags x JOIN tags t ON t.id = x.tag_id",
    "SELECT x.question_id AS q, t.name FROM question_tags x JOIN tags t ON t.id = x.tag_id",
  ],
  [
    "mocks",
    `SELECT id, name, position, legacy_id, created_at, updated_at, retired_at, pack_id AS bank, instructions, minutes,
            full_screen FROM mocks`,
    `SELECT id, name, position, legacy_id, created_at, updated_at, retired_at, bank_id AS bank, instructions, minutes,
            full_screen FROM mocks JOIN items USING (id)`,
  ],
  same("mock_sections", "mock_id, name, position, minutes"),
  ...(() => {
    const sql = `SELECT s.mock_id AS m, s.position AS s, s.name, i.question_id AS q, i.position AS p
                 FROM mock_items i JOIN mock_sections s ON s.id = i.section_id`;
    return [["mock_items", sql, sql] as const];
  })(),
  same("question_answers", "question_id, recorded_at, outcome, time_ms, attempt_id"),
  same("plans", "id, name, description, starts_on, ends_on, is_active, created_at, updated_at, original_milestones"),
  [
    "plan_days",
    "SELECT plan_id, on_date, title, note, hours, kind FROM plan_days",
    "SELECT plan_id, on_date, title, note, hours, kind FROM plan_days JOIN plan_day_kinds USING (plan_id, on_date)",
  ],
  same("milestones", "plan_id, name, short, on_date, note"),
  [
    "plan_tasks and their ticks",
    `SELECT d.plan_id, d.on_date, x.position, x.body, k.done_at FROM plan_tasks x ${DAY}
     LEFT JOIN plan_task_ticks k ON k.task_id = x.id`,
    `SELECT plan_id, on_date, position, body, done_at FROM v_tasks WHERE id NOT IN (SELECT task_id FROM practice_sets)`,
  ],
  [
    "plan_day_questions and their ticks",
    `SELECT d.plan_id, d.on_date, x.question_id AS q, x.position, x.group_name AS g, k.done_at, a.recorded_at AS a
     FROM plan_day_questions x ${DAY}
     LEFT JOIN plan_question_ticks k ON k.day_id = x.day_id AND k.question_id = x.question_id
     LEFT JOIN question_answers a ON a.id = k.answer_id`,
    `SELECT t.plan_id, t.on_date, x.question_id AS q, x.position, iif(s.named, t.body, NULL) AS g, k.done_at,
            a.recorded_at AS a
     FROM practice_set_questions x JOIN practice_sets s USING (task_id) JOIN tasks t ON t.id = x.task_id
     LEFT JOIN practice_set_ticks k ON k.task_id = x.task_id AND k.question_id = x.question_id
     LEFT JOIN question_answers a ON a.id = k.answer_id`,
  ],
  [
    "plan_day_progress",
    `SELECT plan_id, on_date, tasks_total, tasks_done, questions_total AS s, questions_done AS sd, status, done_at
     FROM plan_day_progress`,
    `SELECT plan_id, on_date, tasks_total, tasks_done, steps_total AS s, steps_done AS sd, status, done_at
     FROM plan_day_progress`,
  ],
  [
    "plan_day_revisits",
    `SELECT d.plan_id, d.on_date, x.revisit_on, x.chosen_at FROM plan_day_revisits x ${DAY}`,
    "SELECT plan_id, on_date, revisit_on, chosen_at FROM plan_day_revisits",
  ],
  [
    "plan_day_pending",
    `SELECT d.plan_id, d.on_date, x.question_id, x.position FROM plan_day_pending x ${DAY}`,
    "SELECT plan_id, on_date, question_id, position FROM plan_day_pending",
  ],
];

/** The day routines too: a move inside the browser takes them from the same database. */
export const COMPARE_ALL = [...COMPARISONS, same("day_routines"), same("day_routine_ticks")];

export interface Comparison {
  what: string;
  before: number; // rows
  after: number;
  same: boolean; // every row and value is equal
}

/** Every comparison, one line each. Without the day routines unless asked (COMPARE_ALL): a backup's may come from
 *  routines.json instead. */
export function compareData(from: Sql, to: Sql, tell?: (part: number) => void, list = COMPARISONS): Comparison[] {
  const read = (sql: Sql, query: string) =>
    sql
      .all<Row>(`${query} LIMIT 2000000`)
      .map((r) => JSON.stringify(r))
      .sort();
  return list.map(([what, before, after], i) => {
    tell?.(i / list.length);
    const a = read(from, before);
    const b = read(to, after);
    return { what, before: a.length, after: b.length, same: a.length === b.length && a.every((r, i) => r === b[i]) };
  });
}
