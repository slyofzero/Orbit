// Pending work caught up on a later day (docs/PLANS.md §2c): questions left undone on an earlier day, put on a day's list
// (`plan_day_pending`) by Edit plan → Change days with JSON. They stay linked to their own day and count there only;
// answering one on the later day's catch-up page (/practice/day?date=&pending=1, `question.record` with `catchUp`) ticks
// it on its own day. Named queries (docs/STORAGE.md §2); how to write one: lib/db/queries/index.ts.

import { read } from "@/lib/db/queries/core";
import { SITTING_MAX, load } from "@/lib/db/queries/question";
import { formatLong, type IsoDate } from "@/lib/dates";
import type { Sql } from "@/lib/db/sql";
import type { TopicQuestions } from "@/lib/questions";

const ACTIVE = "SELECT id, name FROM v_active_plan";

/** Most questions one day's list holds (the same as a day's own links, lib/planFile.ts LIMITS.questions). */
export const PENDING_MAX = 200;

/** Question `p.question_id` still has a link without a tick on a day of plan ? before date ?. */
export const LEFT_BEFORE = `EXISTS (SELECT 1 FROM v_day_questions l JOIN v_days e ON e.id = l.day_id
    WHERE l.question_id = p.question_id AND e.plan_id = ? AND e.on_date < ?
      AND NOT EXISTS (SELECT 1 FROM v_day_question_ticks k WHERE k.day_id = l.day_id AND k.question_id = l.question_id))`;
/** …has a ticked link on a day of plan ? before date ?. */
const DONE_BEFORE = `EXISTS (SELECT 1 FROM v_day_question_ticks k JOIN v_days e ON e.id = k.day_id
    WHERE k.question_id = p.question_id AND e.plan_id = ? AND e.on_date < ?)`;

/** One date's list, each question with whether it is still left. A question no earlier day links any more (unlinked
 *  since), suspended, retired or linked to the date itself is left out. Params: none besides `date`. */
function dayList(
  sql: Sql,
  date: IsoDate,
): { planId: string; name: string; rows: { id: string; left: number }[] } | null {
  const plan = sql.get<{ id: string; name: string }>(ACTIVE);
  const day = plan
    ? sql.get<{ id: string }>("SELECT id FROM v_days WHERE plan_id = ? AND on_date = ?", [plan.id, date])
    : undefined;
  if (!plan || !day) return null;
  const rows = sql.all<{ id: string; left: number; done: number }>(
    `SELECT p.question_id AS id, ${LEFT_BEFORE} AS left, ${DONE_BEFORE} AS done
     FROM plan_day_pending p JOIN v_questions q ON q.id = p.question_id
     WHERE p.day_id = ? AND q.retired_at IS NULL AND q.suspended_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM v_day_questions o WHERE o.day_id = p.day_id AND o.question_id = p.question_id)
     ORDER BY p.position, p.question_id LIMIT ${PENDING_MAX}`,
    [plan.id, date, plan.id, date, day.id],
  );
  return { planId: plan.id, name: plan.name, rows: rows.filter((r) => r.left || r.done) };
}

/** Every question left undone on a day of the plan before `before`: its id, topic and the days it is still undone on
 *  (oldest first). What a day's "pending" list can hold (Edit plan's prompt and checks). */
export function pendingPool(
  sql: Sql,
  planId: string,
  before: IsoDate,
  max = 2000,
): { id: string; topic: string; days: IsoDate[] }[] {
  const rows = sql.all<{ id: string; topic: string; on_date: IsoDate }>(
    `SELECT l.question_id AS id, coalesce(tp.name, '') AS topic, e.on_date
     FROM v_day_questions l JOIN v_days e ON e.id = l.day_id
     JOIN v_questions q ON q.id = l.question_id AND q.retired_at IS NULL AND q.suspended_at IS NULL
     LEFT JOIN topics tp ON tp.id = q.topic_id
     WHERE e.plan_id = ? AND e.on_date < ? AND e.kind <> 'exam'
       AND NOT EXISTS (SELECT 1 FROM v_day_question_ticks k WHERE k.day_id = l.day_id AND k.question_id = l.question_id)
     ORDER BY e.on_date, l.position LIMIT ${max * 4}`,
    [planId, before],
  );
  const out = new Map<string, { id: string; topic: string; days: IsoDate[] }>();
  for (const r of rows) {
    const q = out.get(r.id);
    if (q) q.days.push(r.on_date);
    else if (out.size < max) out.set(r.id, { id: r.id, topic: r.topic, days: [r.on_date] });
  }
  return [...out.values()];
}

export const catchUpQueries = {
  /** What a date's catch-up tile counts: questions on its pending list still left, and those done. */
  "catchUp.day": read(
    [
      "plans",
      "plan_days",
      "plan_day_kinds",
      "plan_day_pending",
      "tasks",
      "practice_sets",
      "practice_set_questions",
      "practice_set_ticks",
      "questions",
      "question_suspensions",
      "question_bookmarks",
    ],
    (sql, p: { date: IsoDate }): { left: number; done: number } => {
      const list = dayList(sql, p.date);
      const left = list ? list.rows.filter((r) => r.left).length : 0;
      return { left, done: list ? list.rows.length - left : 0 };
    },
  ),

  /** The catch-up sitting of a date (/practice/day?date=&pending=1): its pending list in order. One done shows its latest
   *  answer; one still left shows as not answered (or skipped). Answering ticks it on its own earlier day. */
  "catchUp.sitting": read(
    [
      "plans",
      "plan_days",
      "plan_day_kinds",
      "plan_day_pending",
      "tasks",
      "practice_sets",
      "practice_set_questions",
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
    ],
    (sql, p: { date: IsoDate }): TopicQuestions => {
      const list = dayList(sql, p.date);
      if (!list) return { topic: null, items: [] };
      const topic = { id: p.date, name: `Catch up on ${formatLong(p.date)}`, subject_name: list.name };
      const ids = list.rows.map((r) => r.id).slice(0, SITTING_MAX);
      if (!ids.length) return { topic, items: [] };
      const left = new Set(list.rows.filter((r) => r.left).map((r) => r.id));
      const rank = new Map(ids.map((id, i) => [id, i]));
      const items = load(sql, `q.id IN (${ids.map(() => "?").join(",")})`, ids, "")
        .map((x) => {
          if (!left.has(x.question.id)) return x;
          const skipped = x.lastOutcome === "skipped";
          return {
            ...x,
            latest: null,
            lastOutcome: skipped ? ("skipped" as const) : null,
            lastAt: skipped ? x.lastAt : null,
          };
        })
        .sort((a, b) => rank.get(a.question.id)! - rank.get(b.question.id)!);
      return { topic, items };
    },
  ),
};
