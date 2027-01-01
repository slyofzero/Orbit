// The Mistake log (docs/PLANS.md §2b): each plan day's questions that are still wrong, and when they come back.
// Named queries (docs/STORAGE.md §2); how to write one: lib/db/queries/index.ts.

import { neverOpened, splitDayId } from "@/lib/db/queries/rows";
import { dayLabel, edited } from "@/lib/db/queries/restorePoints";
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

/** When each question ticked (or skipped) in a plan comes back. Params: cutoff (latest answer time to look at), then
 *  any CTE params in `before`, then the plan.
 *  - `days`: when each day's mistakes come back: the chosen date (NULL = off), or without a choice the setting
 *    `revisit_days` (REVISIT_DAYS, default REVISIT_DEFAULT) after the day or its last tick (IST), whichever is later.
 *  - `entries`: ticked questions (`is_skip = 0`) plus linked-but-unticked questions that were skipped in practice
 *    (`is_skip = 1`) and not yet answered right.
 *  - `decides`: a plan can repeat a question, but it has ONE revisit date: from the day it was last ticked on (or
 *    skipped on if never ticked), or whose date was chosen later than that (same time: the later day). That is its row
 *    with `nth` = 1. A date chosen for the question itself (`question_revisits`, a day's "mistakes" in Edit plan's JSON)
 *    wins when it is newer than both.
 *  `ticks`: the table the ticks are read from; `before`: a CTE that makes it (SITTING_DECIDES). */
const decides = (ticks = "v_day_question_ticks", before = "", withPosition = false) => {
  const tickCols = withPosition
    ? "k.day_id, k.question_id, k.done_at, k.position, 0 AS is_skip"
    : "k.day_id, k.question_id, k.done_at, l.position, 0 AS is_skip";
  const tickJoin = withPosition
    ? `FROM ${ticks} k`
    : `FROM ${ticks} k LEFT JOIN v_day_questions l ON l.day_id = k.day_id AND l.question_id = k.question_id`;
  return `WITH args(cutoff) AS (SELECT ?), ${before} days AS (
    SELECT pd.id, pd.plan_id, pd.on_date, coalesce(r.chosen_at, 0) AS chosen_at,
           CASE WHEN r.day_id IS NOT NULL THEN r.revisit_on
                ELSE date(max(pd.on_date, coalesce(
                       (SELECT date(max(t.done_at) / 1000, 'unixepoch', '+330 minutes')
                        FROM ${ticks} t WHERE t.day_id = pd.id), pd.on_date)), '+' || ${REVISIT_DAYS} || ' days')
           END AS revisit_on
    FROM v_days pd LEFT JOIN plan_day_revisits r ON r.day_id = pd.id
    WHERE pd.plan_id = ?),
  entries AS (
    SELECT ${tickCols}
    ${tickJoin}
    JOIN days d ON d.id = k.day_id
    UNION ALL
    SELECT l.day_id, l.question_id,
           (SELECT max(a.recorded_at) FROM question_answers a, args
            WHERE a.question_id = l.question_id AND a.attempt_id IS NULL AND a.outcome = 'skipped' AND a.recorded_at <= args.cutoff) AS done_at,
           l.position,
           1 AS is_skip
    FROM v_day_questions l
    JOIN days d ON d.id = l.day_id, args
    WHERE NOT EXISTS (SELECT 1 FROM ${ticks} k WHERE k.day_id = l.day_id AND k.question_id = l.question_id)
      AND EXISTS (SELECT 1 FROM question_answers a
                  WHERE a.question_id = l.question_id AND a.attempt_id IS NULL AND a.outcome = 'skipped' AND a.recorded_at <= args.cutoff
                    AND NOT (${neverOpened("a")} AND d.on_date > date(a.recorded_at / 1000, 'unixepoch', '+330 minutes')))
      AND coalesce((SELECT a.outcome FROM question_answers a
                    WHERE a.question_id = l.question_id AND a.outcome <> 'skipped' AND a.recorded_at <= args.cutoff
                    ORDER BY a.recorded_at DESC, a.rowid DESC LIMIT 1), 'incorrect') = 'incorrect'),
  ranked AS (
    SELECT k.question_id, d.id AS day_id, d.plan_id, d.on_date, d.revisit_on, k.is_skip, max(k.done_at, d.chosen_at) AS at,
           row_number() OVER (PARTITION BY k.question_id
                              ORDER BY k.is_skip ASC, max(k.done_at, d.chosen_at) DESC, d.on_date DESC) AS nth
    FROM days d JOIN entries k ON k.day_id = d.id),
  decides AS (
    SELECT c.question_id, c.day_id, c.on_date, c.nth, c.is_skip,
           CASE WHEN o.chosen_at > c.at THEN o.revisit_on ELSE c.revisit_on END AS revisit_on
    FROM ranked c LEFT JOIN question_revisits o ON o.plan_id = c.plan_id AND o.question_id = c.question_id)`;
};
const DECIDES = decides();

