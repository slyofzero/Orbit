// check.ts section: upgrade. Moving a browser's data to new tables (lib/platform/upgrade.ts, open.ts, movePoints.ts): the
// first database with its restore points, and a made-up later change to the tables. Run: bun run check
import { gzipSync, strToU8 } from "fflate";
import type { Database } from "bun:sqlite";
import { QUERIES, type QueryName, type ResultOf } from "@/lib/db/queries";
import type { QueryDef } from "@/lib/db/queries/core";
import { COPY_ORDER, hasRowid } from "@/lib/db/queries/replace";
import { packCopy } from "@/lib/db/queries/restorePoints";
import { transaction, type Sql } from "@/lib/db/sql";
import { isSound, nothingNewIn } from "@/lib/platform/oldCopy";
import { planOpening, type OpenWith } from "@/lib/platform/open";
import { rescueProgress } from "@/lib/platform/rescue";
import { latestVersion, runSteps, versionOf, type Change, type UpgradeProgress } from "@/lib/platform/upgrade";
import { movedText } from "@/lib/upgradeText";
import { bunSql, count, emptyDb, ok, oldDb, platformSchema, run, seed, throwsMsg } from "@/scripts/checks/helpers";

const call = <N extends QueryName>(sql: Sql, name: N, params?: unknown) =>
  transaction(sql, () => (QUERIES[name] as unknown as QueryDef<unknown, ResultOf<N>>).run(sql, params));
/** Everything the user owns, as text. */
const all = (sql: Sql) =>
  COPY_ORDER.map((t) => JSON.stringify(sql.all(`SELECT * FROM ${t}${hasRowid(sql, t) ? " ORDER BY rowid" : ""}`))).join(
    "\n",
  );
const sound = (sql: Sql) =>
  !sql.all("PRAGMA foreign_key_check").length &&
  sql.get<{ integrity_check: string }>("PRAGMA integrity_check")!.integrity_check === "ok";

/** Opens a file as the worker does. */
function open(sql: Sql, old: Database | null, more: Partial<OpenWith> = {}) {
  const opening = planOpening(sql, {
    schema: platformSchema,
    openOld: () => old && { sql: bunSql(old), close: () => {} },
    memory: emptyDb,
    ...more,
  });
  const told: UpgradeProgress[] = [];
  runSteps(sql, opening.steps, (p) => told.push(p));
  return { ...opening, told };
}
/** A restore point as the first Orbit kept them: a backup of everything but the pictures. */
function oldPoint(d: Database, label: string, at: number, kind = "change", data?: Uint8Array): number {
  const file = JSON.parse(rescueProgress(bunSql(d), 0)) as { tables: Record<string, unknown> };
  delete file.tables.images;
  const id = d
    .query(
      `INSERT INTO restore_points (kind, label, created_at, plan, questions, answers, data)
       VALUES (?, ?, ?, 'Plan', (SELECT count(*) FROM questions), (SELECT count(*) FROM question_answers), ?) RETURNING id`,
    )
    .get(kind, label, at, data ?? gzipSync(strToU8(JSON.stringify(file)), { level: 1, mtime: 0 })) as { id: number };
  d.query("INSERT INTO restore_point_images (hash, point_id) SELECT hash, ? FROM images").run(id.id);
  return id.id;
}
/** What the platform database holds when it is made from the first one as it is now. */
const asPlatform = (d: Database, more: Partial<OpenWith> = {}) => {
  const m = emptyDb();
  open(m.sql, d, more);
  return all(m.sql);
};

