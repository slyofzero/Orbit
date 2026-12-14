// The Mistake log (docs/PLANS.md §2b): each plan day's questions that are still wrong, and when they come back.
// Named queries (docs/STORAGE.md §2); how to write one: lib/db/queries/index.ts.

import { read, write } from "@/lib/db/queries/core";
import { SITTING_MAX, load } from "@/lib/db/queries/question";
import { formatLong, isIsoDate, type IsoDate } from "@/lib/dates";
import type { Sql } from "@/lib/db/sql";
import {
  REVISIT_DEFAULT,
  mistakeDays,
  mistakesToFile,
  type MistakeExportRow,
  type MistakeFile,
  type MistakeGroup,
  type MistakeRow,
} from "@/lib/mistakes";
import { REVISIT_DAYS_MAX, REVISIT_DAYS_MIN } from "@/lib/settings";
import type { TopicQuestions } from "@/lib/questions";

/** The setting `revisit_days` (lib/settings.ts), or REVISIT_DEFAULT when it is unset or out of range (as the page reads
 *  it: a backup could bring a bad value). */
const REVISIT_DAYS = `coalesce((SELECT CAST(value AS INTEGER) FROM settings WHERE key = 'revisit_days'
    AND CAST(value AS INTEGER) BETWEEN ${REVISIT_DAYS_MIN} AND ${REVISIT_DAYS_MAX}), ${REVISIT_DEFAULT})`;

/** When each question ticked in a plan comes back. Param: the plan.
 *  - `days`: when each day's mistakes come back: the chosen date (NULL = off), or without a choice the setting
 *    `revisit_days` (REVISIT_DAYS, default REVISIT_DEFAULT) after the day or its last tick (IST), whichever is later.
 *  - `decides`: a plan can repeat a question, but it has ONE revisit date: from the day it was last ticked on, or whose
 *    date was chosen later than that (same time: the later day). That is its row with `nth` = 1.
 *  `ticks`: the table the ticks are read from; `before`: a CTE that makes it (SITTING_DECIDES). */
const decides = (ticks = "plan_question_ticks", before = "") => `WITH ${before} days AS (
    SELECT pd.id, pd.on_date, coalesce(r.chosen_at, 0) AS chosen_at,
           CASE WHEN r.day_id IS NOT NULL THEN r.revisit_on
                ELSE date(max(pd.on_date, coalesce(
                       (SELECT date(max(t.done_at) / 1000, 'unixepoch', '+330 minutes')
                        FROM ${ticks} t WHERE t.day_id = pd.id), pd.on_date)), '+' || ${REVISIT_DAYS} || ' days')
           END AS revisit_on
    FROM plan_days pd LEFT JOIN plan_day_revisits r ON r.day_id = pd.id
    WHERE pd.plan_id = ?),
  decides AS (
    SELECT k.question_id, d.id AS day_id, d.on_date, d.revisit_on,
           row_number() OVER (PARTITION BY k.question_id
                              ORDER BY max(k.done_at, d.chosen_at) DESC, d.on_date DESC) AS nth
    FROM days d JOIN ${ticks} k ON k.day_id = d.id)`;
const DECIDES = decides();

/** The same for an open sitting. Suspending a question takes its links and ticks away, but a sitting keeps its numbers,
 *  so the ones suspended since it started are read from `suspended_links`. Params: when it started, then the plan. */
const SITTING_DECIDES = decides(
  "ticks",
  `ticks AS (
    SELECT k.day_id, k.question_id, k.done_at, l.position
    FROM plan_question_ticks k JOIN plan_day_questions l ON l.day_id = k.day_id AND l.question_id = k.question_id
    UNION ALL
    SELECT pd.id, q.id, j.value ->> '$.done_at', j.value ->> '$.position'
    FROM questions q, json_each(q.suspended_links) j
    JOIN plan_days pd ON pd.plan_id = j.value ->> '$.plan' AND pd.on_date = j.value ->> '$.date'
    WHERE q.suspended_at >= ? AND j.value ->> '$.answer' IS NOT NULL),`,
);

/** Question `c.question_id`'s latest counted answer is wrong (docs/STATS.md §4). Param: the latest answer time to look at. */
const STILL_WRONG = `(SELECT a.outcome FROM question_answers a
    WHERE a.question_id = c.question_id AND a.outcome <> 'skipped' AND a.recorded_at <= ?
    ORDER BY a.recorded_at DESC, a.id DESC LIMIT 1) = 'incorrect'`;

/** The mistakes a date counts, one row per question (`m`): questions answered on a day's own page (ticked) that are still
 *  wrong, for the date itself (`own`) and those that come back on it.
 *  Params: the plan, the date three times, the latest answer time to look at. */
