// Writing thousands of rows at once (an import, a restore, the first move). The day and set counts are kept by triggers
// that recount a whole day for every row, which makes such a load several times slower; here they step aside and the
// counts are worked out once at the end, by the same views. Always inside a transaction: if the load fails, the triggers
// come back with everything else.

import type { Sql } from "@/lib/db/sql";

const COUNTING = "(name LIKE 'practice\\_steps\\_%' ESCAPE '\\' OR name LIKE 'plan\\_progress\\_%' ESCAPE '\\')";

export function bulkLoad<T>(sql: Sql, load: () => T): T {
  const triggers = sql.all<{ name: string; sql: string }>(
    `SELECT name, sql FROM main.sqlite_master WHERE type = 'trigger' AND ${COUNTING} LIMIT 100`,
  );
  for (const t of triggers) sql.exec(`DROP TRIGGER ${t.name}`);
  const result = load();
  sql.run("DELETE FROM task_steps WHERE task_id IN (SELECT task_id FROM practice_sets)");
  sql.run(
    "INSERT INTO task_steps(task_id, total, done, done_at) SELECT task_id, total, done, done_at FROM v_practice_set_steps",
  );
  sql.run("DELETE FROM plan_day_progress");
  sql.run(
    `INSERT INTO plan_day_progress(plan_id, on_date, tasks_total, tasks_done, steps_total, steps_done, done_at)
     SELECT * FROM v_plan_day_progress`,
  );
  for (const t of triggers) sql.exec(t.sql);
  return result;
}

/** Drops an old database's triggers that only keep counts and the search index: for a copy in memory that is read once
 *  and thrown away. The ones that refuse bad rows stay. */
export function dropCounting(old: Sql) {
  for (const t of old.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'trigger' AND sql NOT LIKE '%RAISE(%' LIMIT 100",
  ))
    old.exec(`DROP TRIGGER ${t.name}`);
}
