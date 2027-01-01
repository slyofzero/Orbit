// Questions to show and answers to record. Named queries (docs/STORAGE.md §2); how to write one:
// lib/db/queries/index.ts. Grading and the stats rules are in lib/grade.ts and docs/STATS.md.

import { addAnswer, neverOpened } from "@/lib/db/queries/rows";
import { edited } from "@/lib/db/queries/restorePoints";
import { read, write } from "@/lib/db/queries/core";
import { saveSetting, settingsIn } from "@/lib/db/queries/settings";
import { decode } from "@/lib/db/codec";
import type { Sql } from "@/lib/db/sql";
import { CODE_ORDER, CODE_Q } from "@/lib/db/queries/practice";
import { pickQuestions, type PickMode } from "@/lib/practice";
import { formatLong, type IsoDate } from "@/lib/dates";
import { linkGroups } from "@/lib/planLinks";
import { readSavedRoutine, routineGroups } from "@/lib/routineFile";
import { NOT_SUBMITTED, leftFullScreen, readStrictDays, writeStrictDays, type StrictDay } from "@/lib/strictDay";
import type { CodeQuestionData, DayQuestions, LoadedQuestion, QuestionDetail, TopicQuestions } from "@/lib/questions";
import type { AnswerOutcome, Difficulty, QuestionRow, QuestionType } from "@/types/tables";

/** The table that holds each question type's own fields. */
export const DETAIL_TABLE = {
  mcq: "question_mcq",
  msq: "question_msq",
  nat: "question_nat",
  str: "question_str",
  code: "question_code",
} as const satisfies Record<QuestionType, string>;

const OUTCOMES: readonly AnswerOutcome[] = ["correct", "incorrect", "skipped"];
/** Every time question `q` was shown (practice and mocks, skips included), the time over all of them, and how
 *  many were right / wrong: the question timer's visits, average per visit and success rate (docs/STATS.md §4). */
const VISITS = `(SELECT count(*) FROM question_answers WHERE question_id = q.id AND NOT ${neverOpened()}) AS visits,
            (SELECT coalesce(sum(time_ms), 0) FROM question_answers WHERE question_id = q.id) AS time_ms,
            (SELECT count(*) FROM question_answers WHERE question_id = q.id AND outcome = 'correct') AS n_right,
            (SELECT count(*) FROM question_answers WHERE question_id = q.id AND outcome = 'incorrect') AS n_wrong`;
/** The most questions one sitting loads. */
export const SITTING_MAX = 500;

/** Loads the questions picked by `where` (with `params`), each with its type row and latest practice answer, in
 *  the order `order` (an ORDER BY clause). Mock answers don't set a question's status here, so "Reset progress"
 *  (`question.resetPractice`) puts every question back to unsolved without touching mock history. A question only ever
 *  skipped by submitting, without being opened, is still new here. Questions whose type row is missing are left out. */
export function load(sql: Sql, where: string, params: string[], order: string): LoadedQuestion[] {
  const rows = sql.all(
    `SELECT q.*,
            (SELECT outcome FROM question_answers WHERE question_id = q.id AND attempt_id IS NULL AND outcome <> 'skipped'
             ORDER BY recorded_at DESC, rowid DESC LIMIT 1) AS latest,
            (SELECT outcome FROM question_answers WHERE question_id = q.id AND attempt_id IS NULL AND NOT ${neverOpened()}
             ORDER BY recorded_at DESC, rowid DESC LIMIT 1) AS last_outcome,
            (SELECT recorded_at FROM question_answers WHERE question_id = q.id AND attempt_id IS NULL AND NOT ${neverOpened()}
             ORDER BY recorded_at DESC, rowid DESC LIMIT 1) AS last_at,
            ${VISITS}
     FROM v_questions q WHERE ${where} ${order} LIMIT ${SITTING_MAX}`,
    params,
  );
  const byId = new Map<string, QuestionDetail>();
  const types = new Set(rows.map((r) => (r as { type: QuestionType }).type));
  for (const type of types) for (const [id, d] of details(sql, type, where, params)) byId.set(id, d);
  const items: LoadedQuestion[] = [];
  for (const row of rows) {
    const { latest, last_outcome, last_at, visits, time_ms, n_right, n_wrong, ...q } = row as Record<
      string,
      unknown
    > & {
      latest: LoadedQuestion["latest"];
      last_outcome: LoadedQuestion["lastOutcome"];
      last_at: number | null;
      visits: number;
      time_ms: number;
      n_right: number;
      n_wrong: number;
    };
    const question = q as unknown as QuestionRow;
    const detail = byId.get(question.id);
    if (detail)
      items.push({
        question,
        detail,
        latest,
        lastOutcome: (last_outcome as LoadedQuestion["lastOutcome"]) ?? null,
        lastAt: last_at ?? null,
        visits,
        timeMs: time_ms,
        right: n_right,
        wrong: n_wrong,
      });
  }
  return items;
}

