// check.ts section: platform (db/platform/: the shared core and the exam app, not used by the app yet).
// Run: bun run check
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { transaction } from "@/lib/db/sql";
import { ROUTINES_FORMAT, ROUTINES_VERSION, type RoutinesFile } from "@/lib/export/routines";
import { compareData, COMPARISONS } from "@/lib/platform/compareData";
import { stableId } from "@/lib/platform/ids";
import { UNNAMED_SET } from "@/lib/db/queries/rows";
import { moveData } from "@/lib/platform/moveData";
import { at, bunSql, count, oldDb, ok, freshDb, refuses, run, seed, throwsMsg } from "@/scripts/checks/helpers";

const PROGRESS = "plan_id, on_date, tasks_total, tasks_done, steps_total, steps_done, done_at";
type Db = ReturnType<typeof freshDb>;
const cachesRight = (d: Db) =>
  JSON.stringify(d.query(`SELECT ${PROGRESS} FROM plan_day_progress ORDER BY 1, 2`).all()) ===
    JSON.stringify(d.query(`SELECT ${PROGRESS} FROM v_plan_day_progress ORDER BY 1, 2`).all()) &&
  JSON.stringify(d.query("SELECT * FROM task_steps ORDER BY 1").all()) ===
    JSON.stringify(d.query("SELECT * FROM v_practice_set_steps ORDER BY 1").all());

console.log("platform: tables and types");
{
  const d = freshDb();
  const typed = new Set<string>();
  for (const file of ["core.ts", "exam.ts", "courses.ts"]) {
    const src = readFileSync(join(import.meta.dir, "..", "..", "types", "platform", file), "utf8");
    const wrong: string[] = [];
    for (const m of src.matchAll(/^\/\/ Table `(\w+)`[\s\S]*?export interface \w+ \{([\s\S]*?)\n\}/gm)) {
      const ts = [...m[2].matchAll(/^ {2}(\w+):/gm)].map((c) => c[1]).sort();
      const sql = (d.query(`SELECT name FROM pragma_table_xinfo('${m[1]}')`).all() as { name: string }[])
        .map((c) => c.name)
        // a course's name is in its `items` row, and reads put it back (lib/db/queries/courses.ts)
        .concat(m[1] === "courses" || m[1] === "course_items" ? ["name"] : [])
        .sort();
      if (JSON.stringify(ts) !== JSON.stringify(sql)) wrong.push(m[1]);
      typed.add(m[1]);
    }
    ok(!wrong.length, `${file}: SQL columns = TS types${wrong.length ? ` (not: ${wrong.join(", ")})` : ""}`);
  }
  // The tables that are the same as today's keep today's type (re-exported), so their columns must be the same too.
  const old = oldDb();
  const tables = (
    d.query("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'questions_fts%'").all() as {
      name: string;
    }[]
  ).map((t) => t.name);
  const cols = (db: Db, t: string) =>
    JSON.stringify(db.query(`SELECT name, type, "notnull", pk FROM pragma_table_xinfo('${t}') ORDER BY name`).all());
  const drifted = tables.filter((t) => !typed.has(t) && cols(d, t) !== cols(old, t));
  ok(!drifted.length, `every other table is exactly today's${drifted.length ? ` (not: ${drifted.join(", ")})` : ""}`);
  const core = readFileSync(join(import.meta.dir, "..", "..", "db", "platform", "core.sql"), "utf8");
  ok(!/REFERENCES (questions|mocks|practice_sets|topics)\b/.test(core), "the core names no app's table");
}

