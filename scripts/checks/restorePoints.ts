// check.ts section: restore points (lib/db/queries/restorePoints.ts). Run: bun run check
import { Database } from "bun:sqlite";
import { QUERIES, type ParamsOf, type QueryDef, type QueryName, type ResultOf } from "@/lib/db/queries";
import { edited, openVersion } from "@/lib/db/queries/restorePoints";
import { formatDate } from "@/lib/dates";
import { migrate } from "@/lib/db/migrate";
import { transaction } from "@/lib/db/sql";
import { CACHE_TABLES, COPY_ORDER } from "@/lib/db/queries/replace";
import { examplePlan } from "@/lib/prompts/planPrompt";
import { exampleQuestions } from "@/lib/prompts/questionsPrompt";
import { RESTORE_KEEP, pointContents, pointTime, sinceText, sizeText, versionFileName } from "@/lib/restorePoints";
import { PLATFORM_VERSION, planOpening } from "@/lib/platform/open";
import { runSteps } from "@/lib/platform/upgrade";
import {
  MIGRATIONS,
  bunSql,
  count,
  emptyDb,
  freshDb,
  ok,
  platformSchema,
  schema,
  seed,
} from "@/scripts/checks/helpers";

console.log("restore points (lib/restorePoints.ts, lib/db/queries/restorePoints.ts)");
{
  ok(pointTime(Date.parse("2026-12-22T19:05:00Z")) === "Wed, 23 Dec 2026, 00:35", "times are shown in IST");
  ok(sizeText(1_690_000) === "1.7 MB" && sizeText(40_400) === "40 KB" && sizeText(3) === "1 KB", "sizes read well");
  ok(
    pointContents({ plan: null, questions: 1, answers: 2 }) === "No plan · 1 question · 2 answers" &&
      sinceText({ answersSince: 1, ticksSince: 2 }) === "1 answer and 2 ticked tasks" &&
      sinceText({ answersSince: 0, ticksSince: 0 }) === "",
    "what a point holds, and what came after it, in words",
  );

  const d = freshDb();
  const s = bunSql(d);
  const run = <N extends QueryName>(name: N, params?: ParamsOf<N>) => {
    const def = QUERIES[name] as unknown as QueryDef<unknown, ResultOf<N>>;
    return transaction(s, () => def.run(s, params));
  };
  /** Everything the user owns and the caches, to compare two moments. */
  const state = () =>
    JSON.stringify(
      [...COPY_ORDER, ...CACHE_TABLES].map((t) =>
        d
          .query(`SELECT * FROM ${t}`)
          .all()
          .map((r) => JSON.stringify(r))
          .sort(),
      ),
    );
  const q2 = () => (d.query("SELECT id FROM v_questions WHERE pool = 'practice' LIMIT 1").get() as { id: string }).id;
  const n = (t: string) => count(d, `SELECT count(*) AS n FROM ${t}`);
  const list = () => run("restore.list");
  const file = (name: string) => JSON.stringify({ ...(exampleQuestions("topics") as object), name });

  ok(run("pack.import", { text: file("One"), fileName: null, fileHash: "h1" }).ok, "setup: a first pack");
  ok(list().points.length === 0, "a first import into an empty Orbit keeps no restore point");
  run("plan.import", { text: JSON.stringify(examplePlan("2026-11-20")) });
  ok(list().points[0]?.label === "Before changing the plan", "importing a plan keeps one, named after the change");
  const pic = (hash: string) =>
    d.exec(
      `INSERT INTO files (hash, mime, size, width, added_at, bytes) VALUES ('${hash}', 'image/png', 3, 5, 1, X'8900FF')`,
    );
  pic("hpic");
  const q = (d.query("SELECT id FROM v_questions LIMIT 1").get() as { id: string }).id;
  d.exec(`INSERT INTO question_images VALUES ('${q}', 'hpic')`);
  d.exec(`INSERT INTO new_answers (question_id, recorded_at, outcome) VALUES ('${q}', 5, 'correct')`);
  d.exec("INSERT INTO task_ticks SELECT id, 5 FROM v_day_tasks LIMIT 2");
  const A = state();

  // refused and empty changes
  const before = list().points.length;
  run("backup.import", { text: "nope" });
  run("plan.import", { text: "{}" });
  run("stats.clear");
  ok(list().points.length === before + 1, "a refused import keeps no restore point, a real change does");
  run("stats.clear");
  ok(list().points.length === before + 1, "…and neither does a change that changed nothing");
  const B = state();
  ok(A !== B, "setup: the stats are cleared");

  // roll back, look around, come back to the latest
  const clear = list().points[0];
  run("manage.deleteAll");
  const C = state();
  ok(n("files") === 0 && n("restore_images") === 1, "a deleted picture a restore point needs is kept aside, once");
  const wipe = list().points[0];
  ok(run("restore.rollback", { id: wipe.id }).ok && state() === B, "rolling back undoes Delete pack exactly");
  ok(n("files") === 1 && n("restore_images") === 0, "…with its picture back, not stored twice");
  ok(list().latest?.kind === "latest", "…and where the user was is kept as the latest");
  ok(list().current === wipe.id, "…and that restore point is the one the user is on");
  run("restore.rollback", { id: clear.id });
  ok(state() === A, "rolling back further works, answers, ticks and caches included");
  ok(d.query("PRAGMA foreign_key_check").all().length === 0, "…with no foreign key violations");
  ok(list().current === clear.id, '…and "You are here" moves with it');
  ok(list().points.length === 3, "looking around adds no restore points");
  const again = run("restore.rollback", { id: clear.id });
  ok(again.ok && again.same && state() === A, "rolling back to where you already are changes nothing");
  run("restore.rollback", { id: list().latest!.id });
  ok(list().current === null, "Back to latest: no longer on a restore point");
  ok(state() === C && !list().latest, "Back to latest returns to where the user was, and is used up");
  ok(n("restore_images") === 1, "…and the restore points still have their picture");

  // work done while rolled back is kept too
  run("restore.rollback", { id: clear.id });
  d.exec(`INSERT INTO new_answers (question_id, recorded_at, outcome) VALUES ('${q}', 9, 'incorrect')`);
  const worked = state();
  const latest = list().latest!;
  run("restore.rollback", { id: latest.id });
  const kept = list().points[0];
  ok(kept.label === "Your changes after rolling back", "answers given while rolled back are kept as a restore point");
  run("restore.rollback", { id: kept.id });
  ok(state() === worked, "…that can be rolled back to");

  // a new big change while rolled back
  run("stats.clear");
  ok(list().current === null, "a new big change means the user is on the newest state again");
  ok(!list().latest, "a new big change while rolled back ends the way back to latest…");
  ok(
    list().points.some((p) => p.label === "Before an earlier rollback"),
    "…but keeps it as an ordinary restore point",
  );

  // several files at once share one point; only the newest are kept
  const top = list().points[0].id;
  const other = (name: string, text: string) =>
    JSON.stringify({
      format: "orbit-questions",
      version: 1,
      name,
      questions: [{ subject: "S", topic: "T", type: "nat", difficulty: "easy", marks: 1, text, answer: 1 }],
    });
  const p1 = run("pack.import", { text: other("P1", "one?"), fileName: null, fileHash: null });
  const p2 = run("pack.import", { text: other("P2", "two?"), fileName: null, fileHash: null });
  ok(p1.ok && p2.ok, "setup: two more files");
  ok(list().points.filter((p) => p.id > top).length === 1, "files loaded one after another share one restore point");
  for (let i = 0; i < RESTORE_KEEP + 3; i++) {
    pic(`hx${i}`);
    run("plan.import", { text: JSON.stringify(examplePlan("2026-11-20")) });
  }
  ok(list().points.length === RESTORE_KEEP, `only the newest ${RESTORE_KEEP} are kept`);
  const gone = run("restore.rollback", { id: clear.id });
  ok(!gone.ok && gone.errors[0].includes("gone"), "a restore point that aged out is refused, plainly");

  // single edits: every one makes a version, counted apart from the big changes
  {
    const labels = () => list().points.map((p) => p.label);
    const big = labels();
    const day = d
      .query("SELECT id, on_date FROM v_days WHERE plan_id = (SELECT id FROM plans WHERE is_active = 1) LIMIT 1")
      .get() as { id: string; on_date: string };
    const unedited = state();
    ok(run("plan.saveDetails", { name: "Renamed", description: "" }).ok, "setup: rename the plan");
    ok(labels()[0] === "Before editing the plan's details", "an edit in Orbit itself keeps a version");
    run("restore.rollback", { id: list().points[0].id });
    ok(state() === unedited, "…that rolls back exactly");
    run("restore.rollback", { id: list().latest!.id });
    run("plan.saveDetails", { name: "", description: "" });
    ok(labels().length === big.length + 1, "a refused edit keeps none");
    run("plan.deleteDay", { dayId: day.id, today: "2020-01-01", hour: 0 });
    ok(labels()[0] === `Before deleting ${formatDate(day.on_date)}`, "a version names the day that was changed");
    run("question.record", { answers: [{ questionId: q2(), outcome: "correct", timeMs: 5 }], day: null } as never);
    ok(labels()[0].includes("deleting"), "an answer keeps none");
    for (let i = 0; i < RESTORE_KEEP + 2; i++)
      run("milestone.add", { form: { name: `M${i}`, date: "2026-12-01", note: "" } as never });
    ok(
      labels().filter((l) => l === "Before adding a milestone").length === RESTORE_KEEP,
      `the newest ${RESTORE_KEEP} edits are kept`,
    );
    ok(
      big.every((l) => labels().includes(l)),
      "…and never push out the ones from big changes",
    );
  }

  // a version opened as a database of its own exports exactly what the live one did then
  {
    const live = run("backup.export", { now: 7 }).text;
    /** Only the order pictures were stored in may differ. */
    const sorted = (text: string) => {
      const f = JSON.parse(text) as { tables: { images: { hash: string }[] } };
      f.tables.images.sort((x, y) => (x.hash < y.hash ? -1 : 1));
      return JSON.stringify(f);
    };
    const livePlan = JSON.stringify(run("plan.export"));
    run("manage.deleteAll");
    const v = freshDb();
    const file = run("restore.file", { id: list().points[0].id })!;
    openVersion(bunSql(v), file);
    const at = <N extends QueryName>(name: N, params?: unknown) =>
      (QUERIES[name] as unknown as QueryDef<unknown, ResultOf<N>>).run(bunSql(v), params);
    ok(
      sorted(at("backup.export", { now: 7 }).text) === sorted(live),
      "a version's progress.json is the one Export gave then, pictures too",
    );
    ok(
      JSON.stringify(at("plan.export")) === livePlan && at("manage.export", { packId: null })!.questions > 0,
      "…and so are its plan and questions",
    );
    ok(run("restore.file", { id: 99999 }) === null, "…and a version that is gone says so");
    run("restore.rollback", { id: list().points[0].id });
    run("restore.rollback", { id: list().points[0].id });
    ok(
      versionFileName(Date.parse("2026-12-22T05:52:00Z")) === "orbit-version-2026-12-22-1122.zip",
      "its file name can't be taken for the newest backup",
    );
  }

  // a damaged copy changes nothing
  const now = state();
  const last = list().points[0].id;
  d.exec(`UPDATE restore_points SET data = X'00' WHERE id = ${last}`);
  ok(!run("restore.rollback", { id: last }).ok && state() === now, "a damaged restore point changes nothing");

  // Start fresh keeps them; a backup never holds them; they can all be deleted
  run("app.startFresh");
  ok(n("questions") === 0 && list().points[0].label === "Before starting fresh", "Start fresh can be rolled back");
  run("restore.rollback", { id: list().points[0].id });
  ok(state() === now, "…exactly");
  ok(!run("backup.export").text.includes("restore_"), "a backup file leaves restore points out");
  run("restore.clear");
  const left = list();
  ok(
    !left.latest && !left.points.length && left.bytes === 0 && state() === now,
    "Delete all restore points frees them and leaves the data alone",
  );
}

