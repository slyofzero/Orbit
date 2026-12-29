// Planner: every day of the active plan with progress.
// Named queries (docs/STORAGE.md §2); how to write one: lib/db/queries/index.ts.

import { read } from "@/lib/db/queries/core";

import { type IsoDate } from "@/lib/dates";

import { TASK_WHEN, type PendingDay, type PlannerDay, type TaskWhen } from "@/lib/planner";
import type { PlanDayKind } from "@/types/tables";

const MAX_ROWS = 2000;
const MAX_PENDING = 20000; // undone tasks / linked questions read for the Pending tab
const KINDS: PlanDayKind[] = ["study", "light", "mock", "crunch", "buffer", "exam", "taper"];

export const plannerQueries = {
  /** The planner: the active plan and every one of its days with progress counts (null = no plan). */
  "planner.days": read(["plans", "plan_days", "plan_day_kinds", "plan_day_progress"], (sql) => {
    const plan = sql.get<{ id: string; name: string; starts_on: IsoDate; ends_on: IsoDate }>(
      "SELECT id, name, starts_on, ends_on FROM v_active_plan",
    );
    if (!plan) return null;
    const days = sql.all<PlannerDay>(
      `SELECT d.on_date, d.title, d.kind, d.hours, p.status,
              coalesce(p.tasks_total, 0) AS tasks_total, coalesce(p.tasks_done, 0) AS tasks_done,
              coalesce(p.questions_total, 0) AS questions_total, coalesce(p.questions_done, 0) AS questions_done
       FROM v_days d LEFT JOIN v_day_progress p ON p.day_id = d.id
       WHERE d.plan_id = ? ORDER BY d.on_date LIMIT 2000`,
      [plan.id],
    );
    return { plan, days };
  }),

  /** The Planner's Pending tab (docs/PLANS.md §5): every past day (before `today`; exam days never count) with
   *  what is still undone on it, tasks and linked questions without a tick, in the day's order. Days with nothing
   *  left are left out; oldest first. Unfinished work stays on its own day, so ticking a task here or answering a
   *  question on that day's practice page clears it. null = no plan. */
  "planner.pending": read(
    [
      "plans",
      "plan_days",
      "plan_day_kinds",
      "tasks",
      "practice_sets",
      "task_ticks",
      "practice_set_questions",
      "practice_set_ticks",
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "topics",
    ],
    (sql, p: { today: IsoDate }) => {
      const plan = sql.get<{ id: string }>("SELECT id FROM v_active_plan");
      if (!plan) return null;
      const past = "d.plan_id = ? AND d.on_date < ? AND d.kind <> 'exam'";
      const days = new Map<string, PendingDay>();
      for (const d of sql.all<{ id: string; on_date: IsoDate; title: string | null; kind: PlanDayKind }>(
        `SELECT d.id, d.on_date, d.title, d.kind FROM v_days d WHERE ${past} ORDER BY d.on_date LIMIT ${MAX_ROWS}`,
        [plan.id, p.today],
      ))
        days.set(d.id, { ...d, tasks: [], questions: [] });
      for (const t of sql.all<{ day_id: string; id: string; body: string }>(
        `SELECT t.day_id, t.id, t.body FROM v_day_tasks t JOIN v_days d ON d.id = t.day_id
         WHERE ${past} AND NOT EXISTS (SELECT 1 FROM task_ticks k WHERE k.task_id = t.id)
         ORDER BY t.position, t.id LIMIT ${MAX_PENDING}`,
        [plan.id, p.today],
      ))
        days.get(t.day_id)?.tasks.push({ id: t.id, body: t.body });
      for (const q of sql.all<{ day_id: string; id: string; stem: string | null; topic: string | null }>(
        `SELECT l.day_id, l.question_id AS id, substr(q.stem, 1, 300) AS stem, tp.name AS topic
         FROM v_day_questions l JOIN v_days d ON d.id = l.day_id
         JOIN v_questions q ON q.id = l.question_id AND q.retired_at IS NULL AND q.suspended_at IS NULL
         LEFT JOIN topics tp ON tp.id = q.topic_id
         WHERE ${past}
           AND NOT EXISTS (SELECT 1 FROM v_day_question_ticks k WHERE k.day_id = l.day_id AND k.question_id = l.question_id)
         ORDER BY l.position, l.question_id LIMIT ${MAX_PENDING}`,
        [plan.id, p.today],
      ))
        days.get(q.day_id)?.questions.push({ id: q.id, stem: q.stem, topic: q.topic });
      const list = [...days.values()].filter((d) => d.tasks.length + d.questions.length > 0);
      return {
        days: list,
        tasks: list.reduce((n, d) => n + d.tasks.length, 0),
        questions: list.reduce((n, d) => n + d.questions.length, 0),
      };
    },
  ),

  /** Manage plan: one page of the active plan's tasks, a page being `days` plan days (DAY_PAGE, 5) with every
   *  matching task of each, in task order. Filtered by when (from today / before today / all), the day's kind and
   *  `search`: text in the task or the day's title; `range`: only the tasks from `range.from` to `range.to`, and on `range.weekday` only (0 = Monday) when given (a day,
   *  week or month: DateFilter), whatever "when" says. From
   *  today and All run oldest day first; Past runs newest first.
   *  `page` null = the page holding today (All), else the first. Returns the page it settled on, the number of
   *  pages, the range (or null), matching days and tasks, the counts per "when" and
   *  whether any day has linked questions.
   *  null = no plan. */
  "planner.tasks": read(
    ["plans", "plan_days", "plan_day_kinds", "tasks", "practice_sets", "task_ticks", "practice_set_questions"],
    (
      sql,
      p: {
        search: string;
        when: TaskWhen;
        kind: PlanDayKind | null;
        range?: { from: IsoDate; to: IsoDate; weekday?: number | null } | null;
        today: IsoDate;
        page: number | null;
        days: number;
      },
    ) => {
      if (!TASK_WHEN.includes(p.when)) throw new Error(`planner.tasks: unknown "when" "${p.when}"`);
      if (p.kind && !KINDS.includes(p.kind)) throw new Error(`planner.tasks: unknown day kind "${p.kind}"`);
      const plan = sql.get<{ id: string; name: string; starts_on: IsoDate; ends_on: IsoDate }>(
        "SELECT id, name, starts_on, ends_on FROM v_active_plan",
      );
      if (!plan) return null;
      const from = "FROM v_day_tasks t JOIN v_days d ON d.id = t.day_id";
      const base = ["d.plan_id = ?"];
      const conds = [...base];
      const params: string[] = [plan.id];
      const range = p.range ?? null;
      if (range) {
        conds.push("d.on_date BETWEEN ? AND ?");
        params.push(range.from, range.to);
        if (range.weekday != null) {
          // SQLite's %w counts Sunday as 0; ours counts Monday as 0
          conds.push("strftime('%w', d.on_date) = ?"); // text "0".."6" on both sides
          params.push(String((range.weekday + 1) % 7));
        }
      } else {
        if (p.when === "upcoming") conds.push("d.on_date >= ?");
        if (p.when === "past") conds.push("d.on_date < ?");
        if (p.when !== "all") params.push(p.today);
      }
      if (p.kind) {
        conds.push("d.kind = ?");
        params.push(p.kind);
      }
      const needle = p.search.trim().toLowerCase();
      if (needle) {
        conds.push("(instr(lower(t.body), ?) > 0 OR instr(lower(coalesce(d.title, '')), ?) > 0)");
        params.push(needle, needle);
      }
      const where = conds.join(" AND ");
      const order = p.when === "past" ? "DESC" : "ASC";
      const size = Math.max(1, Math.min(MAX_ROWS, Math.floor(p.days) || 1));
      const m = sql.get<{ days: number; tasks: number; before: number }>(
        `SELECT count(DISTINCT d.id) AS days, count(*) AS tasks,
                count(DISTINCT CASE WHEN d.on_date < ? THEN d.id END) AS before
         ${from} WHERE ${where}`,
        [p.today, ...params],
      )!;
      const pages = Math.max(1, Math.ceil(m.days / size));
      const wanted = p.page ?? (p.when === "all" ? Math.floor(m.before / size) : 0);
      const page = Math.min(Math.max(0, Math.floor(wanted) || 0), pages - 1);
      const rows = sql.all<{
        id: string;
        on_date: IsoDate;
        title: string | null;
        kind: PlanDayKind;
        body: string;
        done: number;
      }>(
        `WITH page AS (SELECT DISTINCT d.id, d.on_date ${from} WHERE ${where}
                       ORDER BY d.on_date ${order} LIMIT ${size} OFFSET ${page * size})
         SELECT t.id, d.on_date, d.title, d.kind, substr(t.body, 1, 400) AS body,
                EXISTS (SELECT 1 FROM task_ticks k WHERE k.task_id = t.id) AS done
         ${from} WHERE ${where} AND d.id IN (SELECT id FROM page)
         ORDER BY d.on_date ${order}, t.position, t.id LIMIT ${MAX_ROWS}`,
        [...params, ...params],
      );
      const c = sql.get<{ all: number; upcoming: number; done: number; days: number }>(
        `SELECT count(*) AS "all", coalesce(sum(d.on_date >= ?), 0) AS upcoming,
                coalesce(sum(EXISTS (SELECT 1 FROM task_ticks k WHERE k.task_id = t.id)), 0) AS done,
                count(DISTINCT d.id) AS days
         ${from} WHERE ${base.join(" AND ")}`,
        [p.today, plan.id],
      )!;
      const linked = !!sql.get(
        "SELECT 1 FROM v_day_questions q JOIN v_days d ON d.id = q.day_id WHERE d.plan_id = ? LIMIT 1",
        [plan.id],
      );
      return {
        plan,
        when: p.when,
        range,
        rows: rows.map((r) => ({ ...r, done: !!r.done })),
        page,
        pages,
        matched: { days: m.days, tasks: m.tasks },
        counts: { all: c.all, upcoming: c.upcoming, past: c.all - c.upcoming, done: c.done, days: c.days },
        linked,
      };
    },
  ),
};
