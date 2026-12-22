// check.ts section: when a plan day's question counts as done (docs/PLANS.md §2). Run: bun run check
import { Database } from "bun:sqlite";
import { addDays, todayIST, type IsoDate } from "@/lib/dates";
import { migrate } from "@/lib/db/migrate";
import { QUERIES } from "@/lib/db/queries";
import type { AnswerOutcome } from "@/types/tables";
import { MIGRATIONS, at, bunSql, count, freshDb, ok, run, schema, seed } from "@/scripts/checks/helpers";

const ticks = (d: Database) =>
  (
    d.query("SELECT day_id || ':' || question_id AS k FROM plan_question_ticks ORDER BY day_id, question_id").all() as {
      k: string;
    }[]
  )
    .map((r) => r.k)
    .join();

console.log("plan days: only a day's own practice page ticks it");
{
  const d = freshDb();
  const s = bunSql(d);
  seed(d, 3);
  const today = todayIST();
  const past = addDays(today, -2);
  const future = addDays(today, 3);
  run(
    d,
    `INSERT INTO plans(id, name, starts_on, ends_on, is_active, created_at, updated_at)
       VALUES ('pl_1', 'P', '${past}', '${future}', 1, 0, 0);
     INSERT INTO plan_days(id, plan_id, on_date) VALUES (1, 'pl_1', '${past}'), (2, 'pl_1', '${today}'), (3, 'pl_1', '${future}');
     INSERT INTO plan_day_questions (day_id, question_id, position) VALUES (1, 'q_0', 1), (2, 'q_0', 1), (3, 'q_0', 1), (3, 'q_1', 2), (3, 'q_2', 3);`,
  );
  const record = (questionId: string, outcome: AnswerOutcome, day?: IsoDate) =>
    QUERIES["question.record"].run(s, { answers: [{ questionId, outcome, timeMs: 1 }], day });
  const page = (date: IsoDate) =>
    QUERIES["question.day"].run(s, { date, today }).items.map((i) => i.lastOutcome ?? i.latest ?? "-");
  const card = (date: IsoDate) => QUERIES["dashboard.day"].run(s, { date, today })!.questions;

  record("q_0", "correct");
  ok(ticks(d) === "", "an answer from the Practice tab ticks no day, past, today or future");
  ok(page(today).join() === "-", "…and the day's page still shows the question as to do");
  record("q_0", "skipped", future);
  ok(ticks(d) === "", "a skip on the day's page ticks nothing");
  record("q_0", "incorrect", future);
  ok(ticks(d) === "3:q_0", "answering on a future day's page ticks that day, and no other day with the question");
  record("q_0", "correct", past);
  ok(ticks(d) === "1:q_0,3:q_0", "answering on a past day's page ticks that day");
  record("q_0", "correct", past);
  ok(ticks(d) === "1:q_0,3:q_0", "answering it again changes no tick");
  record("q_1", "correct", future);
  record("q_1", "skipped");
  ok(
    page(future).join() === "correct,correct,-" && card(future).answered === 2 && card(future).total === 3,
    "the day's page and its card count the same questions, even after a later skip elsewhere",
  );
  ok(
    count(d, "SELECT questions_done AS n FROM plan_day_progress WHERE day_id = 3") === 2,
    "…and so does the day's progress",
  );
}

console.log("plan days: upgrading version 1 ticks what was answered the day before");
{
  const d = new Database(":memory:");
  d.exec("PRAGMA foreign_keys = ON;");
  const s = bunSql(d);
  migrate(s, schema, []);
  seed(d, 5);
  run(
    d,
    `INSERT INTO plans(id, name, starts_on, ends_on, is_active, created_at, updated_at)
       VALUES ('pl_1', 'P', '2026-01-01', '2026-01-31', 1, 0, 0);
     INSERT INTO plan_days(id, plan_id, on_date) VALUES (1, 'pl_1', '2026-01-05'), (2, 'pl_1', '2026-01-06'), (3, 'pl_1', '2026-01-20');
     INSERT INTO plan_day_questions (day_id, question_id, position) VALUES (1, 'q_3', 1), (2, 'q_0', 1), (2, 'q_1', 2), (2, 'q_2', 3), (2, 'q_3', 4), (3, 'q_0', 1);
     INSERT INTO question_answers(question_id, recorded_at, outcome) VALUES
       ('q_0', ${at("2026-01-05", 1)}, 'incorrect'), ('q_0', ${at("2026-01-05", 23.9)}, 'correct'),
       ('q_1', ${at("2026-01-02")}, 'correct'), ('q_2', ${at("2026-01-05")}, 'skipped'), ('q_3', ${at("2026-01-05")}, 'correct');`,
  );
  ok(ticks(d) === "1:q_3", "setup: version 1 ticked only the day itself");
  // the export reads every table of today; stand in for the table version 1 lacks (empty, so not in the file) and
  // the column study-context.json reads (all null, so the rows restore the same)
  d.exec(
    "BEGIN; CREATE TABLE plan_day_revisits (day_id INTEGER, revisit_on TEXT, chosen_at INTEGER); ALTER TABLE questions ADD COLUMN suspended_at INTEGER; CREATE TABLE day_routines (on_date TEXT, routine TEXT, saved_at INTEGER); CREATE TABLE day_routine_ticks (on_date TEXT, step TEXT, done_at INTEGER); CREATE TABLE question_revisits (plan_id TEXT, question_id TEXT, revisit_on TEXT, chosen_at INTEGER); CREATE TABLE plan_day_pending (day_id INTEGER, question_id TEXT, position REAL);",
  );
  const old = QUERIES["backup.export"].run(s, undefined as never).text;
  d.exec("ROLLBACK");
  migrate(s, schema, MIGRATIONS);
  ok(
    ticks(d) === "1:q_3,2:q_0",
    "answered the day before is ticked; older answers, skips, later revision and a question the day before had too are not",
  );
  ok(
    count(
      d,
      "SELECT (a.outcome = 'correct') AS n FROM plan_question_ticks k JOIN question_answers a ON a.id = k.answer_id WHERE k.day_id = 2",
    ) === 1 && count(d, "SELECT questions_done AS n FROM plan_day_progress WHERE day_id = 2") === 1,
    "…with the latest answer, and the day's progress follows",
  );
  const b = freshDb();
  const r = QUERIES["backup.import"].run(bunSql(b), { text: old });
  ok(r.ok && ticks(b) === "1:q_3,2:q_0", "a version-1 backup still restores, with the same ticks added");
}
