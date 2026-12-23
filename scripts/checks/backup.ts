// check.ts section: backup. Run: bun run check
import { Database } from "bun:sqlite";
import { examplePlan } from "@/lib/prompts/planPrompt";
import { exampleQuestions } from "@/lib/prompts/questionsPrompt";
import { b64decode, b64encode, parseBackup } from "@/lib/backup";
import { zipBackup } from "@/lib/export/zip";
import { promptFiles } from "@/lib/export/prompts";
import type { LinkInput } from "@/lib/planLinks";
import type { PatchInput } from "@/lib/prompts/patchPrompt";
import type { RoutinePromptInput } from "@/lib/prompts/routinePrompt";
import type { StudyContextFile } from "@/lib/studyContext";
import { parsePlanFile } from "@/lib/planFile";
import { parseQuestionFile } from "@/lib/questionFile";
import { QUERIES, type QueryDef } from "@/lib/db/queries";
import { CACHE_TABLES, COPY_ORDER } from "@/lib/db/queries/replace";
import { latestVersion } from "@/lib/db/migrate";
import { TABLES, transaction, type Sql } from "@/lib/db/sql";
import { MIGRATIONS, ok, freshDb, bunSql } from "@/scripts/checks/helpers";
import { strFromU8, unzipSync } from "fflate";