console.log("restore points: every kind of edit, deleting while rolled back, crashes, older databases");
{
  // a new write that edits content must be wrapped in edited(…) / guarded(…), or be added here on purpose
  const UNVERSIONED = [
    "bookmark.remove",
    "bookmark.save",
    "image.add",
    "image.sweep",
    "manage.rateTopic",
    "milestone.restoreAll",
    "milestone.undo",
    "mock.build",
    "mock.end",
    "mock.save",
    "mock.start",
    "mock.submit",
    "mock.warn",
    "plan.relinkDay",
    "plan.tickDay",
    "plan.tickTask",
    "question.record",
    "routine.restore",
    "routine.tick",
    "routine.undoEdit",
    "settings.set",
    "settings.setMany",
  ];
  const bare = Object.entries(QUERIES)
    // courses are never part of a restore point (lib/db/queries/replace.ts)
    .filter(([name, q]) => q.kind === "write" && !name.startsWith("dev.") && !name.startsWith("courses."))
    .filter(([, q]) => !(q.tables as readonly string[]).includes("restore_points"))
    .map(([name]) => name)
    .sort();
  ok(
    JSON.stringify(bare) === JSON.stringify(UNVERSIONED),
    `every write that edits content keeps a version${bare
      .filter((b) => !UNVERSIONED.includes(b))
      .map((b) => ` (not wrapped: ${b})`)
      .join("")}`,
  );

  const d = freshDb();
  const s = bunSql(d);
  const run = <N extends QueryName>(name: N, params?: unknown) => {
    const def = QUERIES[name] as unknown as QueryDef<unknown, ResultOf<N>>;
    return transaction(s, () => def.run(s, params));
  };
  const state = () =>
    JSON.stringify(
      [...COPY_ORDER, ...CACHE_TABLES].map((t) =>
        d
          .query(`SELECT * FROM ${t}`)
          .all()
          .map((r) => JSON.stringify(r))
          .sort(),
      ),
    );
  const list = () => run("restore.list");
  run("pack.import", { text: JSON.stringify(exampleQuestions("topics")), fileName: null, fileHash: null });
  run("plan.import", { text: JSON.stringify(examplePlan("2026-11-20")) });
  d.exec("UPDATE plans SET ends_on = '2027-01-31'"); // room for a new day
  const id = (sql: string) => (d.query(sql).get() as { id: string }).id;
  const question = id("SELECT id FROM v_questions WHERE pool = 'practice' LIMIT 1");
  const topic = id("SELECT id FROM topics LIMIT 1");
  const subject = id("SELECT id FROM subjects LIMIT 1");
  const form = { name: "Mid-term", date: "2026-12-01", note: "" };

  // each kind of edit: one new version, named after it, that brings back exactly what was there
  const edits: [QueryName, unknown, string][] = [
    ["manage.suspendQuestion", { id: question, reason: "wrong" }, `Before suspending question ${question}`],
    ["manage.removeQuestion", { id: question }, `Before deleting question ${question}`],
    ["manage.renameTopic", { id: topic, name: "New topic name" }, "Before renaming a topic"],
    ["manage.renameSubject", { id: subject, name: "New subject name" }, "Before renaming a subject"],
    ["manage.addMock", { name: "Sunday mock", minutes: "60" }, "Before adding a mock test"],
    ["milestone.add", { form }, "Before adding a milestone"],
    ["plan.addDay", { date: "2027-01-20" }, "Before adding Wed, 20 Jan 2027"],
  ];
  for (const [name, params, label] of edits) {
    const was = state();
    run(name, params);
    const point = list().points[0];
    const did = state() !== was && point.label === label;
    run("restore.rollback", { id: point.id });
    ok(did && state() === was, `${name}: keeps "${label}", and rolling back undoes it exactly`);
    run("restore.rollback", { id: list().latest!.id });
  }

  // deleting the past versions while rolled back keeps what is on screen
  const past = list().points[0];
  run("restore.rollback", { id: past.id });
  const shown = state();
  ok(!!list().latest && list().current === past.id, "setup: rolled back to a past version");
  run("restore.clear");
  const none = list();
  ok(state() === shown, "Delete past versions while rolled back keeps what Orbit is showing");
  ok(
    !none.latest && none.points.length === 0 && none.current === null && none.bytes === 0,
    "…and every version goes, the latest one included",
  );
  run("milestone.add", { form });
  ok(list().points.length === 1 && !list().latest, "…and the next edit starts a new list");

  // a write that crashes half way leaves neither its change nor a version
  const safe = state();
  const crash = edited("crashing", {
    kind: "write",
    tables: ["milestones"],
    run: (sql) => {
      sql.run("DELETE FROM milestones");
      throw new Error("boom");
    },
  });
  let threw = false;
  try {
    transaction(s, () => crash.run(s, undefined));
  } catch {
    threw = true;
  }
  ok(threw && state() === safe && list().points.length === 1, "an edit that crashes leaves no change and no version");

  // a database from before restore points (version 11) keeps its data and can use them
  const old = new Database(":memory:");
  old.exec("PRAGMA foreign_keys = ON;");
  migrate(
    bunSql(old),
    schema,
    MIGRATIONS.filter((m) => m.version <= 11),
  );
  seed(old, 3);
  migrate(bunSql(old), schema, MIGRATIONS);
  const moved = new Database(":memory:");
  moved.exec("PRAGMA foreign_keys = ON;");
  const o = bunSql(moved);
  const openOld = () => ({ sql: bunSql(old), close: () => {} });
  const openPlatform = (sql: ReturnType<typeof bunSql>, tables: string, from: typeof openOld) => {
    const opening = planOpening(sql, { schema: tables, openOld: from, memory: emptyDb });
    runSteps(sql, opening.steps);
    return opening.from;
  };
  ok(openPlatform(o, platformSchema, openOld) === 0, "an older browser's database moves to the new tables");
  ok(
    openPlatform(o, platformSchema, () => {
      throw new Error("opened twice");
    }) === PLATFORM_VERSION,
    "…once: the next time the old one isn't even opened",
  );
  const onOld = <N extends QueryName>(name: N, params?: unknown) =>
    transaction(o, () => (QUERIES[name] as unknown as QueryDef<unknown, ResultOf<N>>).run(o, params));
  ok(
    count(moved, "SELECT count(*) AS n FROM questions") === 3 && onOld("restore.list").points.length === 0,
    "…with its questions, and starts with no versions",
  );
  onOld("manage.deleteAll");
  const undone = onOld("restore.rollback", { id: onOld("restore.list").points[0].id });
  ok(
    undone.ok && count(moved, "SELECT count(*) AS n FROM questions WHERE retired_at IS NULL") === 3,
    "…and its first big change can be rolled back",
  );

  // when anything goes wrong on the way, the new file stays empty and the old one is as it was
  const broken = new Database(":memory:");
  broken.exec("PRAGMA foreign_keys = ON;");
  const before = count(old, "SELECT total_changes() AS n");
  let failed = false;
  try {
    openPlatform(bunSql(broken), platformSchema + "DROP TABLE question_mcq;", openOld);
  } catch {
    failed = true;
  }
  ok(
    failed &&
      count(broken, "SELECT count(*) AS n FROM sqlite_master") === 0 &&
      (broken.query("PRAGMA user_version").get() as { user_version: number }).user_version === 0 &&
      count(old, "SELECT total_changes() AS n") === before,
    "a move that fails leaves nothing behind, and only ever reads the old database",
  );
}