/** A first database somebody used, with four restore points: two single edits, a big change and the latest. */
function used() {
  const d = oldDb();
  seed(d, 8);
  run(
    d,
    `INSERT INTO settings VALUES ('name', 'Someone', 1);
     INSERT INTO tags(id, name) VALUES (1, 'Trap'); INSERT INTO question_tags VALUES ('q_0', 1);
     INSERT INTO images VALUES ('h1', 'image/png', 2, 3, 9, x'89504e47'), ('h2', 'image/png', 1, 1, 9, x'0102');
     INSERT INTO question_images VALUES ('q_2', 'h1'), ('q_3', 'h2');
     INSERT INTO question_answers(id, question_id, recorded_at, outcome, time_ms) VALUES (1, 'q_3', 5, 'correct', 40);
     INSERT INTO plans(id, name, starts_on, ends_on, is_active, created_at, updated_at) VALUES ('pl_1', 'Plan', '2026-01-01', '2026-01-31', 1, 11, 12);
     INSERT INTO plan_days(id, plan_id, on_date, title, kind) VALUES (1, 'pl_1', '2026-01-01', 'One', 'crunch');
     INSERT INTO plan_tasks(id, day_id, body, position) VALUES (1, 1, 'Read', 1), (2, 1, 'Write', 2);
     INSERT INTO plan_day_questions(day_id, question_id, position) VALUES (1, 'q_3', 1), (1, 'q_4', 2);
     INSERT INTO plan_question_ticks(day_id, question_id, answer_id, done_at) VALUES (1, 'q_3', 1, 5)`,
  );
  const was: string[] = [];
  const keep = (label: string, at: number, kind?: string) => {
    was.push(asPlatform(d));
    return oldPoint(d, label, at, kind);
  };
  const ids = [keep("Before editing a day", 100)];
  run(
    d,
    "INSERT INTO plan_task_ticks(task_id, done_at) VALUES (1, 7); UPDATE plan_days SET title = 'Uno' WHERE id = 1",
  );
  ids.push(keep("Before editing a question", 200));
  // a picture that only the points still have
  run(
    d,
    `DELETE FROM question_images WHERE hash = 'h2'; UPDATE questions SET stem = 'changed' WHERE id = 'q_5';
     INSERT OR IGNORE INTO restore_images SELECT * FROM images WHERE hash = 'h2'; DELETE FROM images WHERE hash = 'h2'`,
  );
  ids.push(keep("Before importing", 300));
  run(d, "DELETE FROM plans");
  ids.push(keep("Where you were before rolling back", 400, "latest"));
  run(d, "UPDATE settings SET value = 'Now' WHERE key = 'name'");
  run(
    d,
    `INSERT INTO restore_edits VALUES (${ids[0]}), (${ids[1]}); INSERT INTO restore_current VALUES (1, ${ids[1]})`,
  );
  return { d, was, ids };
}

console.log("upgrade: the first database, with its restore points");
{
  const { d, was, ids } = used();
  const before = Buffer.from(d.serialize()).toString("base64");
  const { sql } = emptyDb();
  const o = open(sql, d);
  ok(o.ask && o.from === 0 && o.steps.length === 3, "asks first, then copies, checks and moves the restore points");
  ok(
    o.told.every((p, i) => p.done >= 0 && p.done <= 1 && (!i || p.done >= o.told[i - 1].done)) &&
      o.told.at(-1)!.done === 1 &&
      new Set(o.told.map((p) => p.step)).size === 3,
    "the progress only goes up, through every step, to 100%",
  );
  ok(
    o.told.some((p) => p.detail === "3 of 4"),
    "…and counts the restore points",
  );
  ok(o.points.moved === 4 && o.points.skipped === 0 && sound(sql), "all four arrive");
  const list = call(sql, "restore.list");
  ok(
    list.points.map((p) => `${p.id} ${p.label} ${p.created_at}`).join() ===
      [2, 1, 0]
        .map(
          (i) =>
            `${ids[i]} ${["Before editing a day", "Before editing a question", "Before importing"][i]} ${(i + 1) * 100}`,
        )
        .join() &&
      list.latest?.id === ids[3] &&
      list.current === ids[1],
    "with their names, times and “You are here”",
  );
  ok(sql.all("SELECT * FROM restore_edits").length === 2, "…and which were single edits");
  for (const i of [2, 0, 1, 3]) {
    const r = call(sql, "restore.rollback", { id: ids[i] });
    ok(r.ok && all(sql) === was[i], `going back to point ${i + 1} gives exactly what was there`);
  }
  ok(Buffer.from(d.serialize()).toString("base64") === before, "the first database wasn't changed at all");
}
{
  const { d } = used();
  oldPoint(d, "Same as now", 500);
  const { sql } = emptyDb();
  open(sql, d);
  const last = sql.get<{ data: Uint8Array }>("SELECT data FROM restore_points ORDER BY id DESC LIMIT 1")!.data;
  ok(
    Buffer.compare(last, packCopy(sql)) === 0,
    "a moved point is the same, byte for byte, as one made in the new database",
  );
}
{
  const { d, was, ids } = used();
  d.query("UPDATE restore_points SET data = x'00' WHERE id = ?").run(ids[1]);
  const { sql } = emptyDb();
  const warn = console.warn;
  console.warn = () => {};
  const o = open(sql, d);
  console.warn = warn;
  ok(o.points.moved === 3 && o.points.skipped === 1 && sound(sql), "a damaged point is left out, the rest arrive");
  ok(call(sql, "restore.list").current === null, "…also when it was the one “You are here” points at");
  ok(call(sql, "restore.rollback", { id: ids[0] }).ok && all(sql) === was[0], "…and they work");
}

