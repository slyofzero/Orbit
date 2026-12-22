// Dev-only queries for /dev/db and the Practice tabs' DEV buttons (they refuse to run in production).
// Named queries (docs/STORAGE.md §2); how to write one: lib/db/queries/index.ts.
// The "add a sample" buttons import a small question file (lib/samplePacks.ts) through pack.import, exactly like an
// uploaded file, so each sample is a real pack (listed in Manage pack → Upload, removable there).

import { addAnswer, addDay, addTask, insertRow, linkQuestion, newId, unlinkDay } from "@/lib/db/queries/rows";
import { read, write } from "@/lib/db/queries/core";

import { decode } from "@/lib/db/codec";

import { TABLES, type Sql } from "@/lib/db/sql";

import { packQueries } from "@/lib/db/queries/pack";

import { sampleFile, sampleFileName, type SampleKind } from "@/lib/samplePacks";

import type { AnswerOutcome, QuestionMcqRow, QuestionRow } from "@/types/tables";

import { addDays, weekday, type IsoDate } from "@/lib/dates";

/** Dev-only queries refuse to run in a production build. */
function devOnly() {
  if (process.env.NODE_ENV === "production") throw new Error("This is a dev-only query.");
}

const IMPORT = packQueries["pack.import"];

/** Imports the next sample of a kind through pack.import and returns the new pack's id. The number is the first
 *  one whose question isn't in the bank yet, so the importer never skips it as already there. */
function importSample(sql: Sql, kind: SampleKind): string {
  let n = sql.get<{ n: number }>("SELECT count(*) + 1 AS n FROM v_banks")!.n;
  const firstText = (k: number) => sampleFile(kind, k).questions[0].text;
  while (sql.get("SELECT 1 FROM v_questions WHERE stem = ? AND retired_at IS NULL LIMIT 1", [firstText(n)])) n++;
  const r = IMPORT.run(sql, {
    text: JSON.stringify(sampleFile(kind, n), null, 2),
    fileName: sampleFileName(kind, n),
    fileHash: null,
  });
  if (!r.ok) throw new Error(`The sample ${kind} didn't import: ${r.errors[0]}`);
  return r.packId;
}

