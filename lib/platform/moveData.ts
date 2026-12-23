// Fills the platform database (db/platform/*.sql) from today's Orbit database (db/schema.sql + migrations).
// It reads a DATABASE, not a backup file: a progress.json is first restored with the app's own code (parseBackup +
// replaceAll), which checks it and repairs rows from old versions, and the same mover can later upgrade a browser's
// live database in place. Script: `bun run db:fill` (scripts/fillPlatform.ts). What goes where: docs/PLATFORM_DATABASE.md.

import type { Row, Sql, SqlValue } from "@/lib/db/sql";
import { ROUTINES_FORMAT, ROUTINES_VERSION, type RoutinesFile } from "@/lib/export/routines";
import { UNNAMED_SET } from "@/lib/db/queries/rows";
import { stableId } from "@/lib/platform/ids";
import type { SuspendedLink } from "@/lib/suspend";

/** A suspended question's day in the old database: its answer by number. */
type OldLink = Omit<SuspendedLink, "answer"> & { answer: number | null };

const LIMIT = 2_000_000;

/** Tables whose rows don't change at all, in an order that puts parents first. */
const SAME_BEFORE_ANSWERS = [
  "question_mcq",
  "question_msq",
  "question_nat",
  "question_str",
  "question_code",
  "question_images",
] as const;

/** Copies everything from `from` into the empty platform database `to`. Run it in one transaction on `to`.
 *  `routines`: the zip's routines.json, used only when `from` has no day routines (progress.json may leave them out).
 *  `onRow`: called after every row, to show how far it is. */