console.log("upgrade: deleting the first database");
{
  const { d } = used();
  run(
    d,
    `INSERT INTO day_routines VALUES ('2026-01-01', '{}', 20); INSERT INTO day_routine_ticks VALUES ('2026-01-01', 'q1.1', 30)`,
  );
  const old = bunSql(d);
  const { sql } = emptyDb();
  open(sql, d);
  ok(isSound(sql) && nothingNewIn(old, sql), "right after the move it isn't needed any more");
  sql.run("UPDATE settings SET value = 'Later', updated_at = 900 WHERE key = 'name'");
  sql.run("DELETE FROM task_ticks");
  ok(nothingNewIn(old, sql), "…nor after more was done in the new one");
  const late: [string, string][] = [
    [
      "an answer",
      "INSERT INTO question_answers(question_id, recorded_at, outcome, time_ms) VALUES ('q_4', 600, 'correct', 9)",
    ],
    ["a tick", "INSERT INTO plan_task_ticks SELECT 2, 1000 WHERE EXISTS (SELECT 1 FROM plan_tasks WHERE id = 2)"],
    ["a routine tick", "INSERT INTO day_routine_ticks VALUES ('2026-01-01', 'q1.2', 1000)"],
    ["a setting", "INSERT INTO settings VALUES ('theme', 'dark', 1000)"],
  ];
  for (const [what, change] of late) {
    const u = used();
    // used() ends with the plan deleted: give the tick a task again
    run(
      u.d,
      `INSERT INTO plans(id, name, starts_on, ends_on, is_active, created_at, updated_at) VALUES ('pl_2', 'P', '2026-01-01', '2026-01-31', 1, 1, 1);
       INSERT INTO plan_days(id, plan_id, on_date, title, kind) VALUES (9, 'pl_2', '2026-01-01', 'One', 'study');
       INSERT INTO plan_tasks(id, day_id, body, position) VALUES (2, 9, 'Write', 1);
       INSERT INTO day_routines VALUES ('2026-01-01', '{}', 20)`,
    );
    const m = emptyDb();
    open(m.sql, u.d);
    m.sql.run("UPDATE settings SET updated_at = 900 WHERE key = 'name'");
    const before = nothingNewIn(bunSql(u.d), m.sql);
    run(u.d, change);
    ok(before && !nothingNewIn(bunSql(u.d), m.sql), `it stays when an older Orbit saved ${what} in it since`);
  }
  for (const table of ["day_routines", "day_routine_ticks"]) {
    const m = emptyDb();
    ok(
      throwsMsg(
        () =>
          open(m.sql, d, {
            schema: platformSchema + `CREATE TRIGGER lose AFTER INSERT ON ${table} BEGIN DELETE FROM ${table}; END;`,
          }),
        table === "day_routines" ? "FOREIGN KEY" : "arrive whole",
      ),
      `losing ${table} on the way stops the move`,
    );
  }
  ok(nothingNewIn(bunSql(oldDb()), sql), "an empty one, made again by an older Orbit, can go too");
}

console.log("upgrade: when it isn't needed");
{
  const { sql } = emptyDb();
  const o = open(sql, null);
  ok(!o.ask && versionOf(sql) === latestVersion(), "somebody new: no question, straight in");
  const again = open(sql, null, {
    openOld: () => {
      throw new Error("opened");
    },
  });
  ok(!again.ask && !again.steps.length, "the next time there is nothing to do");
  const empty = oldDb();
  run(empty, "INSERT INTO settings VALUES ('theme', 'dark', 1)");
  const fresh = emptyDb();
  ok(
    !open(fresh.sql, empty).ask && count(fresh.db, "SELECT count(*) AS n FROM settings") === 1,
    "somebody who never loaded anything isn't asked, and keeps their settings",
  );
}