console.log("platform: any app can use the core");
{
  const d = freshDb();
  run(
    d,
    `INSERT INTO apps(id, name, position) VALUES ('notes', 'Notes', 2);
     INSERT INTO item_kinds VALUES ('notes', 'paper', 'Paper');
     INSERT INTO items(id, app_id, kind, name, created_at, updated_at) VALUES ('it_1', 'notes', 'paper', 'A paper', 0, 0);
     INSERT INTO items(id, app_id, kind, name, created_at, updated_at) VALUES ('it_2', 'exam', 'mock', 'A mock', 0, 0);
     INSERT INTO files(hash, mime, size, added_at, bytes) VALUES ('h1', 'application/pdf', 3, 0, x'010203');
     INSERT INTO item_files(item_id, hash, name) VALUES ('it_1', 'h1', 'paper.pdf');
     INSERT INTO item_links VALUES ('it_1', 'it_2', 0);
     INSERT INTO tasks(id, app_id, on_date, body, item_id, created_at, updated_at)
       VALUES ('tk_1', 'notes', '2026-01-02', 'Read it', 'it_1', 0, 0), ('tk_2', 'notes', NULL, 'Some day', NULL, 0, 0)`,
  );
  ok(
    count(d, "SELECT count(*) AS n FROM v_tasks") === 2,
    "a paper with its PDF, a task without a plan, one with no date",
  );
  ok(refuses(d, "INSERT INTO item_links VALUES ('it_2', 'it_1', 0)"), "two items are linked once, whichever side");
  ok(refuses(d, "UPDATE items SET kind = 'bank' WHERE id = 'it_2'"), "an item's kind can't change");
  ok(
    refuses(d, "INSERT INTO mocks(id, minutes) VALUES ('it_1', 60)"),
    "a mock's details on another app's item: refused",
  );
  ok(
    refuses(
      d,
      "INSERT INTO items(id, app_id, kind, name, created_at, updated_at) VALUES ('x', 'notes', 'mock', 'N', 0, 0)",
    ),
    "a kind the app doesn't have is refused",
  );
  const plan = (id: string, app: string) =>
    `INSERT INTO plans(id, app_id, name, starts_on, ends_on, is_active, created_at, updated_at)
     VALUES ('${id}', '${app}', 'P', '2026-01-01', '2026-01-31', 1, 0, 0)`;
  ok(!refuses(d, plan("pl_e", "exam")) && !refuses(d, plan("pl_n", "notes")), "two apps each have an active plan");
  ok(refuses(d, plan("pl_f", "exam")), "one app can't have two");
  ok(refuses(d, "UPDATE tasks SET plan_id = 'pl_n' WHERE id = 'tk_1'"), "a plan's task needs a day the plan has");
}