export function moveData(from: Sql, to: Sql, routines?: RoutinesFile | null, onRow?: () => void) {
  if (
    to.get(
      "SELECT 1 FROM items WHERE app_id <> 'courses' UNION ALL SELECT 1 FROM plans UNION ALL SELECT 1 FROM subjects LIMIT 1",
    )
  )
    throw new Error("The new database already has data in it. Start from an empty one.");

  const rows = (query: string) => from.all<Row>(`${query} LIMIT ${LIMIT}`);
  const stored = new Set(to.all<Row>("SELECT hash FROM files LIMIT 2000000").map((f) => f.hash));
  const add = (table: string, row: Record<string, SqlValue>) => {
    const cols = Object.keys(row);
    to.run(`INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, Object.values(row));
    onRow?.();
  };
  const copy = (table: string) => {
    for (const r of rows(`SELECT * FROM ${table}`)) add(table, r);
  };

  // ---------------------------------------------------------------- the core's own
  copy("settings");
  copy("day_routines");
  copy("day_routine_ticks");
  if (routines && !to.get("SELECT 1 FROM day_routines LIMIT 1")) addRoutines(add, routines);
  for (const r of rows("SELECT hash, mime, length(bytes) AS size, width, height, added_at, bytes FROM images"))
    if (!stored.has(r.hash)) add("files", r); // its name is the hash of its bytes: the same file

  const tagIds = new Map<SqlValue, string>();
  for (const t of rows("SELECT id, name FROM tags")) {
    const id = stableId("tg", String(t.name).toLowerCase());
    tagIds.set(t.id, id);
    add("tags", { id, name: t.name });
  }

  // ---------------------------------------------------------------- subjects, banks, questions
  for (const t of ["subjects", "topics", "topic_ratings"]) copy(t);
  const packs = rows(
    "SELECT id, name, file_name, file_hash, imported_at, updated_at FROM packs ORDER BY imported_at, id",
  );
  for (const [i, p] of packs.entries()) {
    add("items", {
      id: p.id,
      app_id: "exam",
      kind: "bank",
      name: p.name || "Question bank",
      position: i + 1,
      created_at: p.imported_at,
      updated_at: p.updated_at,
    });
    add("question_banks", { id: p.id, file_name: p.file_name, file_hash: p.file_hash });
  }
  for (const q of rows(
    `SELECT id, type, topic_id, pack_id AS bank_id, pool, marks, negative_marks, difficulty, stem, explanation,
            content_hash, legacy_id, created_at, updated_at, retired_at FROM questions`,
  ))
    add("questions", q);
  for (const t of SAME_BEFORE_ANSWERS) copy(t);
  for (const r of rows("SELECT question_id, tag_id FROM question_tags"))
    add("question_tags", { question_id: r.question_id, tag_id: tagIds.get(r.tag_id)! });
  for (const r of rows(
    `SELECT id AS question_id, bookmark_note AS note, bookmarked_at FROM questions WHERE bookmarked_at IS NOT NULL`,
  ))
    add("question_bookmarks", r);

  // ---------------------------------------------------------------- mocks and answers
  for (const m of rows("SELECT * FROM mocks")) {
    add("items", {
      id: m.id,
      app_id: "exam",
      kind: "mock",
      name: m.name || "Mock test",
      position: m.position,
      legacy_id: m.legacy_id,
      created_at: m.created_at,
      updated_at: m.updated_at,
      retired_at: m.retired_at,
    });
    add("mocks", {
      id: m.id,
      bank_id: m.pack_id,
      instructions: m.instructions,
      minutes: m.minutes,
      full_screen: m.full_screen,
    });
  }
  const sectionIds = new Map<SqlValue, string>();
  for (const s of rows("SELECT * FROM mock_sections")) {
    const id = stableId("sc", String(s.mock_id), Number(s.id));
    sectionIds.set(s.id, id);
    add("mock_sections", { ...s, id });
  }
  for (const r of rows("SELECT * FROM mock_items"))
    add("mock_items", { ...r, section_id: sectionIds.get(r.section_id)! });
  copy("mock_attempts");
  copy("mock_attempt_items");

  const answerIds = new Map<SqlValue, string>();
  for (const a of rows("SELECT * FROM question_answers")) {
    const id = stableId("an", String(a.question_id), Number(a.recorded_at), Number(a.id));
    answerIds.set(a.id, id);
    add("question_answers", { ...a, id });
  }
  for (const q of rows(
    `SELECT id, suspend_reason, suspend_of, suspended_links, suspended_at FROM questions WHERE suspended_at IS NOT NULL`,
  ))
    add("question_suspensions", {
      question_id: q.id,
      reason: q.suspend_reason,
      of_id: q.suspend_of,
      links: q.suspended_links === null ? null : JSON.stringify(newLinks(String(q.suspended_links), answerIds)),
      suspended_at: q.suspended_at,
    });

  // ---------------------------------------------------------------- the plan
  const stamps = new Map<SqlValue, { created_at: SqlValue; updated_at: SqlValue }>();
  for (const p of rows("SELECT * FROM plans")) {
    stamps.set(p.id, { created_at: p.created_at, updated_at: p.updated_at });
    add("plans", {
      id: p.id,
      app_id: "exam",
      name: p.name,
      description: p.description,
      starts_on: p.starts_on,
      ends_on: p.ends_on,
      is_active: p.is_active,
      created_at: p.created_at,
      updated_at: p.updated_at,
      original_milestones: p.original_milestones,
    });
  }
  const days = new Map<SqlValue, { plan_id: string; on_date: string }>();
  for (const d of rows("SELECT * FROM plan_days")) {
    const day = { plan_id: String(d.plan_id), on_date: String(d.on_date) };
    days.set(d.id, day);
    add("plan_days", { ...day, title: d.title, note: d.note, hours: d.hours });
    add("plan_day_kinds", { ...day, kind: d.kind });
  }
  for (const m of rows("SELECT * FROM milestones"))
    add("milestones", { ...m, id: stableId("ms", String(m.plan_id), Number(m.id)) });

  const taskIds = new Map<SqlValue, string>();
  const lastPosition = new Map<SqlValue, number>();
  for (const t of rows("SELECT * FROM plan_tasks")) {
    const day = days.get(t.day_id)!;
    const id = stableId("tk", day.plan_id, day.on_date, "task", Number(t.id));
    taskIds.set(t.id, id);
    lastPosition.set(t.day_id, Math.max(lastPosition.get(t.day_id) ?? 0, Number(t.position)));
    add("tasks", { id, app_id: "exam", ...day, position: t.position, body: t.body, ...stamps.get(day.plan_id)! });
  }
  for (const k of rows("SELECT * FROM plan_task_ticks"))
    add("task_ticks", { task_id: taskIds.get(k.task_id)!, done_at: k.done_at });

  // A day's linked questions: one set per group, after the day's tasks, in the order the groups first come up.
  const setIds = new Map<string, string>();
  const setOf = new Map<string, string>(); // day and question → its set
  for (const l of rows("SELECT * FROM plan_day_questions ORDER BY day_id, position, question_id")) {
    const day = days.get(l.day_id)!;
    const group = l.group_name === null ? null : String(l.group_name);
    const key = JSON.stringify([l.day_id, group]);
    let id = setIds.get(key);
    if (!id) {
      id = stableId("tk", day.plan_id, day.on_date, "set", group ?? "", group === null ? 0 : 1);
      setIds.set(key, id);
      const position = Math.floor(lastPosition.get(l.day_id) ?? 0) + 1;
      lastPosition.set(l.day_id, position);
      add("tasks", {
        id,
        app_id: "exam",
        ...day,
        position,
        body: group ?? UNNAMED_SET,
        ...stamps.get(day.plan_id)!,
      });
      add("practice_sets", { task_id: id, named: group === null ? 0 : 1 });
    }
    setOf.set(`${l.day_id} ${l.question_id}`, id);
    add("practice_set_questions", { task_id: id, question_id: l.question_id, position: l.position });
  }
  for (const k of rows("SELECT * FROM plan_question_ticks"))
    add("practice_set_ticks", {
      task_id: setOf.get(`${k.day_id} ${k.question_id}`)!,
      question_id: k.question_id,
      answer_id: answerIds.get(k.answer_id)!,
      done_at: k.done_at,
    });
  for (const r of rows("SELECT * FROM plan_day_revisits"))
    add("plan_day_revisits", { ...days.get(r.day_id)!, revisit_on: r.revisit_on, chosen_at: r.chosen_at });
  copy("question_revisits");
  for (const r of rows("SELECT * FROM plan_day_pending"))
    add("plan_day_pending", { ...days.get(r.day_id)!, question_id: r.question_id, position: r.position });

  // Someone with a plan or a question has been through the exam app's setup already.
  const since = to.get<{ t: number | null }>(
    "SELECT MIN(t) AS t FROM (SELECT created_at AS t FROM plans UNION ALL SELECT created_at FROM questions)",
  )!.t;
  if (since !== null) add("app_setups", { app_id: "exam", turned_on_at: since, onboarded_at: since });
}

/** A suspended question's days, pointing at the answers' new ids. An answer that is gone leaves the day unticked, as
 *  bringing the question back always did. */
function newLinks(text: string, answerIds: ReadonlyMap<SqlValue, string>): SuspendedLink[] {
  return (JSON.parse(text) as OldLink[]).map((l) => {
    const answer = l.answer === null ? null : (answerIds.get(l.answer) ?? null);
    return { ...l, answer, done_at: answer === null ? null : l.done_at };
  });
}

function addRoutines(add: (table: string, row: Record<string, SqlValue>) => void, file: RoutinesFile) {
  if (file.format !== ROUTINES_FORMAT || file.version !== ROUTINES_VERSION || !Array.isArray(file.days))
    throw new Error("routines.json isn't a routines file this Orbit can read.");
  for (const d of file.days) {
    add("day_routines", { on_date: d.date, routine: JSON.stringify(d.routine), saved_at: d.saved_at });
    for (const t of d.ticked) add("day_routine_ticks", { on_date: d.date, step: t.step, done_at: t.done_at });
  }
}
