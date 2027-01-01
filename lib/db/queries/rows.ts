// The writes several query files share, so each rule of the tables (db/platform/) is kept in one place: a mock or a
// question bank is an item plus its own row, a day's linked questions are tasks with steps, ids are random text.
// Called inside a write query (one transaction). Reading goes through the v_… views.

import { insertSql } from "@/lib/db/codec";
import type { Sql, TableName } from "@/lib/db/sql";
import type { AnswerOutcome, IsoDate, PlanDayKind } from "@/types/tables";

/** The app these queries belong to (apps.id). */
export const EXAM = "exam";
/** The name of the set that holds a day's questions when the plan gave them no group. */
export const UNNAMED_SET = "Practice questions";

/** A new random id: 'tk_8f2a1c0d9b31'. */
export const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;

export function insertRow(sql: Sql, table: TableName, row: Record<string, unknown>) {
  const ins = insertSql(table, row);
  sql.run(ins.query, ins.params);
}

/** A tag's id by name (without case), made when missing. */
export function tagId(sql: Sql, name: string): string {
  const have = sql.get<{ id: string }>("SELECT id FROM tags WHERE name = ? LIMIT 1", [name])?.id;
  if (have) return have;
  const id = newId("tg");
  sql.run("INSERT INTO tags (id, name) VALUES (?, ?)", [id, name]);
  return id;
}

/** Stores a file once: one that is there already (the same hash) is left alone. */
export function addFile(
  sql: Sql,
  f: { hash: string; mime: string; width?: number | null; height?: number | null; bytes: Uint8Array },
  now: number,
) {
  sql.run(
    "INSERT OR IGNORE INTO files (hash, mime, size, width, height, added_at, bytes) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [f.hash, f.mime, f.bytes.byteLength, f.width ?? null, f.height ?? null, now, f.bytes],
  );
}

// ------------------------------------------------------------------ items: banks and mock tests

export function addBank(
  sql: Sql,
  b: { name: string; file_name: string | null; file_hash: string | null },
  now: number,
): string {
  const id = newId("pk");
  const position = sql.get<{ n: number }>("SELECT coalesce(max(position), 0) + 1 AS n FROM items WHERE kind = 'bank'")!;
  insertRow(sql, "items", {
    id,
    app_id: EXAM,
    kind: "bank",
    name: b.name || "Question bank",
    position: position.n,
    created_at: now,
    updated_at: now,
  });
  insertRow(sql, "question_banks", { id, file_name: b.file_name, file_hash: b.file_hash });
  return id;
}

/** Adds a mock test with no sections yet; without a position it goes last. */
export function addMock(
  sql: Sql,
  m: {
    name: string;
    minutes: number;
    instructions?: string | null;
    full_screen?: boolean;
    bank_id?: string | null;
    position?: number;
    retired_at?: number | null;
  },
  now: number,
): string {
  const id = newId("mk");
  insertRow(sql, "items", {
    id,
    app_id: EXAM,
    kind: "mock",
    name: m.name || "Mock test",
    position: m.position ?? sql.get<{ n: number }>("SELECT coalesce(max(position), 0) + 1 AS n FROM v_mocks")!.n,
    created_at: now,
    updated_at: now,
    retired_at: m.retired_at ?? null,
  });
  insertRow(sql, "mocks", {
    id,
    bank_id: m.bank_id ?? null,
    instructions: m.instructions ?? null,
    minutes: m.minutes,
    full_screen: m.full_screen ?? false,
  });
  return id;
}

export function setMock(
  sql: Sql,
  id: string,
  m: { name: string; minutes: number; instructions: string | null; full_screen: boolean },
  now: number,
) {
  sql.run("UPDATE items SET name = ?, updated_at = ? WHERE id = ?", [m.name, now, id]);
  sql.run("UPDATE mocks SET minutes = ?, instructions = ?, full_screen = ? WHERE id = ?", [
    m.minutes,
    m.instructions,
    m.full_screen ? 1 : 0,
    id,
  ]);
}

/** Marks an item as changed. */
export const touchItem = (sql: Sql, id: string, now: number) =>
  sql.run("UPDATE items SET updated_at = ? WHERE id = ?", [now, id]);

export function addSection(sql: Sql, mockId: string, name: string, position: number, minutes: number | null = null) {
  const id = newId("sc");
  insertRow(sql, "mock_sections", { id, mock_id: mockId, name, position, minutes });
  return id;
}

// ------------------------------------------------------------------ answers, suspension, bookmarks