console.log("backup, restore and start fresh (lib/backup.ts)");
{
  // pure rules
  const SAFETY_TABLES = TABLES.filter((t) => t.startsWith("restore_"));
  // courses are apart from progress.json: courses.json carries them (lib/courses/backup.ts, scripts/checks/courses.ts)
  const COURSE_TABLES = TABLES.filter((t) => t.startsWith("course"));
  const FIXED_TABLES = ["apps", "item_kinds"]; // they come with the schema
  const covered = new Set<string>([
    ...COPY_ORDER,
    ...CACHE_TABLES,
    ...SAFETY_TABLES,
    ...FIXED_TABLES,
    ...COURSE_TABLES,
  ]);
  ok(
    covered.size ===
      COPY_ORDER.length + CACHE_TABLES.length + SAFETY_TABLES.length + FIXED_TABLES.length + COURSE_TABLES.length &&
      TABLES.every((t) => covered.has(t)) &&
      covered.size === TABLES.length,
    "every table is backed up, a cache or a restore point table (so a new table can't be forgotten)",
  );
  const bytes = new Uint8Array(70000).map((_, i) => (i * 7) % 256);
  ok(
    b64decode(b64encode(bytes)).every((b, i) => b === bytes[i]) && b64decode(b64encode(bytes)).length === 70000,
    "pictures survive text and back (even large ones)",
  );
  ok(parseBackup("nope").backup === null, "a backup that isn't JSON is refused");
  ok(
    parseBackup(JSON.stringify({ format: "orbit-plan" })).errors[0].includes("isn't an Orbit backup"),
    "a plan file is not mistaken for a backup",
  );
  const mk = (o: object) =>
    JSON.stringify({ format: "orbit-backup", version: 1, schema_version: 1, exported_at: 1, tables: {}, ...o });
  ok(
    parseBackup(mk({ schema_version: 2 }), 1).errors[0].includes("newer"),
    "a backup from a newer database version is refused",
  );
  ok(parseBackup(mk({ schema_version: 1 }), 2).backup !== null, "…and one from an older version is accepted");
  ok(
    parseBackup(mk({ tables: { secrets: [] } }), 1).errors[0].includes("doesn't know"),
    "a table Orbit doesn't know is refused",
  );
  ok(
    parseBackup(mk({ tables: { subjects: [{ "name; DROP TABLE x": "a" }] } }), 1).backup === null,
    "odd column names are refused",
  );
  ok(parseBackup(mk({ tables: { subjects: [{ id: { nested: 1 } }] } }), 1).backup === null, "odd values are refused");
  ok(parseBackup(mk({}), 1).backup !== null, "an empty backup is fine");

  // a database with a bit of everything
  const a = freshDb();
  const sa = bunSql(a);
  const run = (db: Database, s: Sql, name: string, params?: unknown) =>
    transaction(s, () =>
      (QUERIES[name as keyof typeof QUERIES] as unknown as QueryDef<unknown, unknown>).run(s, params),
    ) as Record<string, unknown>;
  const count = (db: Database, t: string) => (db.query(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n;
  run(a, sa, "pack.import", { text: JSON.stringify(exampleQuestions("topics")), fileName: "a.json", fileHash: "h1" });
  run(a, sa, "pack.import", { text: JSON.stringify(exampleQuestions("mocks")), fileName: "b.json", fileHash: "h2" });
  run(a, sa, "pack.import", {
    text: JSON.stringify(exampleQuestions("programming")),
    fileName: "c.json",
    fileHash: "h3",
  });
  const qids = (
    a.query("SELECT id FROM v_questions WHERE pool = 'practice' ORDER BY id LIMIT 2").all() as { id: string }[]
  ).map((r) => r.id);
  const plan = examplePlan("2026-11-20") as { days: { questions?: string[] }[] };
  plan.days[0].questions = qids;
  ok(
    (run(a, sa, "plan.import", { text: JSON.stringify(plan) }) as { ok: boolean }).ok,
    "setup: a plan linking two questions",
  );
  const T = Date.parse("2026-12-30T10:00:00Z");
  a.exec(
    `INSERT INTO new_answers (question_id, recorded_at, outcome, time_ms) VALUES ('${qids[0]}', ${T}, 'correct', 5000), ('${qids[1]}', ${T}, 'incorrect', 7000)`,
  );
  a.exec(`INSERT INTO v_day_question_ticks (day_id, question_id, answer_id, done_at) SELECT l.day_id, l.question_id, a.id, a.recorded_at
          FROM v_day_questions l JOIN question_answers a ON a.question_id = l.question_id`);
  const mockId = (a.query("SELECT id FROM v_mocks LIMIT 1").get() as { id: string }).id;
  const mqs = (
    a.query("SELECT question_id FROM mock_items ORDER BY position LIMIT 2").all() as { question_id: string }[]
  ).map((r) => r.question_id);
  a.exec(`INSERT INTO mock_attempts (id, mock_id, status, sections, minutes, started_at, ended_at, score, max_score)
          VALUES ('at_1', '${mockId}', 'submitted', '[{"name":"s"}]', 30, ${T}, ${T + 1000}, 1, 2)`);
  a.exec(
    `INSERT INTO mock_attempt_items (attempt_id, question_id, section, position, visited) VALUES ('at_1', '${mqs[0]}', 0, 0, 1)`,
  );
  a.exec(
    `INSERT INTO new_answers (question_id, recorded_at, outcome, attempt_id) VALUES ('${mqs[0]}', ${T}, 'correct', 'at_1')`,
  );
  a.exec(`INSERT INTO task_ticks (task_id, done_at) SELECT id, ${T} FROM v_day_tasks LIMIT 3`);
  a.exec(`INSERT INTO topic_ratings (topic_id, rating, updated_at) SELECT id, 'shaky', ${T} FROM topics LIMIT 1`);
  a.exec(
    `INSERT INTO files (hash, mime, size, added_at, bytes) VALUES ('hpic', 'image/png', 10, ${T}, X'89504E470D0A1A0A00FF')`,
  );
  ok(count(a, "practice_set_ticks") > 0, "setup: the linked questions are ticked");

  const exported = run(a, sa, "backup.export") as {
    text: string;
    questions: number;
    answers: number;
    mistakes: object;
    context: StudyContextFile | null;
  };
  ok(
    exported.questions === count(a, "questions") && exported.answers === 3,
    "backup.export: counts the questions and answers",
  );
  ok(
    !exported.text.includes('"question_stats"') && !exported.text.includes('"plan_day_progress"'),
    "…and leaves out the caches",
  );
  ok(
    parseBackup(exported.text, latestVersion(MIGRATIONS)).summary?.plan === "Linear algebra in four weeks",
    "…and the file reads back, naming the plan",
  );

  // the zip Export progress saves (lib/export/zip.ts)
  const bank = run(a, sa, "manage.export", { packId: null }) as { file: object; questions: number };
  const planOut = run(a, sa, "plan.export") as { file: object };
  const zipped = zipBackup({
    progress: exported.text,
    questions: bank.file,
    plan: planOut.file,
    mistakes: exported.mistakes,
    stats: null,
    routines: null,
    routinesInProgress: true,
    context: exported.context,
  });
  const inZip = unzipSync(zipped);
  ok(
    Object.keys(inZip).sort().join() ===
      "AGENTS.md,mistakes.json,plan.json,progress.json,questions.json,study-context.json",
    "zip: holds AGENTS.md, study-context.json, progress.json, questions.json, plan.json and mistakes.json",
  );
  ok(
    JSON.stringify(JSON.parse(strFromU8(inZip["study-context.json"]))) === JSON.stringify(exported.context) &&
      strFromU8(inZip["AGENTS.md"]).includes("questions.json"),
    "zip: its study-context.json is the export's context, and AGENTS.md names the files in it",
  );
  const zq = parseQuestionFile(strFromU8(inZip["questions.json"]));
  const zp = parsePlanFile(strFromU8(inZip["plan.json"]));
  ok(
    zq.file?.questions.length === bank.questions && zp.plan?.name === "Linear algebra in four weeks",
    "zip: its questions.json and plan.json import on their own",
  );
  ok(
    JSON.stringify(JSON.parse(strFromU8(inZip["mistakes.json"]))) ===
      JSON.stringify(JSON.parse(exported.text).mistake_log),
    "zip: its mistakes.json is the mistake_log of progress.json",
  );
  ok(strFromU8(inZip["progress.json"]) === exported.text, "zip: its progress.json is the whole backup");
  ok(
    Object.keys(
      unzipSync(
        zipBackup({
          progress: "{}",
          questions: null,
          plan: null,
          mistakes: null,
          stats: null,
          routines: null,
          routinesInProgress: true,
          context: null,
        }),
      ),
    ).join() === "AGENTS.md,progress.json",
    "zip: no questions and no plan leaves those files out (AGENTS.md stays)",
  );

  // the prompts/ folder (lib/export/prompts.ts, issue #191), built the way lib/export/progress.ts builds it
  {
    const clock = { today: "2026-11-20", hour: 8 };
    const link = run(a, sa, "plan.linkInput", clock) as { input: LinkInput; open: number } | null;
    const mocks = run(a, sa, "manage.mocks") as unknown as { id: string }[];
    const edit = run(a, sa, "mockEdit.export", { mockIds: mocks.map((m) => m.id) }) as { file: object };
    const info = run(a, sa, "routine.promptData", { date: clock.today }) as Omit<
      RoutinePromptInput,
      "date" | "today" | "now" | "dayEnd"
    >;
    const pf = promptFiles({
      today: clock.today,
      patch: run(a, sa, "plan.patchInput", clock) as unknown as PatchInput,
      link: link && link.open ? link.input : null,
      routine: { date: clock.today, today: clock.today, now: "09:00", dayEnd: 3, ...info },
      mockEdit: edit.file,
    });
    const z = unzipSync(
      zipBackup({
        progress: "{}",
        questions: null,
        plan: null,
        mistakes: null,
        stats: null,
        routines: null,
        routinesInProgress: true,
        context: null,
        prompts: pf,
      }),
    );
    const guide = strFromU8(z["AGENTS.md"]);
    const names = pf.index.map((e) => e.file.replace("prompts/", "")).join();
    ok(
      names ===
        "plan.md,day-patch.md,link-questions.md,routine-today.md,questions-pack.md,questions-topics.md,questions-programming.md,mock-new.md,mock-edit.md",
      "prompts: one file per task when there is a plan, questions and mocks",
    );
    ok(
      pf.index.every((e) => e.file in z && e.attach.every((f) => f in z)) &&
        Object.keys(z).filter((f) => f.startsWith("prompts/")).length ===
          pf.index.length + pf.index.reduce((n, e) => n + e.attach.length, 0),
      "prompts: every prompt and every file it needs is in the zip, and nothing else",
    );
    ok(
      pf.index.every((e) => guide.includes(`| \`${e.file}\` | ${e.task} |`) && guide.includes(e.importTo)) &&
        guide.includes("| `prompts/` |"),
      "prompts: AGENTS.md lists every prompt file with its task and where the reply goes",
    );
    ok(
      pf.index.every((e) => {
        const t = strFromU8(z[e.file]);
        return (
          t.startsWith(`# ${e.task}`) &&
          t.includes("**The reply goes to:**") &&
          t.split("\n---\n")[1].trim().length > 200
        );
      }),
      "prompts: each file has its header (task, attach, where it goes) and the prompt under it",
    );
    ok(
      strFromU8(z["prompts/day-patch.md"]).includes(examplePlan("2026-11-20").days[1].title) &&
        JSON.parse(strFromU8(z["prompts/mock-edit.json"])).format === "orbit-mock-edit" &&
        JSON.parse(strFromU8(z["prompts/link-questions/question-bank.json"])).questions.length > 0,
      "prompts: the live ones carry the data (the plan's days, the mock-edit file, the question bank)",
    );
    const bare = promptFiles({ today: clock.today, patch: null, link: null, routine: null, mockEdit: null });
    ok(
      bare.index.map((e) => e.file).join() ===
        "prompts/plan.md,prompts/questions-pack.md,prompts/questions-topics.md,prompts/questions-programming.md,prompts/mock-new.md",
      "prompts: with no plan and no mocks only the prompts that need no data are made",
    );
    ok(
      !strFromU8(
        unzipSync(
          zipBackup({
            progress: "{}",
            questions: null,
            plan: null,
            mistakes: null,
            stats: null,
            routines: null,
            routinesInProgress: true,
            context: null,
          }),
        )["AGENTS.md"],
      ).includes("## AI prompts"),
      "prompts: turned off, AGENTS.md has no prompts section",
    );
  }

  // restore into a different database (one that already holds other data)
  const b = freshDb();
  const sb = bunSql(b);
  run(b, sb, "pack.import", {
    text: JSON.stringify({ ...(exampleQuestions("topics") as object), name: "Other" }),
    fileName: "x.json",
    fileHash: "zz",
  });
  const restored = run(b, sb, "backup.import", { text: exported.text }) as { ok: boolean };
  ok(restored.ok, "backup.import: a backup restores");
  const same = [...COPY_ORDER, ...CACHE_TABLES].filter((t) => t !== "app_setups" && count(a, t) !== count(b, t));
  ok(same.length === 0, `…every table has the same number of rows (differs: ${same.join(", ") || "none"})`);
  ok(
    JSON.stringify(a.query("SELECT * FROM question_stats ORDER BY question_id").all()) ===
      JSON.stringify(b.query("SELECT * FROM question_stats ORDER BY question_id").all()) &&
      JSON.stringify(a.query("SELECT * FROM v_day_progress ORDER BY day_id").all()) ===
        JSON.stringify(b.query("SELECT * FROM v_day_progress ORDER BY day_id").all()),
    "…the caches (stats and day progress) come out identical, rebuilt by the triggers",
  );
  const TICKS = `SELECT k.day_id, k.question_id, k.done_at, a.outcome FROM v_day_question_ticks k
    JOIN question_answers a ON a.id = k.answer_id ORDER BY k.day_id, k.question_id`;
  ok(
    JSON.stringify(a.query(TICKS).all()) === JSON.stringify(b.query(TICKS).all()),
    "…and the plan's question ticks are the same",
  );
  const pic = b.query("SELECT bytes FROM files WHERE hash = 'hpic'").get() as { bytes: Uint8Array };
  ok(
    pic.bytes.length === 10 && pic.bytes[0] === 0x89 && pic.bytes[9] === 0xff,
    "…and a picture comes back byte for byte",
  );
  ok(b.query("PRAGMA foreign_key_check").all().length === 0, "…with no foreign key violations");
  ok(count(b, "questions_fts") === count(b, "questions"), "…and the search index matches the questions");
  ok(
    count(b, "question_banks") === 3 &&
      (b.query("SELECT count(*) AS n FROM v_banks WHERE name = 'Other'").get() as { n: number }).n === 0,
    "…and what was there before is replaced, not mixed in",
  );

  // a backup from before carry-over was removed: a plan_bonus table and plans.carried_before (AGENTS.md rule 3)
  const older = JSON.parse(exported.text) as { tables: Record<string, Record<string, unknown>[]> };
  older.tables.plans = older.tables.plans.map((r) => ({ ...r, carried_before: "2026-11-01" }));
  older.tables.plan_bonus = [{ id: 1, day_id: 2, position: 1, from_day_id: 1, task_id: 1, question_id: null }];
  ok(
    parseBackup(JSON.stringify(older), latestVersion(MIGRATIONS)).errors.length === 0,
    "an older backup with carry-over data is accepted",
  );
  const olderRestored = run(b, sb, "backup.import", { text: JSON.stringify(older) }) as { ok: boolean };
  ok(
    olderRestored.ok && count(b, "plans") === count(a, "plans") && count(b, "plan_days") === count(a, "plan_days"),
    "…and restores, its plan_bonus rows and carried_before skipped",
  );

  // a refused or broken restore changes nothing
  const before = JSON.stringify(TABLES.map((t) => count(b, t)));
  const refused = run(b, sb, "backup.import", { text: "nope" }) as { ok: boolean };
  ok(
    !refused.ok && JSON.stringify(TABLES.map((t) => count(b, t))) === before,
    "backup.import: a file that isn't a backup changes nothing",
  );
  const oddCol = run(b, sb, "backup.import", {
    text: mk({ tables: { subjects: [{ id: "sb_1", name: "S", evil: 1 }] } }),
  }) as { ok: boolean; errors?: string[] };
  ok(
    !oddCol.ok && oddCol.errors![0].includes("evil") && JSON.stringify(TABLES.map((t) => count(b, t))) === before,
    "…and so does a file with an unknown column",
  );
  let threw = false;
  try {
    run(b, sb, "backup.import", {
      text: mk({
        tables: {
          subjects: [{ id: "sb_1", name: "S", position: 0, legacy_id: null }],
          topics: [{ id: "tp_1", subject_id: "sb_missing", name: "T" }],
        },
      }),
    });
  } catch {
    threw = true;
  }
  ok(
    threw && JSON.stringify(TABLES.map((t) => count(b, t))) === before,
    "…and a database error half-way rolls everything back",
  );

  // start fresh
  ok(run(b, sb, "app.startFresh") === (true as unknown as Record<string, unknown>), "app.startFresh: runs");
  ok(
    [...COPY_ORDER, ...CACHE_TABLES].every((t) => count(b, t) === 0) && count(b, "questions_fts") === 0,
    "…and every table, and the search index, is empty",
  );
  ok(b.query("PRAGMA foreign_key_check").all().length === 0, "…with no foreign key violations");
  const status = run(b, sb, "setup.status") as unknown as { hasPlan: boolean; hasQuestions: boolean };
  ok(!status.hasPlan && !status.hasQuestions, "…so the app sees no plan and no questions (→ /onboarding)");
}
