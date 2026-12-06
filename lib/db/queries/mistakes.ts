// The Mistake log of a plan day (docs/PLANS.md §2b): its questions that are still wrong, and when they come back.
// Named queries (docs/STORAGE.md §2); how to write one: lib/db/queries/index.ts.

import { read, write } from "@/lib/db/queries/core";
import { SITTING_MAX, load } from "@/lib/db/queries/question";
import { formatLong, isIsoDate, type IsoDate } from "@/lib/dates";
import { REVISIT_DEFAULT, type MistakeGroup } from "@/lib/mistakes";
import type { DayQuestions } from "@/lib/questions";

/** The mistakes a date shows: questions answered on a day's own page (ticked) whose latest counted answer is wrong
 *  (docs/STATS.md §4), for the date itself and for the days whose mistakes come back on it: on the chosen date (NULL =
 *  off), or without a choice REVISIT_DEFAULT days after the day or its last tick (IST), whichever is later.
 *  Params: the plan, the latest answer time to look at, the date twice. */
const FROM_MISTAKES = `FROM (
    SELECT pd.id, pd.on_date,
           CASE WHEN r.day_id IS NOT NULL THEN r.revisit_on
                ELSE date(max(pd.on_date, coalesce(
                       (SELECT date(max(t.done_at) / 1000, 'unixepoch', '+330 minutes')
                        FROM plan_question_ticks t WHERE t.day_id = pd.id), pd.on_date)), '+${REVISIT_DEFAULT} days')
           END AS revisit_on
    FROM plan_days pd LEFT JOIN plan_day_revisits r ON r.day_id = pd.id
    WHERE pd.plan_id = ?) d
  JOIN plan_question_ticks k ON k.day_id = d.id
  JOIN questions q ON q.id = k.question_id AND q.retired_at IS NULL
   AND (SELECT a.outcome FROM question_answers a
        WHERE a.question_id = q.id AND a.outcome <> 'skipped' AND a.recorded_at <= ?
        ORDER BY a.recorded_at DESC, a.id DESC LIMIT 1) = 'incorrect'
  WHERE (d.on_date = ? OR d.revisit_on = ?)`;

const ACTIVE = "SELECT id, name FROM plans WHERE is_active = 1";

export const mistakeQueries = {
  /** The Mistake log of a date, one group per day the mistakes are from, oldest first. Days with none are left out. */
  "mistakes.day": read(
    ["plans", "plan_days", "plan_day_revisits", "plan_question_ticks", "questions", "question_answers"],
    (sql, p: { date: IsoDate }): MistakeGroup[] => {
      const plan = sql.get<{ id: string }>(ACTIVE);
      if (!plan) return [];
      return sql.all<MistakeGroup>(
        `SELECT d.id AS day_id, d.on_date, count(*) AS wrong, d.revisit_on ${FROM_MISTAKES}
         GROUP BY d.id ORDER BY d.on_date LIMIT 400`,
        [plan.id, Number.MAX_SAFE_INTEGER, p.date, p.date],
      );
    },
  ),

  /** A sitting of a date's Mistake log (/practice/day?date=&mistakes=1), every question unanswered again. `since` is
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
    (sql, p: { date: IsoDate; since: number }): DayQuestions => {
      const plan = sql.get<{ id: string; name: string }>(ACTIVE);
      if (!plan) return { topic: null, items: [] };
      const topic = { id: p.date, name: `Mistakes for ${formatLong(p.date)}`, subject_name: plan.name };
      const ids = sql
        .all<{ id: string }>(
          `SELECT q.id, min(d.on_date) AS first_day,
                  min((SELECT l.position FROM plan_day_questions l WHERE l.day_id = d.id AND l.question_id = q.id)) AS pos
           ${FROM_MISTAKES} GROUP BY q.id ORDER BY first_day, pos, q.id LIMIT ${SITTING_MAX}`,
          [plan.id, p.since, p.date, p.date],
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

  /** Sets when a day's mistakes come back (`on` null = off, which is saved too: no row means the default). Locked days too: it doesn't change the plan. */
  "mistakes.revisit": write(["plan_day_revisits"], (sql, p: { dayId: number; on: IsoDate | null }): boolean => {
    const day = sql.get<{ on_date: IsoDate }>("SELECT on_date FROM plan_days WHERE id = ?", [p.dayId]);
    if (!day) throw new Error("That day isn't in your plan any more.");
    if (p.on !== null && (!isIsoDate(p.on) || p.on <= day.on_date))
      throw new Error("Mistakes can only come back on a date after their day.");
    sql.run("DELETE FROM plan_day_revisits WHERE day_id = ?", [p.dayId]);
    sql.run("INSERT INTO plan_day_revisits (day_id, revisit_on) VALUES (?, ?)", [p.dayId, p.on]);
    return true;
  }),
};
