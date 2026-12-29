// What the smart nudges need to know (lib/nudges.ts, components/app/Nudges.tsx), in one read: they ask now and then,
// from every page. Named queries (docs/STORAGE.md §2); how to write one: lib/db/queries/index.ts.

import { read } from "@/lib/db/queries/core";
import { mistakesDue } from "@/lib/db/queries/mistakes";
import type { IsoDate } from "@/lib/dates";
import type { NudgeState } from "@/lib/nudges";
import { streak, type HeroDay } from "@/lib/runway";

export const nudgeQueries = {
  /** Null = no plan: nothing to nudge about. */
  "nudge.state": read(
    [
      "plans",
      "plan_days",
      "plan_day_kinds",
      "plan_day_progress",
      "milestones",
      "tasks",
      "task_ticks",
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
    (sql, p: { today: IsoDate }): NudgeState | null => {
      const plan = sql.get<{ id: string }>("SELECT id FROM v_active_plan");
      if (!plan) return null;
      const days = sql.all<HeroDay>(
        `SELECT d.on_date, d.title, d.kind, p.status, p.tasks_total, p.tasks_done, p.questions_total, p.questions_done
         FROM v_days d JOIN v_day_progress p ON p.day_id = d.id
         WHERE d.plan_id = ? AND d.on_date <= ? ORDER BY d.on_date LIMIT 2000`,
        [plan.id, p.today],
      );
      const leftOn = (d: HeroDay) => d.tasks_total - d.tasks_done + d.questions_total - d.questions_done;
      const t = days.find((d) => d.on_date === p.today);
      return {
        exam: t?.kind === "exam",
        tasksLeft: t ? t.tasks_total - t.tasks_done : 0,
        questionsLeft: t ? t.questions_total - t.questions_done : 0,
        done: t ? t.tasks_done + t.questions_done : 0,
        total: t ? t.tasks_total + t.questions_total : 0,
        streak: streak(days, p.today),
        overdue: days.filter((d) => d.on_date < p.today && d.kind !== "exam").reduce((n, d) => n + leftOn(d), 0),
        mistakes: mistakesDue(sql, p.today),
        lastAt: sql.get<{ at: number | null }>(
          `SELECT max(at) AS at FROM (SELECT max(done_at) AS at FROM task_ticks
           UNION ALL SELECT max(recorded_at) FROM question_answers WHERE outcome <> 'skipped')`,
        )!.at,
        milestone:
          sql.get<{ name: string; on_date: IsoDate }>(
            "SELECT name, on_date FROM milestones WHERE plan_id = ? AND on_date > ? ORDER BY on_date LIMIT 1",
            [plan.id, p.today],
          ) ?? null,
      };
    },
  ),
};