console.log("platform: moving today's database");
{
  const old = oldDb();
  seed(old, 12);
  run(
    old,
    `INSERT INTO packs VALUES ('pk_1', 'Pack', 'a.json', 'hash', 5, 6);
     UPDATE questions SET pack_id = 'pk_1' WHERE id <> 'q_9';
     INSERT INTO tags(id, name) VALUES (1, 'Trap'), (7, 'other');
     INSERT INTO question_tags VALUES ('q_0', 1), ('q_0', 7), ('q_1', 7);
     INSERT INTO images VALUES ('h1', 'image/png', 2, 3, 9, x'89504e47');
     INSERT INTO question_images VALUES ('q_2', 'h1');
     INSERT INTO topic_ratings VALUES ('tp_1', 'shaky', 4);
     INSERT INTO settings VALUES ('name', 'Someone', 1);
     INSERT INTO mocks(id, pack_id, name, minutes, position, created_at, updated_at) VALUES ('mk_1', 'pk_1', 'M', 60, 3, 1, 2);
     INSERT INTO mock_sections VALUES (1, 'mk_1', 'A', 1, NULL), (2, 'mk_1', 'B', 2, 30);
     INSERT INTO mock_items VALUES (1, 'q_0', 1), (2, 'q_1', 1);
     INSERT INTO mock_attempts(id, mock_id, sections, minutes, started_at) VALUES ('at_1', 'mk_1', '[{"name":"A"}]', 60, 0);
     UPDATE mock_attempts SET status = 'submitted', ended_at = 5, score = 1, max_score = 2;
     INSERT INTO mock_attempt_items(attempt_id, question_id, section, position, choice) VALUES ('at_1', 'q_0', 0, 0, '[1]');
     INSERT INTO question_answers(id, question_id, recorded_at, outcome, attempt_id) VALUES (1, 'q_0', 5, 'correct', 'at_1');
     INSERT INTO question_answers(id, question_id, recorded_at, outcome, time_ms) VALUES
       (2, 'q_3', ${at("2026-01-01")}, 'incorrect', 40), (3, 'q_4', ${at("2026-01-01", 13)}, 'correct', 50),
       (4, 'q_5', ${at("2026-01-01", 14)}, 'correct', 60);
     INSERT INTO plans(id, name, starts_on, ends_on, is_active, created_at, updated_at, original_milestones)
       VALUES ('pl_1', 'Plan', '2026-01-01', '2026-01-31', 1, 11, 12, '[]');
     INSERT INTO plan_days(id, plan_id, on_date, title, kind, hours) VALUES
       (1, 'pl_1', '2026-01-01', 'One', 'crunch', 2.5), (2, 'pl_1', '2026-01-02', NULL, 'study', NULL),
       (3, 'pl_1', '2026-01-03', NULL, 'mock', NULL);
     INSERT INTO milestones VALUES (1, 'pl_1', 'Exam', NULL, '2026-02-14', 'far');
     INSERT INTO plan_tasks VALUES (1, 1, 1, 'Read'), (2, 1, 2.5, 'Write'), (3, 2, 1, 'Rest');
     INSERT INTO plan_task_ticks VALUES (1, 100), (2, 200);
     INSERT INTO plan_day_questions VALUES (1, 'q_3', 1, NULL), (1, 'q_4', 2, 'Warm up'), (1, 'q_5', 3, 'Warm up'),
       (2, 'q_3', 1, 'Again'), (2, 'q_6', 2, 'Again');
     INSERT INTO plan_question_ticks VALUES (1, 'q_3', 2, 300), (1, 'q_4', 3, 400), (1, 'q_5', 4, 500);
     INSERT INTO plan_day_revisits VALUES (1, NULL, 8);
     INSERT INTO question_revisits VALUES ('pl_1', 'q_3', '2026-01-09', 9);
     INSERT INTO plan_day_pending VALUES (3, 'q_6', 1);
     UPDATE questions SET bookmarked_at = 7, bookmark_note = 'why' WHERE id = 'q_7';
     UPDATE questions SET suspended_at = 8, suspend_reason = 'duplicate', suspend_of = 'q_0', suspended_links =
       '[{"plan":"pl_1","date":"2026-01-01","position":4,"answer":3,"done_at":400,"group":"Warm up"},
         {"plan":"pl_1","date":"2026-01-02","position":5,"answer":99,"done_at":1},
         {"plan":"pl_1","date":"2026-01-03","position":6,"answer":null,"done_at":null}]' WHERE id = 'q_8'`,
  );
  const from = bunSql(old);
  const routines: RoutinesFile = {
    format: ROUTINES_FORMAT,
    version: ROUTINES_VERSION,
    exported_at: 0,
    about: "",
    days: [{ date: "2026-01-01", saved_at: 3, routine: { title: "Day" }, ticked: [{ step: "warm:0", done_at: 4 }] }],
  };
  const move = () => {
    const db = freshDb();
    transaction(bunSql(db), () => moveData(from, bunSql(db), routines));
    return db;
  };
  const d = move();
  const wrong = compareData(from, bunSql(d)).filter((c) => !c.same);
  ok(!wrong.length, `every table matches row by row${wrong.length ? ` (not: ${wrong.map((c) => c.what)})` : ""}`);
  const empty = COMPARISONS.filter(([, q]) => !from.get(q)).map(([what]) => what);
  ok(
    empty.join() === "question_msq,question_nat,question_str,question_code",
    `the fixture has a row for every comparison but the other question types (empty: ${empty.join(", ")})`,
  );
  ok(d.query("PRAGMA foreign_key_check").all().length === 0, "no broken links");
  ok(cachesRight(d), "the counts the triggers kept = worked out from scratch");
  const tasks = d
    .query(
      "SELECT body, steps_done || '/' || steps_total AS s, done_at FROM v_tasks WHERE on_date = '2026-01-01' ORDER BY position",
    )
    .all();
  ok(
    JSON.stringify(tasks) ===
      JSON.stringify([
        { body: "Read", s: null, done_at: 100 },
        { body: "Write", s: null, done_at: 200 },
        { body: UNNAMED_SET, s: "1/1", done_at: 300 },
        { body: "Warm up", s: "2/2", done_at: 500 },
      ]),
    "a day's questions become one task per group, after its tasks, done when its questions are",
  );
  ok(count(d, "SELECT count(*) AS n FROM day_routine_ticks") === 1, "routines come from routines.json");
  const all = "SELECT id FROM tasks UNION ALL SELECT id FROM question_answers UNION ALL SELECT id FROM tags";
  ok(JSON.stringify(move().query(all).all()) === JSON.stringify(d.query(all).all()), "moving again makes the same ids");
  ok(
    throwsMsg(() => moveData(from, bunSql(d)), "already has data"),
    "moving into a database with data is refused",
  );

  // A comparison that can't fail proves nothing: change one value of each kind and it must be noticed.
  for (const [what, sql] of [
    ["plan_day_questions and their ticks", "UPDATE practice_set_ticks SET done_at = 1 WHERE question_id = 'q_4'"],
    ["questions", "UPDATE questions SET stem = stem || '.' WHERE id = 'q_1'"],
    ["images", "UPDATE files SET bytes = x'89504e48'"],
    ["plan_tasks and their ticks", "DELETE FROM task_ticks WHERE done_at = 100"],
  ] as const) {
    const copy = move();
    run(copy, sql);
    ok(
      compareData(from, bunSql(copy)).some((c) => c.what === what && !c.same),
      `a changed row is noticed: ${what}`,
    );
  }

  console.log("platform: sets of questions");
  const set = (body: string) => (d.query("SELECT id FROM tasks WHERE body = ?").get(body) as { id: string }).id;
  const warm = set("Warm up");
  ok(refuses(d, `INSERT INTO task_ticks VALUES ('${warm}', 1)`), "a set can't be ticked by hand");
  ok(
    refuses(d, `INSERT INTO practice_set_questions VALUES ('${warm}', 'q_3', 9)`),
    "a question can't be in two sets of one day",
  );
  const day = (date: string) =>
    (d.query("SELECT status FROM plan_day_progress WHERE on_date = ?").get(date) as { status: string | null }).status;
  ok(day("2026-01-01") === "done" && day("2026-01-02") === "incomplete" && day("2026-01-03") === null, "day statuses");
  run(d, "DELETE FROM question_answers WHERE question_id = 'q_4'");
  ok(day("2026-01-01") === "partial" && cachesRight(d), "deleting an answer unticks its question and the day");
  run(d, `DELETE FROM practice_set_questions WHERE question_id = 'q_4'`);
  ok(day("2026-01-01") === "done" && cachesRight(d), "taking the undone question off finishes the day again");
  run(d, `DELETE FROM practice_set_questions WHERE task_id = '${warm}'`);
  ok(day("2026-01-01") === "done" && cachesRight(d), "an empty set asks for nothing");
  run(d, "UPDATE plan_days SET on_date = '2026-01-20' WHERE on_date = '2026-01-02'");
  ok(
    count(d, "SELECT count(*) AS n FROM tasks WHERE on_date = '2026-01-20'") === 2 && cachesRight(d),
    "moving a day takes its tasks and questions along",
  );
  run(d, `UPDATE tasks SET on_date = '2026-01-03' WHERE id = '${set("Again")}'`);
  ok(day("2026-01-03") === "incomplete" && cachesRight(d), "moving one set changes both days");
  run(d, "DELETE FROM plan_days WHERE on_date = '2026-01-03'");
  ok(count(d, "SELECT count(*) AS n FROM practice_sets") === 2 && cachesRight(d), "deleting a day deletes its sets");
  run(d, "DELETE FROM plans");
  ok(
    count(
      d,
      "SELECT (SELECT count(*) FROM tasks) + (SELECT count(*) FROM task_steps) + (SELECT count(*) FROM plan_day_progress) AS n",
    ) === 0,
    "deleting the plan deletes everything under it",
  );
  ok(count(d, "SELECT count(*) AS n FROM question_answers") === 3, "but no answers");
}
ok(
  stableId("tk", "a", 1) === stableId("tk", "a", 1) && /^tk_[0-9a-f]{12}$/.test(stableId("tk", "a")),
  "ids are stable",
);
{
  const ids = new Set(
    Array.from({ length: 50_000 }, (_, i) => stableId("an", `q_${i % 5000}`, 1_797_000_000_000 + i, i)),
  );
  ok(ids.size === 50_000, "50,000 similar rows get 50,000 ids");
}