const MISTAKES = `${DECIDES},
  m AS (
    SELECT coalesce(own.id, c.day_id) AS day_id, coalesce(own.on_date, c.on_date) AS on_date
    FROM decides c
    JOIN questions q ON q.id = c.question_id AND q.retired_at IS NULL
    LEFT JOIN days own ON own.on_date = ?
     AND EXISTS (SELECT 1 FROM plan_question_ticks k WHERE k.day_id = own.id AND k.question_id = c.question_id)
    WHERE c.nth = 1 AND (own.on_date = ? OR c.revisit_on = ?)
      AND ${STILL_WRONG})`;

/** One day's own mistakes (`m`), for a sitting. Params: when it started, the plan, the date, the latest answer time to
 *  look at. */
const OWN = `${SITTING_DECIDES},
  m AS (
    SELECT c.question_id, c.day_id, c.on_date
    FROM decides c JOIN questions q ON q.id = c.question_id AND q.retired_at IS NULL
    WHERE c.on_date = ? AND ${STILL_WRONG})`;

/** The mistakes due (`m`, the same columns), each question once: still wrong, and their revisit date is today or over.
 *  Params: those of `decides`, today, the latest answer time to look at. */
const due = (decided: string) => `${decided},
  m AS (
    SELECT c.question_id, c.day_id, c.on_date
    FROM decides c JOIN questions q ON q.id = c.question_id AND q.retired_at IS NULL
    WHERE c.nth = 1 AND c.revisit_on <= ? AND ${STILL_WRONG})`;

/** Most rows the tab reads (a question counts once per day it is on). */
const LOG_MAX = 5000;

const ACTIVE = "SELECT id, name FROM plans WHERE is_active = 1";

/** Every mistake of a plan, one row per question and day it is on, in day order. `columns`: what to read besides the
 *  day, the question's id and topic and its revisit date. Params: the plan, the latest answer time to look at. */
const logSql = (columns: string) => `${DECIDES}
  SELECT pd.id AS day_id, pd.on_date, pd.title, pd.kind, q.id, tp.name AS topic, c.revisit_on, ${columns}
  FROM decides c
  JOIN plan_question_ticks k ON k.question_id = c.question_id
  JOIN days d ON d.id = k.day_id
  JOIN plan_days pd ON pd.id = d.id
  JOIN plan_day_questions l ON l.day_id = k.day_id AND l.question_id = k.question_id
  JOIN questions q ON q.id = c.question_id AND q.retired_at IS NULL
  LEFT JOIN topics tp ON tp.id = q.topic_id
  LEFT JOIN subjects sb ON sb.id = tp.subject_id
  LEFT JOIN question_stats st ON st.question_id = q.id
  WHERE c.nth = 1 AND ${STILL_WRONG}
  ORDER BY pd.on_date, l.position, q.id LIMIT ${LOG_MAX}`;

/** The mistakes due on `date` (still wrong, revisit date on or before it), each question once, for the Routine view's AI
 *  prompt (lib/prompts/routinePrompt.ts). Empty without a plan. */
export function dueMistakes(sql: Sql, date: IsoDate, max = 200): { id: string; topic: string; stem: string }[] {
  const plan = sql.get<{ id: string }>(ACTIVE);
  if (!plan) return [];
  return sql.all<{ id: string; topic: string; stem: string }>(
    `${due(DECIDES)}
     SELECT q.id, coalesce(tp.name, '') AS topic, substr(q.stem, 1, 600) AS stem
     FROM m JOIN questions q ON q.id = m.question_id LEFT JOIN topics tp ON tp.id = q.topic_id
     WHERE q.suspended_at IS NULL ORDER BY m.on_date, q.id LIMIT ${max}`,
    [plan.id, date, Number.MAX_SAFE_INTEGER],
  );
}

/** The active plan's Mistake log as a readable file (lib/mistakes.ts `mistakesToFile`), or null without a plan. Part of
 *  "Export progress" (query `backup.export`). */
export function mistakeFile(sql: Sql, today: IsoDate): MistakeFile | null {
  const plan = sql.get<{ id: string; name: string }>(ACTIVE);
  if (!plan) return null;
  const rows = sql.all<MistakeExportRow>(
    logSql(`substr(q.stem, 1, 2000) AS stem, sb.name AS subject, q.type, q.difficulty, q.marks,
      coalesce(st.incorrect, 0) AS times_wrong, coalesce(st.correct, 0) AS times_right,
      (SELECT date(max(a.recorded_at) / 1000, 'unixepoch', '+330 minutes') FROM question_answers a
       WHERE a.question_id = q.id AND a.outcome <> 'skipped') AS last_answered`),
    [plan.id, Number.MAX_SAFE_INTEGER],
  );
  return mistakesToFile(plan.name, today, rows);
}