console.log("upgrade: when it goes wrong");
{
  const { d, was } = used();
  const before = Buffer.from(d.serialize()).toString("base64");
  for (const [what, more] of [
    ["while copying", { schema: platformSchema + "DROP TABLE question_mcq;" }],
    [
      "while checking",
      { schema: platformSchema + "CREATE TRIGGER lose AFTER INSERT ON tags BEGIN DELETE FROM tags; END;" },
    ],
    [
      "at the very end",
      {
        schema:
          platformSchema +
          "CREATE TRIGGER stop BEFORE INSERT ON restore_current BEGIN SELECT RAISE(ABORT, 'full'); END;",
      },
    ],
  ] as [string, Partial<OpenWith>][]) {
    const m = emptyDb();
    let failed = false;
    try {
      open(m.sql, d, more);
    } catch {
      failed = true;
    }
    ok(
      failed &&
        versionOf(m.sql) === 0 &&
        count(m.db, "SELECT count(*) AS n FROM sqlite_master") === 0 &&
        Buffer.from(d.serialize()).toString("base64") === before,
      `${what}: the new file stays empty, the first database as it was`,
    );
    const o = open(m.sql, d);
    ok(o.points.moved === 4, "…and trying again works");
  }
  const rescued = emptyDb();
  open(rescued.sql, null);
  const r = call(rescued.sql, "backup.import", { text: rescueProgress(bunSql(d)) });
  ok(
    r.ok && all(rescued.sql) === asPlatform(d) && was.length === 4,
    "Download my data: the file holds everything, and Orbit can import it",
  );
}

console.log("upgrade: a later change to the tables");
{
  const changes: Change[] = [
    {
      version: 2,
      label: "Giving plans a colour",
      run: (sql) => {
        sql.exec("ALTER TABLE plans ADD COLUMN colour TEXT NOT NULL DEFAULT 'blue'");
        sql.run("UPDATE plans SET colour = 'red' WHERE name = 'Plan'");
      },
    },
    {
      version: 3,
      label: "Shortening titles",
      run: (sql) => void sql.run("UPDATE plan_days SET title = substr(title, 1, 2)"),
    },
  ];
  const { d, ids } = used();
  const m = emptyDb();
  open(m.sql, d, { changes: [] }); // version 1, before any change
  const o = open(m.sql, null, { changes });
  ok(
    o.ask &&
      o.from === 1 &&
      o.steps.map((s) => s.label).join() === "Giving plans a colour,Shortening titles,Updating your restore points",
    "asks, and shows each change by its name",
  );
  ok(
    versionOf(m.sql) === 3 && o.points.moved === 4 && sound(m.sql),
    "the data and every restore point go through both",
  );
  ok(
    call(m.sql, "restore.rollback", { id: ids[1] }).ok &&
      m.sql.get<{ c: string }>("SELECT colour AS c FROM plans")!.c === "red" &&
      m.sql.get<{ t: string }>("SELECT title AS t FROM plan_days")!.t === "Un",
    "going back to an old point gives its data in the new tables",
  );
  const straight = emptyDb();
  const s = open(straight.sql, d, { changes });
  ok(s.points.moved === 4 && versionOf(straight.sql) === 3, "from the first database straight to the newest");
  ok(
    call(straight.sql, "restore.rollback", { id: ids[1] }).ok && all(straight.sql) === all(m.sql),
    "…ends up the same as going there one version at a time",
  );
  const next = emptyDb();
  open(next.sql, null, { changes });
  const shape = (sql: Sql) => JSON.stringify(sql.all("SELECT name, sql FROM sqlite_master ORDER BY name"));
  ok(versionOf(next.sql) === 3 && shape(next.sql) === shape(m.sql), "a new browser gets the same tables");

  const f = emptyDb();
  open(f.sql, d, { changes: [] });
  const kept = all(f.sql);
  const bad: Change[] = [
    changes[0],
    { version: 3, label: "Bad", run: (sql) => sql.exec("DELETE FROM plans; SELECT nothing") },
  ];
  ok(
    throwsMsg(() => open(f.sql, null, { changes: bad }), "nothing") && versionOf(f.sql) === 1 && all(f.sql) === kept,
    "a change that fails takes back the ones before it too",
  );
  ok(
    throwsMsg(() => open(m.sql, null), "newer version"),
    "an older Orbit refuses a newer database",
  );
  ok(
    throwsMsg(() => latestVersion([changes[1]]), "without gaps"),
    "a missing number is refused",
  );
}

console.log("upgrade: words");
ok(
  movedText({ questions: 5813, answers: 960, points: 1, skipped: 0, oldDeleted: true }) ===
    "All your data was moved and checked, with 5,813 questions, 960 answers and 1 restore point. The old database has been deleted. You can carry on where you were.",
  "what was moved",
);
ok(
  movedText({ questions: 0, answers: 0, points: 0, skipped: 0, oldDeleted: false }).startsWith(
    "All your data was moved and checked. You",
  ),
  "nothing to count",
);