/** What strict mode remembers about a plan day (lib/strictDay.ts). */
const strictDay = (sql: Sql, dayId: string): StrictDay =>
  readStrictDays(settingsIn(sql).strict_days)?.get(dayId) ?? NOT_SUBMITTED;

/** Changes it for a date of the active plan. Null when the date isn't one of its days. */
function changeStrictDay(sql: Sql, date: IsoDate, next: (d: StrictDay) => StrictDay): StrictDay | null {
  const day = sql.get<{ id: string }>(
    "SELECT d.id FROM v_days d JOIN v_active_plan p ON p.id = d.plan_id WHERE d.on_date = ?",
    [date],
  );
  if (!day) return null;
  const days = readStrictDays(settingsIn(sql).strict_days) ?? new Map<string, StrictDay>();
  const to = next(days.get(day.id) ?? NOT_SUBMITTED);
  saveSetting(sql, "strict_days", writeStrictDays(days, day.id, to));
  return to;
}

/** A plan day's sitting (/practice/day?date=): the questions linked to that day, in the day's order. Every type,
 *  code too; retired ones are left out. Suspended ones keep their place (from `suspended_links`: they have no link any
 *  more). Answering one here ticks it on that day (`question.record` with `day`), past and future days too. A question counts as answered here only once it is ticked on this day, so one answered on the
 *  Practice tab, or for another day, is still to do (docs/PLANS.md §2) and the count matches the day's card. */
function daySitting(sql: Sql, date: IsoDate): DayQuestions {
  const plan = sql.get<{ id: string; name: string }>("SELECT id, name FROM v_active_plan");
  const day = plan
    ? sql.get<{ id: string }>("SELECT id FROM v_days WHERE plan_id = ? AND on_date = ?", [plan.id, date])
    : undefined;
  if (!plan || !day) return { topic: null, items: [], groups: [], strict: NOT_SUBMITTED };
  const strict = strictDay(sql, day.id);
  // submitting the day skipped everything without an answer, the questions never opened too
  const submitted = strict.submitted !== null;
  const rows = sql.all<{ id: string; grp: string | null }>(
    `SELECT question_id AS id, position, group_name AS grp FROM v_day_questions WHERE day_id = ?
       UNION ALL
       SELECT q.id, j.value ->> '$.position', j.value ->> '$.group' FROM v_questions q, json_each(q.suspended_links) j
       WHERE q.suspended_at IS NOT NULL AND j.value ->> '$.plan' = ? AND j.value ->> '$.date' = ?
       ORDER BY position, id LIMIT ${SITTING_MAX}`,
    [day.id, plan.id, date],
  );
  const ids = rows.map((r) => r.id);
  const topic = { id: date, name: `Questions for ${formatLong(date)}`, subject_name: plan.name };
  if (!ids.length) return { topic, items: [], groups: [], strict };
  const where = `q.id IN (${ids.map(() => "?").join(",")}) AND q.retired_at IS NULL`;
  const ticked = new Map(
    sql
      .all<{ id: string; outcome: "correct" | "incorrect" }>(
        `SELECT k.question_id AS id, a.outcome FROM v_day_question_ticks k JOIN question_answers a ON a.id = k.answer_id
         WHERE k.day_id = ? LIMIT ${SITTING_MAX}`,
        [day.id],
      )
      .map((r) => [r.id, r.outcome]),
  );
  const present = new Map(
    load(sql, where, ids, "").map((x): [string, LoadedQuestion] => {
      const tick = ticked.get(x.question.id);
      if (tick) {
        const latest = x.latest ?? tick;
        return [x.question.id, { ...x, latest, lastOutcome: latest }]; // a later skip doesn't undo the tick
      }
      const skipped = submitted || x.lastOutcome === "skipped";
      return [
        x.question.id,
        { ...x, latest: null, lastOutcome: skipped ? "skipped" : null, lastAt: skipped ? x.lastAt : null },
      ];
    }),
  );
  // With a routine on the date, the day's questions come in its groups, one per step (only the day's own questions:
  // mistakes due and extras the routine names are practised elsewhere); the rest follow as "Not in the routine".
  // Without one, the groups Link / Add questions gave them (lib/planLinks.ts linkGroups), if any.
  const saved = sql.get<{ routine: string }>("SELECT routine FROM day_routines WHERE on_date = ?", [date]);
  const { ids: order, groups } = saved
    ? routineGroups(readSavedRoutine(JSON.parse(saved.routine)), ids, (id) => present.has(id))
    : linkGroups(
        rows.map((r) => ({ id: r.id, group: r.grp })),
        (id) => present.has(id),
      );
  return { topic, items: order.map((id) => present.get(id)!), groups, strict };
}

