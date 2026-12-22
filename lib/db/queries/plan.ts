// Plan: import a plan file, tick days and tasks.
// Named queries (docs/STORAGE.md §2); how to write one: lib/db/queries/index.ts.

import { addDay, addTask, insertRow, isLinked, linkQuestion, newId } from "@/lib/db/queries/rows";
import { write } from "@/lib/db/queries/core";
import { guarded } from "@/lib/db/queries/restorePoints";
import { parsePlanFile } from "@/lib/planFile";

export const planQueries = {
  /** Imports a plan file (lib/planFile.ts) and makes it the active plan. The file is checked again here,
   *  so nothing unchecked is ever saved; on any error nothing is written. Question ids that aren't in the
   *  bank yet are skipped (and counted). */
  "plan.import": guarded(
    "changing the plan",
    write(
      ["plans", "plan_days", "plan_day_kinds", "tasks", "practice_sets", "practice_set_questions", "milestones"],
      (sql, p: { text: string }) => {
        const r = parsePlanFile(p.text);
        if (!r.plan) return { ok: false as const, errors: r.errors, warnings: r.warnings };
        const plan = r.plan;
        const now = Date.now();
        const id = newId("pl");
        sql.run("UPDATE plans SET is_active = 0 WHERE is_active = 1 AND app_id = 'exam'");
        sql.run(
          `INSERT INTO plans (id, app_id, name, description, starts_on, ends_on, is_active, created_at, updated_at,
           original_milestones)
         VALUES (?, 'exam', ?, ?, ?, ?, 1, ?, ?, ?)`,
          [id, plan.name, plan.description, plan.starts_on, plan.ends_on, now, now, JSON.stringify(plan.milestones)],
        );
        let tasks = 0;
        let links = 0;
        let skipped = 0;
        let suspended = 0;
        for (const d of plan.days) {
          const dayId = addDay(sql, id, d.date, d);
          d.tasks.forEach((body, k) => {
            addTask(sql, dayId, k + 1, body, now);
            tasks++;
          });
          d.questions.forEach((ref, k) => {
            const q = sql.get<{ id: string; suspended_at: number | null }>(
              "SELECT id, suspended_at FROM v_questions WHERE id = ? OR legacy_id = ? LIMIT 1",
              [ref, ref],
            );
            if (!q) return void skipped++;
            if (q.suspended_at !== null) return void suspended++;
            if (!isLinked(sql, dayId, q.id)) linkQuestion(sql, dayId, q.id, k + 1, d.groupOf?.[ref] ?? null);
            links++;
          });
        }
        for (const m of plan.milestones)
          insertRow(sql, "milestones", {
            id: newId("ms"),
            plan_id: id,
            name: m.name,
            short: m.short,
            on_date: m.date,
            note: m.note,
          });
        const warnings = [...r.warnings];
        if (skipped)
          warnings.push(
            `${skipped} linked question(s) aren't in your question bank yet, so they were left out. Load your question pack first to keep them.`,
          );
        if (suspended) warnings.push(`${suspended} linked question(s) are suspended, so they were left out.`);
        return {
          ok: true as const,
          planId: id,
          name: plan.name,
          days: plan.days.length,
          tasks,
          links,
          milestones: plan.milestones.length,
          warnings,
        };
      },
    ),
  ),

  /** Ticks or unticks every task of one day (v1's "Tick all" / "Untick all"), in one transaction. */
  "plan.tickDay": write(["task_ticks"], (sql, p: { dayId: string; done: boolean }) => {
    if (p.done)
      sql.run(
        `INSERT INTO task_ticks (task_id, done_at) SELECT t.id, ? FROM v_day_tasks t
         WHERE t.day_id = ? AND NOT EXISTS (SELECT 1 FROM task_ticks k WHERE k.task_id = t.id)`,
        [Date.now(), p.dayId],
      );
    else sql.run("DELETE FROM task_ticks WHERE task_id IN (SELECT id FROM v_day_tasks WHERE day_id = ?)", [p.dayId]);
    return p.done;
  }),

  /** Ticks or unticks one plan task. Ticking works on any day, even a locked one (v1: the lock only stops
   *  editing). The triggers in db/platform/core.sql update the day's plan_day_progress in the same transaction. */
  "plan.tickTask": write(["task_ticks"], (sql, p: { taskId: string; done: boolean }) => {
    if (p.done)
      sql.run(
        `INSERT INTO task_ticks (task_id, done_at) SELECT id, ? FROM v_day_tasks
         WHERE id = ? AND NOT EXISTS (SELECT 1 FROM task_ticks WHERE task_id = ?)`,
        [Date.now(), p.taskId, p.taskId],
      );
    else sql.run("DELETE FROM task_ticks WHERE task_id = ?", [p.taskId]);
    return p.done;
  }),
};
