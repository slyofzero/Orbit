// The Mistake log of a plan day (docs/PLANS.md §2b): its questions that are still wrong, and when they come back.
// Named queries (docs/STORAGE.md §2); how to write one: lib/db/queries/index.ts.

import { read, write } from "@/lib/db/queries/core";
import { SITTING_MAX, load } from "@/lib/db/queries/question";
import { formatLong, isIsoDate, type IsoDate } from "@/lib/dates";
import { REVISIT_DEFAULT, type MistakeGroup, type OverdueMistakes } from "@/lib/mistakes";
import type { DayQuestions } from "@/lib/questions";

/** When each question ticked in a plan comes back. Param: the plan.
 *  - `days`: when each day's mistakes come back: the chosen date (NULL = off), or without a choice REVISIT_DEFAULT days
 *    after the day or its last tick (IST), whichever is later.
 *  - `decides`: a plan can repeat a question, but it has ONE revisit date: from the day it was last ticked on, or whose
 *    date was chosen later than that (same time: the later day). That is its row with `nth` = 1. */
const DECIDES = `WITH days AS (
    SELECT pd.id, pd.on_date, coalesce(r.chosen_at, 0) AS chosen_at,
           CASE WHEN r.day_id IS NOT NULL THEN r.revisit_on
                ELSE date(max(pd.on_date, coalesce(
                       (SELECT date(max(t.done_at) / 1000, 'unixepoch', '+330 minutes')
                        FROM plan_question_ticks t WHERE t.day_id = pd.id), pd.on_date)), '+${REVISIT_DEFAULT} days')
           END AS revisit_on
    FROM plan_days pd LEFT JOIN plan_day_revisits r ON r.day_id = pd.id
    WHERE pd.plan_id = ?),
  decides AS (
    SELECT k.question_id, d.id AS day_id, d.on_date, d.revisit_on,
           row_number() OVER (PARTITION BY k.question_id
                              ORDER BY max(k.done_at, d.chosen_at) DESC, d.on_date DESC) AS nth
    FROM days d JOIN plan_question_ticks k ON k.day_id = d.id)`;

/** Question `c.question_id`'s latest counted answer is wrong (docs/STATS.md §4). Param: the latest answer time to look at. */
const STILL_WRONG = `(SELECT a.outcome FROM question_answers a
    WHERE a.question_id = c.question_id AND a.outcome <> 'skipped' AND a.recorded_at <= ?
    ORDER BY a.recorded_at DESC, a.id DESC LIMIT 1) = 'incorrect'`;

/** The mistakes a date shows, one row per question (`m`): questions answered on a day's own page (ticked) that are still
 *  wrong, for the date itself (`own`) and those that come back on it.
 *  Params: the plan, the date three times, the latest answer time to look at. */
const MISTAKES = `${DECIDES},
  m AS (
    SELECT c.question_id, c.revisit_on, coalesce(own.id, c.day_id) AS day_id, coalesce(own.on_date, c.on_date) AS on_date
    FROM decides c
    JOIN questions q ON q.id = c.question_id AND q.retired_at IS NULL
    LEFT JOIN days own ON own.on_date = ?
     AND EXISTS (SELECT 1 FROM plan_question_ticks k WHERE k.day_id = own.id AND k.question_id = c.question_id)
    WHERE c.nth = 1 AND (own.on_date = ? OR c.revisit_on = ?)
      AND ${STILL_WRONG})`;

/** The overdue mistakes (`m`, the same columns): still wrong, and their revisit date is before today.
 *  Params: the plan, today, the latest answer time to look at. */
const OVERDUE = `${DECIDES},
  m AS (
    SELECT c.question_id, c.revisit_on, c.day_id, c.on_date
    FROM decides c JOIN questions q ON q.id = c.question_id AND q.retired_at IS NULL
    WHERE c.nth = 1 AND c.revisit_on < ? AND ${STILL_WRONG})`;

const ACTIVE = "SELECT id, name FROM plans WHERE is_active = 1";

export const mistakeQueries = {
  /** The Mistake log of a date, one group per day the mistakes are from, oldest first. Days with none are left out; a
   *  question is in one group only, the date's own if it is on it. */
  "mistakes.day": read(
    ["plans", "plan_days", "plan_day_revisits", "plan_question_ticks", "questions", "question_answers"],
    (sql, p: { date: IsoDate }): MistakeGroup[] => {
      const plan = sql.get<{ id: string }>(ACTIVE);
      if (!plan) return [];
      const rows = sql.all<{ day_id: number; on_date: IsoDate; revisit_on: IsoDate | null; wrong: number }>(
        `${MISTAKES} SELECT day_id, on_date, revisit_on, count(*) AS wrong FROM m
         GROUP BY day_id, revisit_on ORDER BY on_date, revisit_on IS NULL, revisit_on LIMIT 1000`,
        [plan.id, p.date, p.date, p.date, Number.MAX_SAFE_INTEGER],
      );
      const groups: MistakeGroup[] = [];
      for (const r of rows) {
        let g = groups.at(-1);
        if (g?.day_id !== r.day_id) groups.push((g = { day_id: r.day_id, on_date: r.on_date, wrong: 0, revisits: [] }));
        g.wrong += r.wrong;
        g.revisits.push({ on: r.revisit_on, wrong: r.wrong });
      }
      return groups;
    },
  ),

  /** The Planner's Pending tab (docs/PLANS.md §5): the mistakes whose revisit date is over and that are still wrong, one
   *  row per day they are from, the longest overdue first. Each question is counted once. */
  "mistakes.overdue": read(
    ["plans", "plan_days", "plan_day_revisits", "plan_question_ticks", "questions", "question_answers"],
    (sql, p: { today: IsoDate }): OverdueMistakes[] => {
      const plan = sql.get<{ id: string }>(ACTIVE);
      if (!plan) return [];
      return sql.all<OverdueMistakes>(
        `${OVERDUE} SELECT day_id, on_date, revisit_on, count(*) AS wrong FROM m
         GROUP BY day_id ORDER BY revisit_on, on_date LIMIT 1000`,
        [plan.id, p.today, Number.MAX_SAFE_INTEGER],
      );
    },
  ),

  /** A sitting of a date's Mistake log (/practice/day?date=&mistakes=1), or with `overdue` of every mistake overdue on
   *  that date (&mistakes=overdue, from the Pending tab), every question unanswered again. `since` is
   *  when the sitting started: the list is what was wrong then, so a question answered right stays until it ends. */
  "mistakes.sitting": read(
    [
      "plans",
      "plan_days",
      "plan_day_revisits",
      "plan_question_ticks",
      "questions",
      "question_mcq",
      "question_msq",
      "question_nat",
      "question_str",
      "question_code",
      "question_answers",
    ],
    (sql, p: { date: IsoDate; since: number; overdue?: boolean }): DayQuestions => {
      const plan = sql.get<{ id: string; name: string }>(ACTIVE);
      if (!plan) return { topic: null, items: [] };
      const name = p.overdue ? "Mistakes to revisit" : `Mistakes for ${formatLong(p.date)}`;
      const topic = { id: p.date, name, subject_name: plan.name };
      const ids = sql
        .all<{ id: string }>(
          `${p.overdue ? OVERDUE : MISTAKES} SELECT m.question_id AS id FROM m
           LEFT JOIN plan_day_questions l ON l.day_id = m.day_id AND l.question_id = m.question_id
           ORDER BY m.on_date, l.position, m.question_id LIMIT ${SITTING_MAX}`,
          p.overdue ? [plan.id, p.date, p.since] : [plan.id, p.date, p.date, p.date, p.since],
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