/** The same for an open sitting. Suspending a question takes its links and ticks away, but a sitting keeps its numbers,
 *  so the ones suspended since it started are read from `suspended_links`. Params: cutoff, when it started, then the plan. */
const SITTING_DECIDES = decides(
  "ticks",
  `ticks AS (
    SELECT k.day_id, k.question_id, k.done_at, l.position
    FROM v_day_question_ticks k JOIN v_day_questions l ON l.day_id = k.day_id AND l.question_id = k.question_id
    UNION ALL
    SELECT pd.id, q.id, j.value ->> '$.done_at', j.value ->> '$.position'
    FROM v_questions q, json_each(q.suspended_links) j
    JOIN v_days pd ON pd.plan_id = j.value ->> '$.plan' AND pd.on_date = j.value ->> '$.date'
    WHERE q.suspended_at >= ? AND j.value ->> '$.answer' IS NOT NULL),`,
  true,
);

/** Question `c.question_id` is still wrong or skipped-without-a-right-answer (docs/STATS.md §4). Uses `args.cutoff`. */
const STILL_WRONG = `(c.is_skip = 1 OR (SELECT a.outcome FROM question_answers a, args
    WHERE a.question_id = c.question_id AND a.outcome <> 'skipped' AND a.recorded_at <= args.cutoff
    ORDER BY a.recorded_at DESC, a.rowid DESC LIMIT 1) = 'incorrect')`;

/** The mistakes & skipped a date counts, one row per question (`m`): questions answered wrong or skipped on a day's own
 *  page that haven't been answered right since, for the date itself (`own`) and those that come back on it.
 *  Params: cutoff, the plan, the date three times. */
const MISTAKES = `${DECIDES},
  m AS (
    SELECT coalesce(own.id, c.day_id) AS day_id, coalesce(own.on_date, c.on_date) AS on_date
    FROM decides c
    JOIN v_questions q ON q.id = c.question_id AND q.retired_at IS NULL
    LEFT JOIN days own ON own.on_date = ?
     AND EXISTS (SELECT 1 FROM entries k WHERE k.day_id = own.id AND k.question_id = c.question_id)
    WHERE c.nth = 1 AND (own.on_date = ? OR c.revisit_on = ?)
      AND ${STILL_WRONG})`;

/** One day's own mistakes & skipped (`m`), for a sitting. Params: cutoff, when it started, the plan, the date. */
const OWN = `${SITTING_DECIDES},
  m AS (
    SELECT c.question_id, c.day_id, c.on_date
    FROM decides c JOIN v_questions q ON q.id = c.question_id AND q.retired_at IS NULL
    WHERE c.on_date = ? AND ${STILL_WRONG})`;

/** The mistakes & skipped due (`m`, the same columns), each question once: still wrong or skipped, and their revisit
 *  date is today or over. Params: those of `decides`, today. */
const due = (decided: string) => `${decided},
  m AS (
    SELECT c.question_id, c.day_id, c.on_date
    FROM decides c JOIN v_questions q ON q.id = c.question_id AND q.retired_at IS NULL
    WHERE c.nth = 1 AND c.revisit_on <= ? AND ${STILL_WRONG})`;

/** The mistakes & skipped that come back on the date (`m`, the same columns), each question once: still wrong or
 *  skipped, revisit date exactly the date, and not on the date's own day. Params: cutoff, when it started, the plan,
 *  the date, the date. */