export const devQueries = {
  /** Adds one sample practice MCQ (a one-question pack). Returns the question's id. */
  "dev.addSampleQuestion": write(IMPORT.tables, (sql) => {
    devOnly();
    const pack = importSample(sql, "question");
    return sql.get<{ id: string }>("SELECT id FROM v_questions WHERE bank_id = ? LIMIT 1", [pack])!.id;
  }),

  /** Adds one sample code question (a one-question pack; shows in the Programming tab). Returns its id. */
  "dev.addSampleCode": write(IMPORT.tables, (sql) => {
    devOnly();
    const pack = importSample(sql, "code");
    return sql.get<{ id: string }>("SELECT id FROM v_questions WHERE bank_id = ? LIMIT 1", [pack])!.id;
  }),

  /** Adds one sample mock (a pack with a 30-minute full-screen mock of three mock-only MCQs; shows in the Mocks
   *  tab). Returns the mock's id. */
  "dev.addSampleMock": write(IMPORT.tables, (sql) => {
    devOnly();
    const pack = importSample(sql, "mock");
    return sql.get<{ id: string }>("SELECT id FROM v_mocks WHERE bank_id = ? LIMIT 1", [pack])!.id;
  }),

  "dev.answerRandom": write(["question_answers"], (sql) => {
    devOnly();
    const q = sql.get<{ id: string }>("SELECT id FROM v_questions WHERE retired_at IS NULL ORDER BY random() LIMIT 1");
    if (!q) return null;
    const outcomes: AnswerOutcome[] = ["correct", "incorrect", "skipped"];
    const outcome = outcomes[Math.floor(Math.random() * 3)];
    addAnswer(sql, {
      question_id: q.id,
      recorded_at: Date.now(),
      outcome,
      time_ms: Math.floor(Math.random() * 90_000),
    });
    return { question_id: q.id, outcome };
  }),

  /** The newest question with its MCQ row, decoded (options come back as an array). */
  "dev.latestQuestion": read(
    ["questions", "question_suspensions", "question_bookmarks", "question_mcq", "question_stats"],
    (sql) => {
      devOnly();
      const row = sql.get("SELECT * FROM v_questions ORDER BY created_at DESC LIMIT 1");
      if (!row) return null;
      const question = decode<QuestionRow>("questions", row);
      const mcqRow = sql.get("SELECT * FROM question_mcq WHERE question_id = ?", [question.id]);
      const stats = sql.get<{ visited: number; correct: number; incorrect: number }>(
        "SELECT visited, correct, incorrect FROM question_stats WHERE question_id = ?",
        [question.id],
      );
      return { question, mcq: mcqRow ? decode<QuestionMcqRow>("question_mcq", mcqRow) : null, stats: stats ?? null };
    },
  ),

  /** Replaces the sample plan: 92 days around `today` (Sundays off), 4 milestones, some past days ticked. */
  "dev.samplePlan": write(
    ["plans", "plan_days", "plan_day_kinds", "tasks", "practice_sets", "task_ticks", "milestones"],
    (sql, p: { today: IsoDate }) => {
      devOnly();
      const now = Date.now();
      const start = addDays(p.today, -12);
      sql.run("DELETE FROM plans WHERE id = 'pl_sample'");
      sql.run("UPDATE plans SET is_active = 0 WHERE app_id = 'exam'");
      sql.run(
        `INSERT INTO plans (id, app_id, name, starts_on, ends_on, is_active, created_at, updated_at)
         VALUES ('pl_sample', 'exam', 'Sample plan', ?, ?, 1, ?, ?)`,
        [start, addDays(start, 91), now, now],
      );
      const kinds = ["study", "study", "light", "study", "crunch", "mock"] as const;
      for (let i = 0; i < 92; i++) {
        const date = addDays(start, i);
        if (weekday(date) === 6) continue; // Sunday off
        const id = addDay(sql, "pl_sample", date, {
          title: `Sample topic ${(i % 7) + 1}`,
          kind: kinds[i % kinds.length],
          hours: 3,
        });
        for (let k = 0; k < 4; k++) {
          const task = addTask(sql, id, k + 1, `Task ${k + 1}`, now);
          // past days: most finished, every 4th missed; today: the first task
          const done = date < p.today ? i % 4 !== 1 || k === 0 : date === p.today && k === 0;
          if (done) sql.run("INSERT INTO task_ticks (task_id, done_at) VALUES (?, ?)", [task, now]);
        }
      }
      const milestones = (
        [
          ["Quiz 1", -5],
          ["Quiz 2", 15],
          ["End Term", 51],
          ["Final", 79],
        ] as const
      ).map(([name, offset]) => ({ name, short: null, date: addDays(p.today, offset), note: null }));
      for (const m of milestones)
        insertRow(sql, "milestones", { id: newId("ms"), plan_id: "pl_sample", name: m.name, on_date: m.date });
      // kept like a plan file's own, so "Reset milestones" works on the sample plan too
      sql.run("UPDATE plans SET original_milestones = ? WHERE id = 'pl_sample'", [JSON.stringify(milestones)]);
      return true;
    },
  ),

  /** Links the bank's practice questions to the active plan's days so linking and the Planner's Pending tab can be
   *  tried: 3 questions on each of the next 10 planned days from tomorrow, and 4 on each of the 3 planned days up to
   *  today (past days, which the app itself would refuse to link). Unanswered, so the past ones show as pending.
   *  Replaces those days' links. Returns how many links it wrote (0 = no plan or no questions). */
  "dev.linkSample": write(
    ["tasks", "practice_sets", "practice_set_questions", "plans"],
    (sql, p: { today: IsoDate }): { days: number; links: number } => {
      devOnly();
      const plan = sql.get<{ id: string }>("SELECT id FROM v_active_plan");
      const ids = sql
        .all<{
          id: string;
        }>(
          "SELECT id FROM v_questions WHERE pool = 'practice' AND retired_at IS NULL ORDER BY created_at, seq LIMIT 500",
        )
        .map((q) => q.id);
      if (!plan || !ids.length) return { days: 0, links: 0 };
      const past = sql.all<{ id: string }>(
        "SELECT id FROM v_days WHERE plan_id = ? AND on_date <= ? ORDER BY on_date DESC LIMIT 3",
        [plan.id, p.today],
      );
      const future = sql.all<{ id: string }>(
        "SELECT id FROM v_days WHERE plan_id = ? AND on_date > ? ORDER BY on_date LIMIT 10",
        [plan.id, p.today],
      );
      let links = 0;
      let at = 0;
      const give = (days: { id: string }[], n: number) => {
        for (const day of days) {
          unlinkDay(sql, day.id);
          for (const q of new Set(Array.from({ length: n }, () => ids[at++ % ids.length]))) {
            linkQuestion(sql, day.id, q, ++links, null);
          }
        }
      };
      give(future, 3);
      give(past, 4);
      return { days: past.length + future.length, links };
    },
  ),

  /** Deletes ALL data in this profile. Dev only. */
  "dev.clearAll": write(TABLES, (sql) => {
    devOnly();
    // Parents of cascades first, so nothing is blocked by a foreign key.
    for (const t of [
      "restore_points",
      "restore_images",
      "plans",
      "question_answers",
      "mock_attempts",
      "tasks",
      "items",
      "questions",
      "topic_ratings",
      "topics",
      "subjects",
      "tags",
      "files",
      "settings",
      "app_setups",
    ])
      sql.run(`DELETE FROM ${t}`);
    return true;
  }),
};
