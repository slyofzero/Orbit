// check.ts section: suspended questions (docs/STATS.md §6). Run: bun run check
import { Database } from "bun:sqlite";
import { todayIST } from "@/lib/dates";
import { migrate } from "@/lib/db/migrate";
import { QUERIES } from "@/lib/db/queries";
import { paletteState, startIndex } from "@/lib/session";
import { SUSPEND_REASONS, isSuspendReason, suspendLabel, type SuspendReason } from "@/lib/suspend";
import { MIGRATIONS, bunSql, count, freshDb, ok, refuses, run, schema, seed } from "@/scripts/checks/helpers";

console.log("suspended questions");
{
  ok(
    suspendLabel("out_of_syllabus") === "Out of syllabus" && suspendLabel("from_the_future") === "Other",
    "a reason reads in words; an unknown one as Other",
  );
  ok(
    SUSPEND_REASONS.every((r) => isSuspendReason(r.value)) && !isSuspendReason("") && !isSuspendReason(null),
    "only the listed reasons are accepted",
  );

  const item = (suspended_at: number | null, latest: "correct" | null = null, lastAt: number | null = null) => ({
    latest,
    lastAt,
    question: { suspended_at },
  });
  ok(
    startIndex([item(1), item(null, "correct"), item(null)]) === 2 &&
      startIndex([item(1, "correct", 9), item(null, "correct", 5)]) === 1 &&
      startIndex([item(1), item(null, "correct")]) === 1 &&
      startIndex([item(1)]) === 0,
    "a sitting never opens on a suspended question, unless there is nothing else",
  );
  ok(paletteState("correct", true, true) === "suspended", "the palette shows it as suspended, answered or not");

  const d = freshDb();
  const s = bunSql(d);
  seed(d, 5);
  run(
    d,
    `INSERT INTO questions(id, type, topic_id, marks, difficulty, stem, content_hash, created_at, updated_at)
       VALUES ('q_code', 'code', 'tp_1', 1, 'easy', 'c', 'hc', 0, 0), ('q_code2', 'code', 'tp_1', 1, 'easy', 'c2', 'hc2', 0, 0);
     INSERT INTO question_code VALUES ('q_code', NULL), ('q_code2', NULL);`,
  );
  QUERIES["manage.suspendQuestion"].run(s, { id: "q_code", reason: "other" });
  const code = QUERIES["question.code"].run(s, { id: "q_code2" });
  ok(
    code.index === 1 &&
      code.prev === "q_code" &&
      QUERIES["practice.programming"]
        .run(s, undefined as never)
        .questions.map((q) => q.suspended)
        .join() === "true,false" &&
      QUERIES["practice.counts"].run(s, undefined as never).programming === 1,
    "Programming lists it in its place and doesn't count it",
  );
  run(d, "DELETE FROM questions WHERE type = 'code'");

  const [day, next] = ["2026-12-01", "2026-12-20"];
  run(
    d,
    `INSERT INTO plans(id, name, starts_on, ends_on, is_active, created_at, updated_at)
       VALUES ('pl_1', 'P', '${day}', '2026-12-31', 1, 0, 0);
     INSERT INTO plan_days(id, plan_id, on_date) VALUES (1, 'pl_1', '${day}'), (2, 'pl_1', '${next}');
     INSERT INTO plan_day_questions (day_id, question_id, position) VALUES (1, 'q_0', 1), (1, 'q_1', 2), (1, 'q_2', 3), (2, 'q_1', 1);
     INSERT INTO mocks(id, name, minutes, created_at, updated_at) VALUES ('mk_1', 'M', 60, 0, 0);
     INSERT INTO mock_sections(id, mock_id, name, position) VALUES (1, 'mk_1', 'A', 1);
     UPDATE questions SET pool = 'mock' WHERE id = 'q_4';
     INSERT INTO mock_items VALUES (1, 'q_1', 1), (1, 'q_3', 2), (1, 'q_4', 3);`,
  );
  for (const [questionId, outcome] of [
    ["q_0", "correct"],
    ["q_1", "incorrect"],
  ] as const)
    QUERIES["question.record"].run(s, { answers: [{ questionId, outcome, timeMs: 1 }], day });

  const suspend = (id: string, reason: string = "out_of_syllabus") =>
    QUERIES["manage.suspendQuestion"].run(s, { id, reason: reason as SuspendReason });
  const restore = (id: string) => QUERIES["manage.restoreQuestion"].run(s, { id });
  const progress = () =>
    (
      d.query("SELECT questions_done AS a, questions_total AS b FROM plan_day_progress ORDER BY day_id").all() as {
        a: number;
        b: number;
      }[]
    )
      .map((r) => `${r.a}/${r.b}`)
      .join();
  const links = () =>
    JSON.stringify([
      d.query("SELECT * FROM plan_day_questions ORDER BY day_id, question_id").all(),
      d.query("SELECT * FROM plan_question_ticks ORDER BY day_id, question_id").all(),
    ]);
  const topic = () =>
    QUERIES["question.topic"]
      .run(s, { topicId: "tp_1" })
      .items.map((x) => x.question.id)
      .join();
  const onDay = () =>
    QUERIES["question.day"]
      .run(s, { date: day, today: day })
      .items.map((x) => x.question.id)
      .join();
  const due = () => QUERIES["mistakes.due"].run(s, { today: "2026-12-31" });
  const stats = () => QUERIES["stats.summary"].run(s, { today: next }).totals;
  const intro = () => {
    const m = QUERIES["mock.intro"].run(s, { mockId: "mk_1" });
    return `${m.questions}:${m.marks}`;
  };
  const card = () => {
    const m = QUERIES["practice.mocks"].run(s, undefined as never).mocks[0];
    return `${m.questions}:${m.marks}`;
  };
  const bank = (b: "practice" | "mock" | "suspended") =>
    QUERIES["manage.questions"]
      .run(s, { search: "", bank: b, mockId: null, topicId: null, limit: 20, offset: 0 })
      .rows.map((r) => r.id)
      .join();
  const before = links();
  ok(progress() === "2/3,0/1" && due() === 1 && stats().mistakes === 1, "setup: a ticked mistake on two plan days");

  ok(
    !suspend("q_1", "because").ok && !suspend("q_nope").ok && links() === before,
    "no real reason or question: refused",
  );
  const since = Date.now() - 1;
  ok(
    suspend("q_1").ok && topic() === "q_0,q_1,q_2,q_3" && onDay() === "q_0,q_1,q_2",
    "a suspended question keeps its place in its topic's and its day's sitting",
  );
  const sitting = (from: number, due: boolean) =>
    QUERIES["mistakes.sitting"]
      .run(s, { date: due ? "2026-12-31" : day, since: from, due })
      .items.map((x) => x.question.id)
      .join();
  ok(sitting(since, false) === "q_1" && sitting(since, true) === "q_1", "…and in a mistakes sitting already open");
  ok(sitting(Date.now() + 1, false) === "" && sitting(Date.now() + 1, true) === "", "…but not in a new one");
  ok(
    QUERIES["question.record"].run(s, { answers: [{ questionId: "q_1", outcome: "correct", timeMs: 1 }], day }) === 0,
    "nothing is stored for it",
  );
  ok(progress() === "1/2,0/0", "its plan days don't count it");
  ok(due() === 0 && stats().mistakes === 0, "…nor does the Mistake log");
  const week = () => QUERIES["dashboard.week"].run(s, { today: todayIST() })[todayIST()]?.questions ?? 0;
  const answered = () => QUERIES["dashboard.standing"].run(s, { today: next }).answered;
  ok(
    stats().incorrect === 0 && stats().shown === 1 && stats().total === 3 && week() === 1 && answered() === 1,
    "its past answers are in no statistic",
  );
  ok(count(d, "SELECT count(*) AS n FROM question_answers") === 2, "…but they are kept");
  ok(
    bank("practice") === "q_0,q_2,q_3" &&
      bank("suspended") === "q_1" &&
      QUERIES["manage.overview"].run(s, undefined as never).counts.suspended === 1,
    "Manage pack lists it under Suspended only",
  );
  ok(
    suspend("q_1", "irrelevant").ok &&
      QUERIES["manage.question"].run(s, { id: "q_1" })?.question.suspend_reason === "irrelevant",
    "suspending again only changes the reason",
  );

  ok(intro() === "2:2" && card() === "2:2", "a mock leaves it out of its counts");
  suspend("q_4");
  ok(bank("mock") === "" && intro() === "1:1", "a mock-only question can be suspended too");
  const attemptId = QUERIES["mock.start"].run(s, { mockId: "mk_1" });
  ok(
    QUERIES["mock.attempt"]
      .run(s, { attemptId })
      .items.map((x) => x.question.id)
      .join() === "q_3",
    "a new attempt leaves suspended questions out",
  );
  const managed = QUERIES["manage.mock"].run(s, { id: "mk_1" })!;
  ok(
    managed.questions === 1 &&
      managed.suspended === 2 &&
      managed.sections[0].questions.length === 3 &&
      QUERIES["manage.mocks"].run(s, undefined as never)[0].sections[0].questions === 1,
    "Manage pack still shows them in the mock, in their place",
  );
  const built = QUERIES["mock.build"].run(s, { kind: "topic", topicId: "tp_1" })!;
  ok(
    count(
      d,
      `SELECT count(*) AS n FROM mock_items i JOIN mock_sections ms ON ms.id = i.section_id
       WHERE ms.mock_id = '${built}' AND i.question_id IN ('q_1', 'q_4')`,
    ) === 0,
    "short tests don't draw them",
  );

  ok(
    QUERIES["plan.findQuestions"]
      .run(s, { search: "", ids: ["q_1", "q_2"] })
      .map((q) => q.id)
      .join() === "q_2",
    "it can't be linked to a day",
  );

  // a backup keeps the suspension, and bringing it back works there too
  const b = freshDb();
  const text = QUERIES["backup.export"].run(s, undefined as never).text;
  ok(QUERIES["backup.import"].run(bunSql(b), { text }).ok, "a backup with suspended questions restores");
  QUERIES["manage.restoreQuestion"].run(bunSql(b), { id: "q_1" });
  ok(
    count(b, "SELECT count(*) AS n FROM plan_day_questions WHERE question_id = 'q_1'") === 2 &&
      count(b, "SELECT count(*) AS n FROM questions WHERE suspended_at IS NOT NULL") === 1,
    "…and one brought back there returns to its plan days",
  );

  ok(restore("q_1").ok && links() === before && progress() === "2/3,0/1", "Bring back: same days, places and ticks");
  ok(topic() === "q_0,q_1,q_2,q_3" && due() === 1 && bank("suspended") === "q_4", "…and back everywhere else");
  ok(stats().incorrect === 1 && week() === 2 && answered() === 2, "…its answers count again");
  ok(restore("q_1").ok && links() === before, "bringing back a question that isn't suspended changes nothing");

  // what went missing in the meantime is skipped
  suspend("q_1");
  run(d, "DELETE FROM plan_days WHERE id = 2");
  run(d, "INSERT INTO plan_days(id, plan_id, on_date) VALUES (2, 'pl_1', '2026-12-25')"); // the same id, another day
  run(d, "DELETE FROM question_answers WHERE question_id = 'q_1'");
  ok(
    restore("q_1").ok && progress() === "1/3,0/0",
    "a day deleted since is skipped (not mixed up with a new one), and so is a tick whose answer is gone",
  );

  const file = JSON.stringify({
    format: "orbit-plan",
    version: 1,
    name: "New",
    days: [{ date: next, title: "T", tasks: ["t"], questions: ["q_1", "q_2"] }],
  });
  suspend("q_2");
  const r = QUERIES["plan.import"].run(s, { text: file } as never) as {
    ok: boolean;
    links?: number;
    warnings: string[];
  };
  ok(
    r.ok && r.links === 1 && r.warnings.some((w) => w.includes("suspended")),
    "a plan file can't link it; a warning says so",
  );
  ok(refuses(d, "UPDATE questions SET suspended_at = 1 WHERE id = 'q_0'"), "suspended without a reason is refused");
}
{
  // upgrading a version-5 database, and restoring a version-5 backup
  const d = new Database(":memory:");
  d.exec("PRAGMA foreign_keys = ON;");
  migrate(
    bunSql(d),
    schema,
    MIGRATIONS.filter((m) => m.version <= 5),
  );
  seed(d, 3);
  // study-context.json reads suspended_at: stand in for it while exporting, then take it out of the rows, so the file
  // is what version 5 wrote
  d.exec(
    "BEGIN; ALTER TABLE questions ADD COLUMN suspended_at INTEGER; CREATE TABLE day_routines (on_date TEXT, routine TEXT, saved_at INTEGER); CREATE TABLE day_routine_ticks (on_date TEXT, step TEXT, done_at INTEGER); CREATE TABLE question_revisits (plan_id TEXT, question_id TEXT, revisit_on TEXT, chosen_at INTEGER); CREATE TABLE plan_day_pending (day_id INTEGER, question_id TEXT, position REAL);",
  );
  const file = JSON.parse(QUERIES["backup.export"].run(bunSql(d), undefined as never).text);
  d.exec("ROLLBACK");
  for (const row of file.tables.questions) delete row.suspended_at;
  migrate(bunSql(d), schema, MIGRATIONS);
  const live = (x: Database) => count(x, "SELECT count(*) AS n FROM questions WHERE suspended_at IS NULL");
  ok(live(d) === 3, "upgrading version 5 suspends nothing");
  const b = freshDb();
  ok(
    file.schema_version === 5 &&
      QUERIES["backup.import"].run(bunSql(b), { text: JSON.stringify(file) }).ok &&
      live(b) === 3,
    "a version-5 backup restores",
  );
}