const BACK = `${SITTING_DECIDES},
  m AS (
    SELECT c.question_id, c.day_id, c.on_date
    FROM decides c JOIN v_questions q ON q.id = c.question_id AND q.retired_at IS NULL
    WHERE c.nth = 1 AND c.revisit_on = ?
      AND NOT EXISTS (SELECT 1 FROM entries k JOIN days own ON own.id = k.day_id
                      WHERE own.on_date = ? AND k.question_id = c.question_id)
      AND ${STILL_WRONG})`;

/** Only the picked questions that are still wrong or skipped (`m`, the same columns). Params: cutoff, when it started,
 *  the plan, the ids as JSON. */
const PICKED = `${SITTING_DECIDES},
  m AS (
    SELECT c.question_id, c.day_id, c.on_date
    FROM decides c JOIN v_questions q ON q.id = c.question_id AND q.retired_at IS NULL
    WHERE c.nth = 1 AND c.question_id IN (SELECT value FROM json_each(?)) AND ${STILL_WRONG})`;

/** Most rows the tab reads (a question counts once per day it is on). */
const LOG_MAX = 5000;

const ACTIVE = "SELECT id, name FROM v_active_plan";

/** The newest Revisit choice, of a day or of one question: a new one is stored as later than it, so it decides. */
export const lastChoice = (sql: Sql): number =>
  sql.get<{ at: number }>(
    `SELECT max((SELECT coalesce(max(chosen_at), 0) FROM plan_day_revisits),
                (SELECT coalesce(max(chosen_at), 0) FROM question_revisits)) AS at`,
  )!.at;

/** Every mistake & skipped of a plan, one row per question and day it is on, in day order. `columns`: what to read
 *  besides the day, the question's id and topic and its revisit date. Params: cutoff, the plan. */
const logSql = (columns: string) => `${DECIDES}
  SELECT pd.id AS day_id, pd.on_date, pd.title, pd.kind, q.id, tp.name AS topic, c.revisit_on,
         CASE WHEN (SELECT a.outcome FROM question_answers a, args
                    WHERE a.question_id = c.question_id AND a.outcome <> 'skipped' AND a.recorded_at <= args.cutoff
                    ORDER BY a.recorded_at DESC, a.rowid DESC LIMIT 1) = 'incorrect'
              THEN 0 ELSE 1 END AS skipped,
         ${columns}
  FROM decides c
  JOIN entries k ON k.question_id = c.question_id
  JOIN days d ON d.id = k.day_id
  JOIN v_days pd ON pd.id = d.id
  JOIN v_day_questions l ON l.day_id = k.day_id AND l.question_id = k.question_id
  JOIN v_questions q ON q.id = c.question_id AND q.retired_at IS NULL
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
     FROM m JOIN v_questions q ON q.id = m.question_id LEFT JOIN topics tp ON tp.id = q.topic_id
     WHERE q.suspended_at IS NULL ORDER BY m.on_date, q.id LIMIT ${max}`,
    [Number.MAX_SAFE_INTEGER, plan.id, date],
  );
}

/** How many mistakes are due by `today`, each question once. 0 without a plan. */
export function mistakesDue(sql: Sql, today: IsoDate): number {
  const plan = sql.get<{ id: string }>(ACTIVE);
  if (!plan) return 0;
  return sql.get<{ n: number }>(`${due(DECIDES)} SELECT count(*) AS n FROM m`, [
    Number.MAX_SAFE_INTEGER,
    plan.id,
    today,
  ])!.n;
}

/** Every mistake & skipped of plan `planId`, each question once: its topic, the day that decides it (`day`) and
 *  when it comes back (null = off). What a day's "mistakes" list can hold (Edit plan's prompt and checks). */
export function mistakePool(
  sql: Sql,
  planId: string,
  max = 2000,
): { id: string; topic: string; day: IsoDate; revisit_on: IsoDate | null }[] {
  return sql.all<{ id: string; topic: string; day: IsoDate; revisit_on: IsoDate | null }>(
    `${DECIDES}
     SELECT c.question_id AS id, coalesce(tp.name, '') AS topic, c.on_date AS day, c.revisit_on
     FROM decides c JOIN v_questions q ON q.id = c.question_id AND q.retired_at IS NULL AND q.suspended_at IS NULL
     LEFT JOIN topics tp ON tp.id = q.topic_id
     WHERE c.nth = 1 AND ${STILL_WRONG}
     ORDER BY c.on_date, q.id LIMIT ${max}`,
    [Number.MAX_SAFE_INTEGER, planId],
  );
}

