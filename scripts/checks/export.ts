// check.ts section: export choices (lib/export/). Run: bun run check
import { strFromU8, unzipSync } from "fflate";
import { parseBackup } from "@/lib/backup";
import { QUERIES } from "@/lib/db/queries";
import { EXPORT_CHOICES, EXPORT_SETTING, exportOptions } from "@/lib/export/options";
import { ROUTINES_FILE, routinesToFile, type RoutinesFile } from "@/lib/export/routines";
import { STATS_FILE, statsToFile } from "@/lib/export/stats";
import type { StatsSummary } from "@/lib/stats";
import { zipBackup } from "@/lib/export/zip";
import { checkSetting, readSettings, SETTING_DEFAULTS } from "@/lib/settings";
import { agentGuide } from "@/lib/studyContext";
import { bunSql, freshDb, ok } from "@/scripts/checks/helpers";

console.log("export choices (lib/export/)");
{
  type Run = (s: unknown, p: unknown) => unknown;
  const Q = QUERIES as unknown as Record<string, { run: Run }>;

  // the choices and their settings
  const all = exportOptions(SETTING_DEFAULTS);
  ok(
    all.plan && all.questions && all.mistakes && all.routinesInProgress && !all.routinesFile,
    "defaults: plan, questions and mistakes files on, routines in progress.json, no routines file (as before)",
  );
  ok(
    Object.values(EXPORT_SETTING).every(
      (k) =>
        checkSetting(k, "off").value === "off" && checkSetting(k, "on").value === "on" && checkSetting(k, "x").error,
    ),
    "each choice's setting takes on and off and refuses anything else",
  );
  const off = exportOptions(readSettings([{ key: "export_plan", value: "off" }]));
  ok(!off.plan && off.questions, "a choice turned off reads as off, the rest stay on");
  ok(
    EXPORT_CHOICES.map((c) => c.key).join() === Object.keys(EXPORT_SETTING).join(),
    "Settings shows every choice once, in order",
  );

  // routines.json
  ok(routinesToFile([], [], 1) === null, "routines.json: no routines, no file");
  const file = routinesToFile(
    [
      { on_date: "2026-12-11", routine: '{"title":"B"}', saved_at: 2 },
      { on_date: "2026-12-10", routine: '{"title":"A"}', saved_at: 1 },
    ],
    [
      { on_date: "2026-12-10", step: "q2:0", done_at: 5 },
      { on_date: "2026-12-10", step: "q1:1", done_at: 4 },
    ],
    9,
  )!;
  ok(
    file.format === "orbit-routines" &&
      file.days.map((d) => d.date).join() === "2026-12-10,2026-12-11" &&
      (file.days[0].routine as { title: string }).title === "A" &&
      file.days[0].ticked.map((t) => t.step).join() === "q1:1,q2:0" &&
      file.days[1].ticked.length === 0,
    "routines.json: one entry per date, oldest first, the routine as an object, its ticked steps",
  );

  // stats.json
  const counts = { shown: 0, correct: 0, incorrect: 0, skipped: 0, time_ms: 0, answered_ms: 0, last_at: null };
  const none: StatsSummary = {
    totals: { ...counts, mock_answers: 0, total: 5, tried: 0, mastered: 0, mistakes: 0 },
    overall: null,
    days: [],
    subjects: [],
    topics: [],
    strongest: [],
    weakest: [],
  };
  ok(statsToFile(none, "2026-12-14", 1) === null, "stats.json: nothing answered, no file");
  const topicRow = {
    ...counts,
    shown: 5,
    correct: 3,
    incorrect: 1,
    skipped: 1,
    time_ms: 600_000,
    answered_ms: 480_000,
    last_at: 7,
    id: "t1",
    name: "Graphs",
    total: 4,
    tried: 3,
    q_right: 2,
    q_wrong: 1,
    q_skipped: 0,
    strength: 0.666,
    subject_id: "s1",
    subject_name: "Algorithms",
    practice: 4,
  };
  const st = statsToFile(
    {
      ...none,
      totals: { ...topicRow, mock_answers: 2, total: 4, tried: 3, mastered: 1, mistakes: 1 },
      overall: 0.75,
      days: [{ day: "2026-12-14", answered: 4, correct: 3, time_ms: 600_000 }],
      subjects: [topicRow],
      topics: [topicRow],
      weakest: [topicRow],
    },
    "2026-12-14",
    9,
  )!;
  ok(
    st.format === "orbit-stats" &&
      st.totals.accuracy_pct === 75 &&
      st.totals.strength_pct === 75 &&
      st.totals.minutes === 10 &&
      st.totals.avg_min_per_answer === 2 &&
      st.topics[0].subject === "Algorithms" &&
      st.topics[0].strength_pct === 67 &&
      st.topics[0].never_shown === 1 &&
      st.last_14_days[0].accuracy_pct === 75 &&
      st.weakest_topics.join() === "Graphs",
    "stats.json: shares in %, times in minutes, topics with their subject, the weakest named",
  );
  ok(!st.about.includes("docs/"), "stats.json: its note sends the reader to no file they can't open");

  const d = freshDb();
  const s = bunSql(d);
  d.exec(`INSERT INTO day_routines (on_date, routine, saved_at) VALUES ('2026-12-10', '{"title":"Mine"}', 1)`);
  d.exec(`INSERT INTO day_routine_ticks (on_date, step, done_at) VALUES ('2026-12-10', 'a:0', 2)`);
  const exportNow = () =>
    Q["backup.export"].run(s, {}) as { text: string; routines: RoutinesFile | null; options: { plan: boolean } };

  const plain = exportNow();
  ok(
    plain.routines === null &&
      JSON.parse(plain.text).tables.day_routines?.length === 1 &&
      !plain.text.includes("left_out"),
    "by default progress.json holds the routines and there is no routines.json",
  );

  d.exec(`INSERT INTO settings (key, value, updated_at) VALUES ('export_routines', 'on', 1)`);
  d.exec(`INSERT INTO settings (key, value, updated_at) VALUES ('routines_in_progress', 'off', 1)`);
  d.exec(`INSERT INTO settings (key, value, updated_at) VALUES ('export_plan', 'off', 1)`);
  const split = exportNow();
  const splitFile = JSON.parse(split.text);
  ok(
    split.routines?.days[0].ticked[0].step === "a:0" &&
      !("day_routines" in splitFile.tables) &&
      !("day_routine_ticks" in splitFile.tables) &&
      splitFile.left_out.join() === "routines" &&
      split.options.plan === false,
    "turned around: routines.json is made, progress.json leaves them out and says so, and the choices come back",
  );
  ok(parseBackup(split.text).backup !== null, "…and that progress.json still reads as a backup");

  // importing a file that leaves the routines out keeps the browser's own
  const b = freshDb();
  b.exec(`INSERT INTO day_routines (on_date, routine, saved_at) VALUES ('2026-12-01', '{"title":"Theirs"}', 1)`);
  b.exec(`INSERT INTO day_routine_ticks (on_date, step, done_at) VALUES ('2026-12-01', 'z:0', 1)`);
  const back = Q["backup.import"].run(bunSql(b), { text: split.text }) as { ok: boolean };
  const kept = b.query("SELECT on_date FROM day_routines").all() as { on_date: string }[];
  ok(
    back.ok &&
      kept.map((r) => r.on_date).join() === "2026-12-01" &&
      (b.query("SELECT COUNT(*) AS n FROM day_routine_ticks").get() as { n: number }).n === 1,
    "import without routines: the browser's routines and ticks stay",
  );
  ok(
    (Q["backup.import"].run(bunSql(b), { text: plain.text }) as { ok: boolean }).ok &&
      (b.query("SELECT on_date FROM day_routines").all() as { on_date: string }[]).map((r) => r.on_date).join() ===
        "2026-12-10",
    "import with routines: they replace the browser's, as before",
  );

  // a file that lies about what it leaves out is refused
  const mk = (o: object) =>
    JSON.stringify({ format: "orbit-backup", version: 1, schema_version: 1, exported_at: 1, tables: {}, ...o });
  ok(parseBackup(mk({ left_out: ["plans"] })).backup === null, "left_out: an unknown part is refused");
  ok(parseBackup(mk({ left_out: "routines" })).backup === null, "left_out: must be a list");
  ok(
    parseBackup(mk({ left_out: ["routines"], tables: { day_routines: [{ on_date: "2026-12-10" }] } })).backup === null,
    "left_out: rows for a part it says it leaves out are refused",
  );

  // the zip and its AGENTS.md
  const zipped = unzipSync(
    zipBackup({
      progress: split.text,
      questions: null,
      plan: null,
      mistakes: null,
      stats: st,
      routines: split.routines,
      routinesInProgress: false,
      context: null,
    }),
  );
  const guide = strFromU8(zipped["AGENTS.md"]);
  ok(
    STATS_FILE in zipped &&
      guide.includes("| `stats.json` |") &&
      ROUTINES_FILE in zipped &&
      JSON.parse(strFromU8(zipped[ROUTINES_FILE])).days.length === 1 &&
      guide.includes("| `routines.json` |"),
    "zip: stats.json and routines.json are in it and AGENTS.md lists them",
  );
  const guideFor = (routines: boolean, inProgress: boolean) =>
    agentGuide({
      files: { context: true, plan: false, mistakes: false, questions: false, stats: false, routines },
      routinesInProgress: inProgress,
      today: "2026-12-14",
      firstChangeable: "2026-12-14",
      plan: null,
    });
  ok(
    guideFor(true, false).includes("`routines.json`: `days`") && !guideFor(true, false).includes("tables.day_routines"),
    "AGENTS.md: routines only in routines.json points there, not at progress.json",
  );
  ok(
    guideFor(false, true).includes("tables.day_routines") && !guideFor(false, true).includes("| `routines.json` |"),
    "AGENTS.md: routines only in progress.json points at its tables",
  );
  ok(guideFor(false, false).includes("the user left routines out"), "AGENTS.md: no routines anywhere says so");
}