export function addAnswer(
  sql: Sql,
  a: { question_id: string; recorded_at: number; outcome: AnswerOutcome; time_ms: number; attempt_id?: string | null },
): string {
  const id = newId("an");
  insertRow(sql, "question_answers", { ...a, attempt_id: a.attempt_id ?? null, id });
  return id;
}

/** Bookmarks a question, or changes its note (it keeps its time, so its place in the list). */
export const setBookmark = (sql: Sql, id: string, note: string | null, now: number) =>
  sql.run(
    `INSERT INTO question_bookmarks (question_id, note, bookmarked_at) VALUES (?, ?, ?)
     ON CONFLICT (question_id) DO UPDATE SET note = excluded.note`,
    [id, note, now],
  );
export const dropBookmark = (sql: Sql, id: string) =>
  sql.run("DELETE FROM question_bookmarks WHERE question_id = ?", [id]);

/** Changes why an already suspended question is suspended. */
export const setSuspendReason = (sql: Sql, id: string, reason: string, of: string | null) =>
  sql.run("UPDATE question_suspensions SET reason = ?, of_id = ? WHERE question_id = ?", [reason, of, id]);

// ------------------------------------------------------------------ plan days

export interface DayDetails {
  title: string | null;
  kind: PlanDayKind;
  hours?: number | null;
  note?: string | null;
}

/** A plan day's id (`plan_days.id`) taken apart: a date is always 10 characters. */
export const splitDayId = (dayId: string) => ({ plan_id: dayId.slice(0, -11), on_date: dayId.slice(-10) as IsoDate });

export function addDay(sql: Sql, planId: string, date: IsoDate, d: DayDetails): string {
  sql.run("INSERT INTO plan_days (plan_id, on_date, title, note, hours) VALUES (?, ?, ?, ?, ?)", [
    planId,
    date,
    d.title,
    d.note ?? null,
    d.hours ?? null,
  ]);
  sql.run("INSERT INTO plan_day_kinds (plan_id, on_date, kind) VALUES (?, ?, ?)", [planId, date, d.kind]);
  return `${planId}@${date}`;
}

export function setDay(sql: Sql, dayId: string, d: DayDetails) {
  const { plan_id, on_date } = splitDayId(dayId);
  sql.run("UPDATE plan_days SET title = ?, note = ?, hours = ? WHERE plan_id = ? AND on_date = ?", [
    d.title,
    d.note ?? null,
    d.hours ?? null,
    plan_id,
    on_date,
  ]);
  sql.run(
    `INSERT INTO plan_day_kinds (plan_id, on_date, kind) VALUES (?, ?, ?)
     ON CONFLICT (plan_id, on_date) DO UPDATE SET kind = excluded.kind`,
    [plan_id, on_date, d.kind],
  );
}

export function addTask(sql: Sql, dayId: string, position: number, body: string, now = Date.now()): string {
  const id = newId("tk");
  insertRow(sql, "tasks", {
    id,
    app_id: EXAM,
    ...splitDayId(dayId),
    position,
    body,
    created_at: now,
    updated_at: now,
  });
  return id;
}

// ------------------------------------------------------------------ a day's linked questions: one set per group

/** Links a question to a day, in the set of its group (made when missing). It must not be on the day yet. */
export function linkQuestion(sql: Sql, dayId: string, questionId: string, position: number, group: string | null) {
  let set = sql.get<{ id: string }>(
    `SELECT t.id FROM tasks t JOIN practice_sets s ON s.task_id = t.id
     WHERE t.day_id = ? AND s.named = ? AND (s.named = 0 OR t.body = ?) LIMIT 1`,
    [dayId, group === null ? 0 : 1, group ?? ""],
  )?.id;
  if (!set) {
    const last = sql.get<{ n: number }>("SELECT coalesce(max(position), 0) AS n FROM tasks WHERE day_id = ?", [dayId])!;
    set = addTask(sql, dayId, Math.floor(last.n) + 1, group ?? UNNAMED_SET);
    sql.run("INSERT INTO practice_sets (task_id, named) VALUES (?, ?)", [set, group === null ? 0 : 1]);
  }
  sql.run("INSERT INTO practice_set_questions (task_id, question_id, position) VALUES (?, ?, ?)", [
    set,
    questionId,
    position,
  ]);
}

export const isLinked = (sql: Sql, dayId: string, questionId: string) =>
  !!sql.get("SELECT 1 FROM v_day_questions WHERE day_id = ? AND question_id = ?", [dayId, questionId]);