/** Gives questions their own Revisit date (null = off), newer than every choice so far so it decides. */
export function setQuestionRevisits(sql: Sql, planId: string, dates: Map<string, IsoDate | null>): void {
  let at = Math.max(Date.now(), lastChoice(sql) + 1);
  for (const [id, on] of dates)
    sql.run(
      `INSERT INTO question_revisits (plan_id, question_id, revisit_on, chosen_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (plan_id, question_id) DO UPDATE SET revisit_on = excluded.revisit_on, chosen_at = excluded.chosen_at`,
      [planId, id, on, at++],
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
    [Number.MAX_SAFE_INTEGER, plan.id],
  );
  return mistakesToFile(plan.name, today, rows);
}

export const mistakeQueries = {
  /** What a date's one-line Mistake log counts, one group per day the mistakes are from, oldest first. Days with none are
   *  left out; a question is in one group only, the date's own if it is on it. */
  "mistakes.day": read(
    [
      "tasks",
      "plans",
      "plan_days",
      "plan_day_kinds",
      "practice_sets",
      "practice_set_questions",
      "plan_day_revisits",
      "question_revisits",
      "practice_set_ticks",
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "question_answers",
      "settings",
    ],
    (sql, p: { date: IsoDate }): MistakeGroup[] => {
      const plan = sql.get<{ id: string }>(ACTIVE);
      if (!plan) return [];
      return sql.all<MistakeGroup>(
        `${MISTAKES} SELECT day_id, on_date, count(*) AS wrong FROM m GROUP BY day_id ORDER BY on_date LIMIT 1000`,
        [Number.MAX_SAFE_INTEGER, plan.id, p.date, p.date, p.date],
      );
    },
  ),

  /** The Planner's Mistake log tab: every day with mistakes, each with its questions (lib/mistakes.ts `mistakeDays`). A
   *  question on several days is listed on each, with the one date it comes back on; `total` counts it once. */
  "mistakes.log": read(
    [
      "plans",
      "plan_days",
      "plan_day_kinds",
      "tasks",
      "practice_sets",
      "practice_set_questions",
      "plan_day_revisits",
      "question_revisits",
      "practice_set_ticks",
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "question_answers",
      "question_stats",
      "subjects",
      "topics",
      "settings",
    ],
    (sql) => {
      const plan = sql.get<{ id: string }>(ACTIVE);
      const rows = plan
        ? sql.all<MistakeRow>(logSql("substr(q.stem, 1, 300) AS stem, sb.name AS subject"), [
            Number.MAX_SAFE_INTEGER,
            plan.id,
          ])
        : [];
      return { days: mistakeDays(rows), total: new Set(rows.map((r) => r.id)).size };
    },
  ),

  /** How many mistakes are due: their revisit date is today or over and they are still wrong (the tab's count). */
  "mistakes.due": read(
    [
      "tasks",
      "plans",
      "plan_days",
      "plan_day_kinds",
      "practice_sets",
      "practice_set_questions",
      "plan_day_revisits",
      "question_revisits",
      "practice_set_ticks",
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "question_answers",
      "settings",
    ],
    (sql, p: { today: IsoDate }): number => mistakesDue(sql, p.today),
  ),

  /** A sitting of a day's own mistakes (/practice/day?date=&mistakes=1), with `due` of every mistake due on that date
   *  (&mistakes=due), or with `back` of only those that come back on it (&mistakes=back), or of only the questions in
   *  `ids`, in that order (&mistakes=pick&ids=), every question unanswered again. `since` is when the sitting started: the list is what was wrong
   *  then, so a question answered right, or suspended, stays until it ends. */
  "mistakes.sitting": read(
    [
      "plans",
      "plan_days",
      "plan_day_kinds",
      "tasks",
      "practice_sets",
      "practice_set_questions",
      "plan_day_revisits",
      "question_revisits",
      "practice_set_ticks",
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "question_mcq",
      "question_msq",
      "question_nat",
      "question_str",
      "question_code",
      "question_answers",
      "settings",
    ],
    (sql, p: { date: IsoDate; since: number; due?: boolean; back?: boolean; ids?: string[] }): TopicQuestions => {
      const plan = sql.get<{ id: string; name: string }>(ACTIVE);
      if (!plan) return { topic: null, items: [] };
      const name =
        p.due || p.ids
          ? "Mistakes & skipped to revisit"
          : p.back
            ? `Mistakes & skipped back on ${formatLong(p.date)}`
            : `Mistakes & skipped for ${formatLong(p.date)}`;
      const topic = { id: p.date, name, subject_name: plan.name };
      const wanted = p.ids?.slice(0, SITTING_MAX);
      const ids = sql
        .all<{ id: string }>(
          `${wanted ? PICKED : p.due ? due(SITTING_DECIDES) : p.back ? BACK : OWN} SELECT m.question_id AS id FROM m
           LEFT JOIN entries l ON l.day_id = m.day_id AND l.question_id = m.question_id
           ORDER BY m.on_date, l.position, m.question_id LIMIT ${SITTING_MAX}`,
          p.back && !p.due && !wanted
            ? [p.since, p.since, plan.id, p.date, p.date]
            : [p.since, p.since, plan.id, wanted ? JSON.stringify(wanted) : p.date],
        )
        .map((r) => r.id);
      if (wanted) ids.sort((a, b) => wanted.indexOf(a) - wanted.indexOf(b));
      if (!ids.length) return { topic, items: [] };
      const rank = new Map(ids.map((id, i) => [id, i]));
      const items = load(sql, `q.id IN (${ids.map(() => "?").join(",")})`, ids, "")
        .map((x) => ({ ...x, latest: null, lastOutcome: null, lastAt: null }))
        .sort((a, b) => rank.get(a.question.id)! - rank.get(b.question.id)!);
      return { topic, items };
    },
  ),

  /** Sets when single questions come back (a whole pile of the mending table), each on its own date (null = off). It
   *  decides over the date of their day until a newer choice. Only mistakes of the active plan; resolves to how many. */
  "mistakes.bringBack": edited(
    "moving mistakes",
    write(["question_revisits"], (sql, p: { dates: { id: string; on: IsoDate | null }[] }): number => {
      const plan = sql.get<{ id: string }>(ACTIVE);
      if (!plan) throw new Error("You don't have a study plan yet.");
      if (p.dates.some(({ on }) => on !== null && !isIsoDate(on))) throw new Error("That isn't a date.");
      const known = new Set(mistakePool(sql, plan.id, LOG_MAX).map((mistake) => mistake.id));
      const dates = new Map(p.dates.filter(({ id }) => known.has(id)).map(({ id, on }) => [id, on]));
      setQuestionRevisits(sql, plan.id, dates);
      return dates.size;
    }),
  ),

  /** Sets when a day's mistakes come back (`on` null = off, which is saved too: no row means the default).
   *  It moves every mistake of the day, those also on other days too: the newest choice decides, so each is stored as
   *  later than the last one. Locked days too: it doesn't change the plan. */
  "mistakes.revisit": edited(
    (sql, p) => dayLabel(sql, "moving the mistakes of", p.dayId),
    write(["plan_day_revisits"], (sql, p: { dayId: string; on: IsoDate | null }): boolean => {
      const day = sql.get<{ on_date: IsoDate }>("SELECT on_date FROM v_days WHERE id = ?", [p.dayId]);
      if (!day) throw new Error("That day isn't in your plan any more.");
      if (p.on !== null && (!isIsoDate(p.on) || p.on <= day.on_date))
        throw new Error("Mistakes can only come back on a date after their day.");
      const last = lastChoice(sql);
      sql.run("DELETE FROM plan_day_revisits WHERE day_id = ?", [p.dayId]);
      const { plan_id, on_date } = splitDayId(p.dayId);
      sql.run("INSERT INTO plan_day_revisits (plan_id, on_date, revisit_on, chosen_at) VALUES (?, ?, ?, ?)", [
        plan_id,
        on_date,
        p.on,
        Math.max(Date.now(), last + 1),
      ]);
      return true;
    }),
  ),
};