/** The type rows of the questions picked by `where` (a condition on `questions q`), by question id. */
function details(sql: Sql, type: QuestionType, where: string, params: string[]): Map<string, QuestionDetail> {
  const table = DETAIL_TABLE[type];
  const out = new Map<string, QuestionDetail>();
  for (const row of sql.all<{ question_id: string }>(
    `SELECT d.* FROM ${table} d JOIN v_questions q ON q.id = d.question_id WHERE ${where} LIMIT ${SITTING_MAX}`,
    params,
  ))
    out.set(row.question_id, decode<QuestionDetail>(table, row));
  return out;
}

export const questionQueries = {
  /** The practice questions of a topic (every type but code; not mock-only, not retired; suspended ones too,
   *  which the sitting shows dimmed), oldest first (a file's
   *  questions share one time, so they keep the file's order: rowid is the order they were saved in), each
   *  with its type row and your latest counted answer. The order never depends on your answers, so it stays put
   *  while you work through them. `questionId` narrows it to that one question, and `topicId` may then be left
   *  out: it is the question's own (Manage pack opens a single question this way). */
  "question.topic": read(
    [
      "topics",
      "subjects",
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "question_mcq",
      "question_msq",
      "question_nat",
      "question_str",
      "question_code",
      "question_answers",
    ],
    (sql, p: { topicId?: string | null; questionId?: string | null }): TopicQuestions => {
      const topicId =
        p.topicId ??
        (p.questionId
          ? (sql.get<{ topic_id: string }>("SELECT topic_id FROM v_questions WHERE id = ?", [p.questionId])?.topic_id ??
            null)
          : null);
      if (!topicId) return { topic: null, items: [] };
      const topic =
        sql.get<{ id: string; name: string; subject_name: string }>(
          `SELECT t.id, t.name, s.name AS subject_name FROM topics t JOIN subjects s ON s.id = t.subject_id
           WHERE t.id = ? AND t.retired_at IS NULL`,
          [topicId],
        ) ?? null;
      if (!topic) return { topic: null, items: [] };

      const one = p.questionId ? " AND q.id = ?" : "";
      const where = `q.topic_id = ? AND q.type <> 'code' AND q.pool = 'practice' AND q.retired_at IS NULL${one}`;
      const args = p.questionId ? [topicId, p.questionId] : [topicId];
      const items = load(sql, where, args, "ORDER BY q.created_at, q.seq");
      return { topic, items };
    },
  ),

  /** The ids of a topic's questions the open book on the shelf asked for (lib/practice.ts pickQuestions). Suspended
   *  ones are left out, as they are in the book's counts. */
  "question.pick": read(
    ["topics", "questions", "question_suspensions", "question_bookmarks", "question_tags", "question_answers"],
    (sql, p: { topicId: string; mode: PickMode; count?: number; filter: string[] }): string[] =>
      pickQuestions(
        sql
          .all<{
            id: string;
            topic_id: string;
            subject_id: string;
            difficulty: Difficulty;
            tags: string;
            latest: string | null;
          }>(
            `SELECT q.id, q.topic_id, t.subject_id, q.difficulty,
                    coalesce((SELECT group_concat(tag_id) FROM question_tags WHERE question_id = q.id), '') AS tags,
                    (SELECT outcome FROM question_answers WHERE question_id = q.id AND attempt_id IS NULL
                     AND outcome <> 'skipped' ORDER BY recorded_at DESC, rowid DESC LIMIT 1) AS latest
             FROM v_questions q JOIN topics t ON t.id = q.topic_id
             WHERE q.topic_id = ? AND q.type <> 'code' AND q.pool = 'practice' AND q.retired_at IS NULL
               AND q.suspended_at IS NULL
             ORDER BY q.created_at, q.seq LIMIT ${SITTING_MAX}`,
            [p.topicId],
          )
          .map((q) => ({ ...q, tags: q.tags ? q.tags.split(",") : [] })),
        p,
      ).map((q) => q.id),
  ),

  /** A plan day's linked questions, for /practice/day?date= (daySitting). */
  "question.day": read(
    [
      "plans",
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "question_mcq",
      "question_msq",
      "question_nat",
      "question_str",
      "question_code",
      "question_answers",
      "plan_days",
      "plan_day_kinds",
      "tasks",
      "practice_sets",
      "practice_set_questions",
      "practice_set_ticks",
      "day_routines",
      "settings",
    ],
    (sql, p: { date: IsoDate; today: IsoDate }): DayQuestions => daySitting(sql, p.date),
  ),

  /** One code question for the Programming screen: the question, its starter code, your latest counted answer,
   *  and its neighbours in the Programming list (same order as `practice.programming`). */
  "question.code": read(
    [
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "question_code",
      "topics",
      "subjects",
      "question_answers",
    ],
    (sql, p: { id: string }): CodeQuestionData => {
      const order = sql.all<{ id: string }>(
        `SELECT q.id FROM v_questions q JOIN topics t ON t.id = q.topic_id JOIN subjects s ON s.id = t.subject_id
         WHERE ${CODE_Q} ${CODE_ORDER} LIMIT 2000`,
      );
      const index = order.findIndex((r) => r.id === p.id);
      const empty = { item: null, topic: null, index: -1, total: order.length, prev: null, next: null };
      if (index < 0) return empty;
      const row = sql.get(
        `SELECT q.*, (SELECT outcome FROM question_answers WHERE question_id = q.id AND outcome <> 'skipped'
                      ORDER BY recorded_at DESC, rowid DESC LIMIT 1) AS latest,
                ${VISITS}
         FROM v_questions q WHERE q.id = ?`,
        [p.id],
      );
      const d = sql.get("SELECT * FROM question_code WHERE question_id = ?", [p.id]);
      if (!row || !d) return empty;
      const { latest, visits, time_ms, n_right, n_wrong, ...q } = row as Record<string, unknown> & {
        latest: LoadedQuestion["latest"];
        visits: number;
        time_ms: number;
        n_right: number;
        n_wrong: number;
      };
      const question = q as unknown as QuestionRow;
      const topic =
        sql.get<{ id: string; name: string; subject_name: string }>(
          `SELECT t.id, t.name, s.name AS subject_name FROM topics t JOIN subjects s ON s.id = t.subject_id
           WHERE t.id = ?`,
          [question.topic_id],
        ) ?? null;
      return {
        item: {
          question,
          detail: decode<QuestionDetail>("question_code", d),
          latest,
          visits,
          timeMs: time_ms,
          right: n_right,
          wrong: n_wrong,
        },
        topic,
        index,
        total: order.length,
        prev: order[index - 1]?.id ?? null,
        next: order[index + 1]?.id ?? null,
      };
    },
  ),

  /** Stores answers from a sitting: one row per question (`recorded_at` is now). `question_stats` follows by
   *  itself (a trigger). Practice answers have no attempt. `day`: the plan day whose practice page they come from;
   *  a right or wrong answer ticks the question on that day of the active plan, and on no other (docs/PLANS.md §2).
   *  Without it (the Practice tab) no day is ticked. `catchUp`: a date whose pending list is being caught up
   *  (/practice/day?date=&pending=1, docs/PLANS.md §2c): a right or wrong answer to a question on that list ticks it on
   *  every earlier day of the plan that links it and hasn't ticked it. An answer to a suspended question is not stored. */
  "question.record": write(
    ["question_answers", "practice_set_ticks"],
    (
      sql,
      p: {
        answers: { questionId: string; outcome: AnswerOutcome; timeMs: number }[];
        day?: IsoDate | null;
        catchUp?: IsoDate | null;
      },
    ): number => {
      let n = 0;
      for (const a of p.answers.slice(0, SITTING_MAX)) {
        if (!OUTCOMES.includes(a.outcome)) throw new Error(`question.record: unknown outcome "${a.outcome}"`);
        if (sql.get("SELECT 1 FROM v_questions WHERE id = ? AND suspended_at IS NOT NULL", [a.questionId])) continue;
        const now = Date.now();
        const answer = addAnswer(sql, {
          question_id: a.questionId,
          recorded_at: now,
          outcome: a.outcome,
          time_ms: Math.max(0, Math.round(a.timeMs)),
        });
        if (p.day && a.outcome !== "skipped")
          sql.run(
            `INSERT INTO practice_set_ticks (task_id, question_id, answer_id, done_at)
             SELECT l.task_id, l.question_id, ?, ?
             FROM v_day_questions l JOIN v_days d ON d.id = l.day_id JOIN v_active_plan pl ON pl.id = d.plan_id
             WHERE d.on_date = ? AND l.question_id = ?
               AND NOT EXISTS (SELECT 1 FROM v_day_question_ticks k
                               WHERE k.day_id = l.day_id AND k.question_id = l.question_id)`,
            [answer, now, p.day, a.questionId],
          );
        if (p.catchUp && a.outcome !== "skipped")
          sql.run(
            `INSERT INTO practice_set_ticks (task_id, question_id, answer_id, done_at)
             SELECT l.task_id, l.question_id, ?, ?
             FROM v_day_questions l JOIN v_days d ON d.id = l.day_id JOIN v_active_plan pl ON pl.id = d.plan_id
             WHERE d.on_date < ? AND l.question_id = ?
               AND EXISTS (SELECT 1 FROM plan_day_pending pp JOIN v_days pd ON pd.id = pp.day_id
                           WHERE pd.plan_id = pl.id AND pd.on_date = ? AND pp.question_id = l.question_id)
               AND NOT EXISTS (SELECT 1 FROM v_day_question_ticks k
                               WHERE k.day_id = l.day_id AND k.question_id = l.question_id)`,
            [answer, now, p.catchUp, a.questionId, p.catchUp],
          );
        n++;
      }
      return n;
    },
  ),

  /** Strict mode (docs/PLANS.md §2d): full screen was left without pausing. Counts a warning; past the allowed ones the
   *  day's practice is submitted as it stands (`submitted` is set in the reply). */
  "question.dayLeft": write(["settings"], (sql, p: { date: IsoDate }) =>
    changeStrictDay(sql, p.date, (d) => leftFullScreen(d, Date.now())),
  ),
  /** Submits a day's practice: its page is then for looking through, not timed and not in full screen. */
  "question.daySubmit": write(["settings"], (sql, p: { date: IsoDate }) =>
    changeStrictDay(sql, p.date, (d) => ({ ...d, submitted: Date.now() })),
  ),
  /** Takes a submission back, to answer the skipped questions in strict mode again. */
  "question.dayReopen": write(["settings"], (sql, p: { date: IsoDate }) =>
    changeStrictDay(sql, p.date, () => NOT_SUBMITTED),
  ),

  /** "Reset practice progress": deletes practice answers (`attempt_id IS NULL`) for a list of question IDs.
   *  Through schema cascades, planned questions that were ticked by answering them are unticked, and `question_stats`
   *  recomputes automatically via triggers. Mock answers are left untouched. */
  "question.resetPractice": edited(
    "resetting practice progress",
    write(["question_answers"], (sql, p: { questionIds: string[] }): number => {
      if (!p.questionIds.length) return 0;
      const ids = p.questionIds.slice(0, SITTING_MAX);
      const placeholders = ids.map(() => "?").join(",");
      const count = sql.get<{ n: number }>(
        `SELECT count(*) AS n FROM question_answers WHERE attempt_id IS NULL AND question_id IN (${placeholders})`,
        ids,
      )!.n;
      sql.run(`DELETE FROM question_answers WHERE attempt_id IS NULL AND question_id IN (${placeholders})`, ids);
      return count;
    }),
  ),
};