export const mistakeQueries = {
  /** What a date's one-line Mistake log counts, one group per day the mistakes are from, oldest first. Days with none are
   *  left out; a question is in one group only, the date's own if it is on it. */
  "mistakes.day": read(
    ["plans", "plan_days", "plan_day_revisits", "plan_question_ticks", "questions", "question_answers", "settings"],
    (sql, p: { date: IsoDate }): MistakeGroup[] => {
      const plan = sql.get<{ id: string }>(ACTIVE);
      if (!plan) return [];
      return sql.all<MistakeGroup>(
        `${MISTAKES} SELECT day_id, on_date, count(*) AS wrong FROM m GROUP BY day_id ORDER BY on_date LIMIT 1000`,
        [plan.id, p.date, p.date, p.date, Number.MAX_SAFE_INTEGER],
      );
    },
  ),

  /** The Planner's Mistake log tab: every day with mistakes, each with its questions (lib/mistakes.ts `mistakeDays`). A
   *  question on several days is listed on each, with the one date it comes back on; `total` counts it once. */
  "mistakes.log": read(
    [
      "plans",
      "plan_days",
      "plan_day_questions",
      "plan_day_revisits",
      "plan_question_ticks",
      "questions",
      "question_answers",
      "question_stats",
      "subjects",
      "topics",
      "settings",
    ],
    (sql) => {
      const plan = sql.get<{ id: string }>(ACTIVE);
      const rows = plan
        ? sql.all<MistakeRow>(logSql("substr(q.stem, 1, 300) AS stem"), [plan.id, Number.MAX_SAFE_INTEGER])
        : [];
      return { days: mistakeDays(rows), total: new Set(rows.map((r) => r.id)).size };
    },
  ),

  /** How many mistakes are due: their revisit date is today or over and they are still wrong (the tab's count). */
  "mistakes.due": read(
    ["plans", "plan_days", "plan_day_revisits", "plan_question_ticks", "questions", "question_answers", "settings"],
    (sql, p: { today: IsoDate }): number => {
      const plan = sql.get<{ id: string }>(ACTIVE);
      if (!plan) return 0;
      return sql.get<{ n: number }>(`${due(DECIDES)} SELECT count(*) AS n FROM m`, [
        plan.id,
        p.today,
        Number.MAX_SAFE_INTEGER,
      ])!.n;
    },
  ),

  /** A sitting of a day's own mistakes (/practice/day?date=&mistakes=1), or with `due` of every mistake due on that date
   *  (&mistakes=due), every question unanswered again. `since` is when the sitting started: the list is what was wrong
   *  then, so a question answered right, or suspended, stays until it ends. */
  "mistakes.sitting": read(
    [
      "plans",
      "plan_days",
      "plan_day_questions",
      "plan_day_revisits",
      "plan_question_ticks",
      "questions",
      "question_mcq",
      "question_msq",
      "question_nat",
      "question_str",
      "question_code",
      "question_answers",
      "settings",
    ],
    (sql, p: { date: IsoDate; since: number; due?: boolean }): TopicQuestions => {
      const plan = sql.get<{ id: string; name: string }>(ACTIVE);
      if (!plan) return { topic: null, items: [] };
      const name = p.due ? "Mistakes to revisit" : `Mistakes for ${formatLong(p.date)}`;
      const topic = { id: p.date, name, subject_name: plan.name };
      const ids = sql
        .all<{ id: string }>(
          `${p.due ? due(SITTING_DECIDES) : OWN} SELECT m.question_id AS id FROM m
           LEFT JOIN ticks l ON l.day_id = m.day_id AND l.question_id = m.question_id
           ORDER BY m.on_date, l.position, m.question_id LIMIT ${SITTING_MAX}`,
          [p.since, plan.id, p.date, p.since],
        )
        .map((r) => r.id);
      if (!ids.length) return { topic, items: [] };
      const rank = new Map(ids.map((id, i) => [id, i]));
      const items = load(sql, `q.id IN (${ids.map(() => "?").join(",")})`, ids, "")
        .map((x) => ({ ...x, latest: null, lastOutcome: null, lastAt: null }))
        .sort((a, b) => rank.get(a.question.id)! - rank.get(b.question.id)!);
      return { topic, items };
    },
  ),

  /** Sets when a day's mistakes come back (`on` null = off, which is saved too: no row means the default).
   *  It moves every mistake of the day, those also on other days too: the newest choice decides, so each is stored as
   *  later than the last one. Locked days too: it doesn't change the plan. */
  "mistakes.revisit": write(["plan_day_revisits"], (sql, p: { dayId: number; on: IsoDate | null }): boolean => {
    const day = sql.get<{ on_date: IsoDate }>("SELECT on_date FROM plan_days WHERE id = ?", [p.dayId]);
    if (!day) throw new Error("That day isn't in your plan any more.");
    if (p.on !== null && (!isIsoDate(p.on) || p.on <= day.on_date))
      throw new Error("Mistakes can only come back on a date after their day.");
    const last = sql.get<{ at: number }>("SELECT coalesce(max(chosen_at), 0) AS at FROM plan_day_revisits")!.at;
    sql.run("DELETE FROM plan_day_revisits WHERE day_id = ?", [p.dayId]);
    sql.run("INSERT INTO plan_day_revisits (day_id, revisit_on, chosen_at) VALUES (?, ?, ?)", [
      p.dayId,
      p.on,
      Math.max(Date.now(), last + 1),
    ]);
    return true;
  }),
};