/** Ticks a day's linked question with the answer that did it. Nothing happens when it isn't linked or is ticked. */
export const tickLink = (sql: Sql, dayId: string, questionId: string, answerId: string, at: number) =>
  sql.run(
    `INSERT INTO practice_set_ticks (task_id, question_id, answer_id, done_at)
     SELECT l.task_id, l.question_id, a.id, ? FROM v_day_questions l, question_answers a
     WHERE l.day_id = ? AND l.question_id = ? AND a.id = ?
       AND NOT EXISTS (SELECT 1 FROM practice_set_ticks k WHERE k.task_id = l.task_id AND k.question_id = l.question_id)`,
    [at, dayId, questionId, answerId],
  );

/** Moves a link to another place and group of its day. Its tick stays. */
export function moveLink(sql: Sql, dayId: string, questionId: string, position: number, group: string | null) {
  const was = sql.get<{ task_id: string; group_name: string | null }>(
    "SELECT task_id, group_name FROM v_day_questions WHERE day_id = ? AND question_id = ?",
    [dayId, questionId],
  );
  if (!was) return;
  if (was.group_name === group) {
    sql.run("UPDATE practice_set_questions SET position = ? WHERE task_id = ? AND question_id = ?", [
      position,
      was.task_id,
      questionId,
    ]);
    return;
  }
  const tick = sql.get<{ answer_id: string; done_at: number }>(
    "SELECT answer_id, done_at FROM practice_set_ticks WHERE task_id = ? AND question_id = ?",
    [was.task_id, questionId],
  );
  sql.run("DELETE FROM practice_set_questions WHERE task_id = ? AND question_id = ?", [was.task_id, questionId]);
  linkQuestion(sql, dayId, questionId, position, group);
  if (tick) tickLink(sql, dayId, questionId, tick.answer_id, tick.done_at);
}

/** Takes one question off a day, with its tick. Call `dropEmptySets` when done. */
export const unlinkQuestion = (sql: Sql, dayId: string, questionId: string) =>
  sql.run(
    `DELETE FROM practice_set_questions WHERE question_id = ?
       AND task_id IN (SELECT id FROM tasks WHERE day_id = ?)`,
    [questionId, dayId],
  );

/** Takes a question off every plan day (with `keepTicked`, only the days it isn't done on). */
export function unlinkEverywhere(sql: Sql, questionId: string, keepTicked = false) {
  const n = sql.run(
    `DELETE FROM practice_set_questions WHERE question_id = ? ${
      keepTicked
        ? `AND NOT EXISTS (SELECT 1 FROM practice_set_ticks k
             WHERE k.task_id = practice_set_questions.task_id AND k.question_id = practice_set_questions.question_id)`
        : ""
    }`,
    [questionId],
  );
  if (n) dropEmptySets(sql);
}

/** Takes every question off a day, with their ticks. Returns how many. */
export function unlinkDay(sql: Sql, dayId: string): number {
  const n = sql.get<{ n: number }>("SELECT count(*) AS n FROM v_day_questions WHERE day_id = ?", [dayId])!.n;
  sql.run("DELETE FROM tasks WHERE day_id = ? AND id IN (SELECT task_id FROM practice_sets)", [dayId]);
  return n;
}

/** Deletes the sets left with no question in them. */
export const dropEmptySets = (sql: Sql) =>
  sql.run(
    `DELETE FROM tasks WHERE id IN (SELECT s.task_id FROM practice_sets s
       WHERE NOT EXISTS (SELECT 1 FROM practice_set_questions q WHERE q.task_id = s.task_id))`,
  );

/** Keeps a day's sets after its written tasks, which are numbered 1…n: call it after changing those. */
export function setsLast(sql: Sql, dayId: string) {
  const last = sql.get<{ n: number }>("SELECT coalesce(max(position), 0) AS n FROM v_day_tasks WHERE day_id = ?", [
    dayId,
  ])!.n;
  sql
    .all<{ id: string }>(
      `SELECT id FROM tasks WHERE day_id = ? AND id IN (SELECT task_id FROM practice_sets)
       ORDER BY position, id LIMIT 1000`,
      [dayId],
    )
    .forEach((s, k) => sql.run("UPDATE tasks SET position = ? WHERE id = ?", [Math.floor(last) + k + 1, s.id]));
}

/** SQL: the answer row `a` is a question that was never opened: submitting its practice stored it as skipped, with no
 *  time (docs/STATS.md §2). It is a skip, but not a visit. */
export const neverOpened = (a = "question_answers") =>
  `(${a}.outcome = 'skipped' AND ${a}.time_ms = 0 AND ${a}.attempt_id IS NULL)`;
