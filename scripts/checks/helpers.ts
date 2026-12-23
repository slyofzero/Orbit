// Shared by every file in scripts/checks: the pass/fail counter, a fresh in-memory database and small fixtures.
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BACKUP_FORMAT, BACKUP_ORDER, BACKUP_VERSION, encodeRow } from "@/lib/backup";
import { EARLY_TICKS_SQL } from "@/lib/db/earlyTicks";
import { migrate, type Migration } from "@/lib/db/migrate";
import type { Bind, Sql } from "@/lib/db/sql";
import { createPlatform } from "@/lib/platform/open";
import { setOldDatabase } from "@/lib/platform/oldSchema";

/** How many checks failed so far (scripts/check.ts prints it at the end). */
export const results = { failed: 0 };
export function ok(cond: unknown, label: string) {
  if (cond) console.log("  ok   " + label);
  else {
    results.failed++;
    console.log("  FAIL " + label);
  }
}

export const schema = readFileSync(join(import.meta.dir, "..", "..", "db", "schema.sql"), "utf8");
const migration = (file: string) => readFileSync(join(import.meta.dir, "..", "..", "db", "migrations", file), "utf8");
/** The same list as lib/db/migrations.ts (bun can't import .sql as text). */
export const MIGRATIONS: Migration[] = [
  { version: 2, sql: migration("002-ticks-from-day-page.sql") + EARLY_TICKS_SQL },
  { version: 3, sql: migration("003-day-revisits.sql") },
  { version: 4, sql: migration("004-revisit-default.sql") },
  { version: 5, sql: migration("005-revisit-chosen-at.sql") },
  { version: 6, sql: migration("006-suspend-questions.sql") },
  { version: 7, sql: migration("007-bookmarks.sql") },
  { version: 8, sql: migration("008-day-routines.sql") },
  { version: 9, sql: migration("009-suspend-duplicate-of.sql") },
  { version: 10, sql: migration("010-day-catch-up.sql") },
  { version: 11, sql: migration("011-link-groups.sql") },
  { version: 12, sql: migration("012-restore-points.sql") },
  { version: 13, sql: migration("013-restore-current.sql") },
  { version: 14, sql: migration("014-restore-edits.sql") },
];
/** An empty first-Orbit database (db/schema.sql + migrations): what a progress.json's rows are read into. */
export function oldDb() {
  const db = new Database(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  migrate(bunSql(db), schema, MIGRATIONS);
  return db;
}

/** What an older Orbit exported from its database (a progress.json as text). */
export function oldExport(d: Database): string {
  const version = (d.query("PRAGMA user_version").get() as { user_version: number }).user_version;
  const have = new Set(
    (d.query("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((t) => t.name),
  );
  const tables = Object.fromEntries(
    BACKUP_ORDER.filter((t) => have.has(t)).map((t) => [
      t,
      (d.query(`SELECT * FROM ${t}`).all() as Record<string, unknown>[]).map(encodeRow),
    ]),
  );
  return JSON.stringify({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schema_version: version,
    exported_at: 1,
    tables,
  });
}

setOldDatabase(() => {
  const db = oldDb();
  return { sql: bunSql(db), close: () => db.close() };
});

/** db/platform/, as the worker runs it. */
export const platformSchema = ["core.sql", "exam.sql"]
  .map((f) => readFileSync(join(import.meta.dir, "..", "..", "db", "platform", f), "utf8"))
  .join("");

/** An empty database in memory, as the worker makes one (lib/platform/movePoints.ts `Memory`). */
export function emptyDb() {
  const db = new Database(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  return { db, sql: bunSql(db), close: () => db.close() };
}

/** The app's database (db/platform/), empty, in memory. */
export function freshDb() {
  const db = new Database(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  createPlatform(bunSql(db), platformSchema);
  db.exec(FIXTURES);
  return db;
}

/** Lets a test add rows in one short INSERT where the app's own code (lib/db/queries/rows.ts) writes several: into the
 *  views v_days, v_day_tasks, v_day_questions (one set per group), v_day_question_ticks and v_mocks, and into new_plans,
 *  new_answers and new_milestones, which fill in the app or a random id. TEMP, so nothing here is part of the schema. */
const FIXTURES = `
CREATE TEMP VIEW new_plans AS SELECT id, name, description, starts_on, ends_on, is_active, created_at, updated_at FROM main.plans;
CREATE TEMP TRIGGER new_plans_add INSTEAD OF INSERT ON new_plans BEGIN
  INSERT INTO plans (id, app_id, name, description, starts_on, ends_on, is_active, created_at, updated_at)
  VALUES (NEW.id, 'exam', NEW.name, NEW.description, NEW.starts_on, NEW.ends_on, coalesce(NEW.is_active, 0), NEW.created_at, NEW.updated_at);
END;
CREATE TEMP VIEW new_answers AS SELECT question_id, recorded_at, outcome, time_ms, attempt_id FROM main.question_answers;
CREATE TEMP TRIGGER new_answers_add INSTEAD OF INSERT ON new_answers BEGIN
  INSERT INTO question_answers (id, question_id, recorded_at, outcome, time_ms, attempt_id)
  VALUES ('an_' || hex(randomblob(6)), NEW.question_id, NEW.recorded_at, NEW.outcome, coalesce(NEW.time_ms, 0), NEW.attempt_id);
END;
CREATE TEMP VIEW new_milestones AS SELECT plan_id, name, on_date FROM main.milestones;
CREATE TEMP TRIGGER new_milestones_add INSTEAD OF INSERT ON new_milestones BEGIN
  INSERT INTO milestones (id, plan_id, name, on_date) VALUES ('ms_' || hex(randomblob(6)), NEW.plan_id, NEW.name, NEW.on_date);
END;
CREATE TEMP TRIGGER v_days_add INSTEAD OF INSERT ON main.v_days BEGIN
  INSERT INTO plan_days (plan_id, on_date, title, note, hours) VALUES (NEW.plan_id, NEW.on_date, NEW.title, NEW.note, NEW.hours);
  INSERT INTO plan_day_kinds (plan_id, on_date, kind) VALUES (NEW.plan_id, NEW.on_date, coalesce(NEW.kind, 'study'));
END;
CREATE TEMP TRIGGER v_day_tasks_add INSTEAD OF INSERT ON main.v_day_tasks BEGIN
  INSERT INTO tasks (id, app_id, plan_id, on_date, position, body, created_at, updated_at)
  SELECT coalesce(NEW.id, 'tk_' || hex(randomblob(6))), 'exam', plan_id, on_date, NEW.position, NEW.body, 0, 0
  FROM plan_days WHERE id = NEW.day_id;
END;
CREATE TEMP TRIGGER v_day_questions_add INSTEAD OF INSERT ON main.v_day_questions BEGIN
  INSERT INTO tasks (id, app_id, plan_id, on_date, position, body, created_at, updated_at)
  SELECT 'tk_set|' || id || '|' || coalesce(NEW.group_name, ''), 'exam', plan_id, on_date, 1000, coalesce(NEW.group_name, 'Practice questions'), 0, 0
  FROM plan_days WHERE id = NEW.day_id
    AND NOT EXISTS (SELECT 1 FROM tasks WHERE id = 'tk_set|' || NEW.day_id || '|' || coalesce(NEW.group_name, ''));
  INSERT INTO practice_sets (task_id, named)
  SELECT id, NEW.group_name IS NOT NULL FROM tasks WHERE id = 'tk_set|' || NEW.day_id || '|' || coalesce(NEW.group_name, '')
    AND id NOT IN (SELECT task_id FROM practice_sets);
  INSERT INTO practice_set_questions (task_id, question_id, position)
  VALUES ('tk_set|' || NEW.day_id || '|' || coalesce(NEW.group_name, ''), NEW.question_id, NEW.position);
END;
CREATE TEMP TRIGGER v_day_questions_cut INSTEAD OF DELETE ON main.v_day_questions BEGIN
  DELETE FROM practice_set_questions WHERE task_id = OLD.task_id AND question_id = OLD.question_id;
END;
CREATE TEMP TRIGGER v_day_question_ticks_add INSTEAD OF INSERT ON main.v_day_question_ticks BEGIN
  INSERT INTO practice_set_ticks (task_id, question_id, answer_id, done_at)
  SELECT task_id, question_id, NEW.answer_id, NEW.done_at FROM v_day_questions
  WHERE day_id = NEW.day_id AND question_id = NEW.question_id;
END;
CREATE TEMP TRIGGER v_day_question_ticks_set INSTEAD OF UPDATE ON main.v_day_question_ticks BEGIN
  UPDATE practice_set_ticks SET done_at = NEW.done_at WHERE task_id = OLD.task_id AND question_id = OLD.question_id;
END;
CREATE TEMP TRIGGER v_mocks_add INSTEAD OF INSERT ON main.v_mocks BEGIN
  INSERT INTO items (id, app_id, kind, name, position, created_at, updated_at, retired_at)
  VALUES (NEW.id, 'exam', 'mock', NEW.name, coalesce(NEW.position, 0), NEW.created_at, NEW.updated_at, NEW.retired_at);
  INSERT INTO mocks (id, minutes, full_screen) VALUES (NEW.id, NEW.minutes, coalesce(NEW.full_screen, 0));
END;`;

// Fixtures
export const run = (d: Database, sql: string) => d.exec(sql);
export const count = (d: Database, sql: string) => (d.query(sql).get() as { n: number }).n;
export const throwsMsg = (fn: () => unknown, part: string) => {
  try {
    fn();
    return false;
  } catch (e) {
    return String(e).toLowerCase().includes(part.toLowerCase());
  }
};
export const refuses = (d: Database, sql: string) => {
  try {
    d.exec(sql);
    return false;
  } catch {
    return true;
  }
};
export function seed(d: Database, nQuestions: number) {
  run(d, "INSERT INTO subjects(id, name) VALUES ('sb_1', 'Subject')");
  run(d, "INSERT INTO topics(id, subject_id, name) VALUES ('tp_1', 'sb_1', 'Topic')");
  const q =
    d.prepare(`INSERT INTO questions(id, type, topic_id, marks, difficulty, stem, content_hash, created_at, updated_at)
                       VALUES (?, 'mcq', 'tp_1', 1, 'easy', ?, ?, 0, 0)`);
  const mcq = d.prepare(`INSERT INTO question_mcq(question_id, options, correct) VALUES (?, '["a","b","c","d"]', 0)`);
  for (let i = 0; i < nQuestions; i++) {
    q.run(`q_${i}`, `word${i} common stem`, `h${i}`);
    mcq.run(`q_${i}`);
  }
}
// IST midnight of a date, in Unix ms (+ an offset in hours).
export const at = (date: string, hours = 12) => Date.parse(`${date}T00:00:00+05:30`) + hours * 3_600_000;

// lib/db: the same code the worker runs, over bun:sqlite instead of SQLite WASM.
export function bunSql(d: Database): Sql {
  return {
    all: <T>(q: string, p: Bind = []) => d.query(q).all(...(p as never[])) as T[],
    get: <T>(q: string, p: Bind = []) => (d.query(q).get(...(p as never[])) ?? undefined) as T | undefined,
    // changes(), as the worker reports it: bun's own count also includes rows written by triggers
    run: (q: string, p: Bind = []) => {
      d.query(q).run(...(p as never[]));
      return (d.query("SELECT changes() AS n").get() as { n: number }).n;
    },
    exec: (s: string) => void d.exec(s),
  };
}
