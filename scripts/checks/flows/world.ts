// What the flow tests (scripts/checks/flows/) share: one Orbit with a bit of everything in it, a clock they set
// themselves, and the rules that must hold after ANY action. Each test does what a person can do in the app, through the
// same named queries the screens call, and never writes a table itself.
import type { Database } from "bun:sqlite";
import { TABLES, transaction, type Sql } from "@/lib/db/sql";
import { QUERIES } from "@/lib/db/queries";
import { addDays, type IsoDate } from "@/lib/dates";
import type { QuestionForm } from "@/lib/manage";
import { bunSql, freshDb, ok } from "@/scripts/checks/helpers";

type Name = keyof typeof QUERIES;
type Params<N extends Name> = Parameters<(typeof QUERIES)[N]["run"]>[1];
type Result<N extends Name> = ReturnType<(typeof QUERIES)[N]["run"]>;
type Args<N extends Name> = undefined extends Params<N> ? [p?: Params<N>] : [p: Params<N>];

// ------------------------------------------------------------------ the clock
/** "Today" in every flow test: a Thursday, 8 AM IST, so today isn't locked yet (Settings: 9 AM). */
export const TODAY: IsoDate = "2026-12-10";
export const HOUR = 8;
export const day = (n: number): IsoDate => addDays(TODAY, n);
const realNow = Date.now;
let clock = 0;
/** Runs `work` with Orbit's clock set to TODAY, 8 AM; it moves only with `wait` and `goTo`. */
export function withClock(work: () => void): void {
  goTo(TODAY);
  Date.now = () => clock;
  try {
    work();
  } finally {
    Date.now = realNow;
  }
}
export const goTo = (date: IsoDate, hour = HOUR) =>
  void (clock = Date.parse(`${date}T00:00:00+05:30`) + hour * 3_600_000);
export const wait = (ms = 1000) => void (clock += ms);

// ------------------------------------------------------------------ one Orbit
export class Orbit {
  readonly db: Database = freshDb();
  readonly sql: Sql = bunSql(this.db);
  /** Runs a named query the way the worker does: one transaction, and the clock moves on a little. */
  do<N extends Name>(name: N, ...args: Args<N>): Result<N> {
    wait(1);
    const run = QUERIES[name].run as unknown as (sql: Sql, p: unknown) => Result<N>;
    return transaction(this.sql, () => run(this.sql, args[0]));
  }
  rows<T = Record<string, unknown>>(query: string, ...p: (string | number)[]): T[] {
    return this.db.query(query).all(...p) as T[];
  }
  n(query: string, ...p: (string | number)[]): number {
    return Number(Object.values(this.rows(query, ...p)[0])[0]);
  }
  /** progress.json, as Export progress writes it. */
  progress = (): string => this.do("backup.export", { now: 1 }).text;
}

const SAFETY = TABLES.filter((t) => t.startsWith("restore_"));
export const DATA_TABLES = TABLES.filter((t) => !SAFETY.includes(t));
export type Snapshot = Record<string, string>;
/** Everything the user has, table by table (without the restore points). */
export function snapshot(o: Orbit): Snapshot {
  const out: Snapshot = {};
  for (const t of DATA_TABLES)
    out[t] = JSON.stringify(
      o
        .rows(`SELECT * FROM ${t}`)
        .map((r) => JSON.stringify(r))
        .sort(),
    );
  return out;
}
export const changed = (a: Snapshot, b: Snapshot): string[] => DATA_TABLES.filter((t) => a[t] !== b[t]);

// ------------------------------------------------------------------ rules that always hold
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What is wrong with the database, in words (empty = nothing). The totals Orbit keeps are counted again from the
 *  answers, tasks and ticks themselves. */
export function problems(o: Orbit): string[] {
  const out: string[] = [];
  if (o.rows("PRAGMA foreign_key_check").length) out.push("a row points at something that is gone");
  const whole = Object.values(o.rows("PRAGMA integrity_check")[0])[0];
  if (whole !== "ok") out.push(`integrity: ${whole}`);

  const stats: Record<string, number[]> = {};
  for (const a of o.rows<{ q: string; outcome: string }>("SELECT question_id AS q, outcome FROM question_answers")) {
    const s = (stats[a.q] ??= [0, 0, 0]);
    s[0]++;
    if (a.outcome === "correct") s[1]++;
    if (a.outcome === "incorrect") s[2]++;
  }
  const kept = o.rows<{ q: string; v: number; c: number; i: number }>(
    "SELECT question_id AS q, visited AS v, correct AS c, incorrect AS i FROM question_stats",
  );
  if (kept.length !== Object.keys(stats).length || kept.some((k) => !same(stats[k.q], [k.v, k.c, k.i])))
    out.push("a question's totals don't match its answers");

  const days = new Map(
    o
      .rows<{ id: string }>("SELECT id FROM plan_days")
      .map((d) => [d.id, [0, 0, 0, 0] as [number, number, number, number]]),
  );
  const bump = (query: string, i: 0 | 1 | 2 | 3) => {
    for (const r of o.rows<{ d: string }>(query)) days.get(r.d)![i]++;
  };
  bump("SELECT day_id AS d FROM v_day_tasks", 0);
  bump("SELECT t.day_id AS d FROM v_day_tasks t JOIN task_ticks k ON k.task_id = t.id", 1);
  bump("SELECT day_id AS d FROM v_day_questions", 2);
  bump("SELECT day_id AS d FROM v_day_question_ticks", 3);
  const progress = o.rows<{ d: string; a: number; b: number; c: number; e: number; status: string | null }>(
    `SELECT day_id AS d, tasks_total AS a, tasks_done AS b, questions_total AS c, questions_done AS e, status
     FROM v_day_progress`,
  );
  const statusOf = ([t, td, q, qd]: number[]) =>
    t + q === 0 ? null : td + qd === t + q ? "done" : td + qd > 0 ? "partial" : "incomplete";
  if (
    progress.length !== days.size ||
    progress.some((p) => !same(days.get(p.d), [p.a, p.b, p.c, p.e]) || statusOf(days.get(p.d)!) !== p.status)
  )
    out.push("a day's progress doesn't match its tasks and questions");

  if (o.n("SELECT count(*) FROM plans WHERE is_active = 1 AND app_id = 'exam'") > 1) out.push("two active plans");
  if (o.n("SELECT count(*) FROM mock_attempts WHERE status = 'in_progress'") > 1) out.push("two tests open at once");
  if (o.n("SELECT count(*) FROM practice_sets WHERE task_id NOT IN (SELECT task_id FROM practice_set_questions)"))
    out.push("an empty group of questions on a day");
  if (
    o.n(`SELECT count(*) FROM questions q WHERE
         (SELECT count(*) FROM question_mcq WHERE question_id = q.id) + (SELECT count(*) FROM question_msq WHERE question_id = q.id)
         + (SELECT count(*) FROM question_nat WHERE question_id = q.id) + (SELECT count(*) FROM question_str WHERE question_id = q.id)
         + (SELECT count(*) FROM question_code WHERE question_id = q.id) <> 1`)
  )
    out.push("a question without exactly one answer row");
  const text = (t: string) =>
    o.rows(`SELECT ${t} AS id, stem, explanation FROM ${t === "id" ? "questions" : "questions_fts"} ORDER BY 1`);
  if (!same(text("id"), text("question_id"))) out.push("the search index is out of date");
  return out;
}
/** Checks the rules above, and says which broke. */
export function sound(o: Orbit, after: string): void {
  const p = problems(o);
  ok(!p.length, `${after}: the database is sound${p.length ? ` (${p.join("; ")})` : ""}`);
}

/** Another browser: empty, then given this progress.json. */
export function newSession(progress: string): Orbit {
  const o = new Orbit();
  const r = o.do("backup.import", { text: progress });
  if (!r.ok) throw new Error(`progress.json refused: ${r.errors.join(" ")}`);
  return o;
}

// ------------------------------------------------------------------ files
const q = (id: string, subject: string, topic: string, type: string, difficulty: string, more: object) => ({
  id,
  subject,
  topic,
  type,
  difficulty,
  marks: 1,
  negative_marks: 0,
  text: `Question ${id}`,
  explanation: `Because ${id}.`,
  ...more,
});
const mcq = { options: ["one", "two", "three", "four"], answer: "B" };
/** Two subjects, three topics, every type of question, one mock test of six (code included). */
export const BANK = {
  format: "orbit-questions",
  version: 1,
  name: "Test bank",
  questions: [
    q("a1", "Algebra", "Vectors", "mcq", "easy", { ...mcq, marks: 1, negative_marks: 0.33, tags: ["basics"] }),
    q("a2", "Algebra", "Vectors", "msq", "medium", {
      options: ["one", "two", "three", "four"],
      answer: ["A", "C"],
      marks: 2,
    }),
    q("a3", "Algebra", "Vectors", "nat", "hard", { answer: 2.5, tolerance: 0.1, marks: 2 }),
    q("a4", "Algebra", "Vectors", "mcq", "easy", mcq),
    q("b1", "Algebra", "Matrices", "str", "medium", { answer: ["Rank"], match: "exact" }),
    q("b2", "Algebra", "Matrices", "mcq", "hard", { ...mcq, tags: ["basics", "tricky"] }),
    q("b3", "Algebra", "Matrices", "mcq", "easy", mcq),
    q("c1", "Coding", "Sorting", "code", "medium", { starter: "def sort(a):" }),
    q("c2", "Coding", "Sorting", "mcq", "medium", mcq),
    q("c3", "Coding", "Sorting", "nat", "easy", { answer: 7 }),
    q("m1", "Algebra", "Vectors", "mcq", "easy", { ...mcq, pool: "mock", marks: 1, negative_marks: 0.33 }),
    q("m2", "Algebra", "Matrices", "msq", "medium", {
      options: ["one", "two", "three"],
      answer: ["A", "B"],
      pool: "mock",
      marks: 2,
    }),
    q("m3", "Coding", "Sorting", "nat", "hard", { answer: 10, tolerance: 0.5, pool: "mock", marks: 2 }),
    q("m4", "Coding", "Sorting", "mcq", "easy", { ...mcq, pool: "mock", marks: 1, negative_marks: 0.33 }),
    q("m5", "Coding", "Sorting", "code", "easy", { pool: "mock", marks: 2 }),
  ],
  mocks: [
    {
      name: "Paper 1",
      minutes: 60,
      instructions: "Read each question twice.",
      full_screen: true,
      sections: [
        { name: "Maths", minutes: null, questions: ["m1", "m2", "a1"] },
        { name: "Coding", minutes: 20, questions: ["m3", "m4", "m5"] },
      ],
    },
  ],
};
export const planFile = (ids: (label: string) => string) => ({
  format: "orbit-plan",
  version: 1,
  name: "Test plan",
  description: "Three weeks",
  starts_on: day(-5),
  ends_on: day(15),
  milestones: [
    { name: "Half way", short: "Half", date: day(5), note: "Take stock" },
    { name: "The exam", date: day(15) },
  ],
  days: [
    {
      date: day(-2),
      title: "Vectors",
      kind: "study",
      hours: 3,
      tasks: ["Read chapter 1", "Make notes"],
      questions: [ids("a1"), ids("a2")],
    },
    {
      date: day(-1),
      title: "Matrices",
      kind: "study",
      hours: 2.5,
      note: "Slowly",
      tasks: ["Read chapter 2"],
      questions: [ids("b1")],
    },
    {
      date: day(0),
      title: "Practice",
      kind: "study",
      hours: 4,
      tasks: ["Warm up", "Revise", "Write it down"],
      groups: [
        { name: "First set", questions: [ids("a3"), ids("a4")] },
        { name: "Second set", questions: [ids("b2")] },
      ],
      questions: [ids("b3")],
    },
    { date: day(1), title: "Coding", kind: "light", tasks: ["Sort by hand"], questions: [ids("c2"), ids("c3")] },
    { date: day(3), title: "Mock day", kind: "mock", tasks: ["Take Paper 1"] },
    { date: day(6), title: "Catch up", kind: "buffer", tasks: [] },
    { date: day(15), title: "Exam", kind: "exam", tasks: ["Sleep well"] },
  ],
});
export const routineFile = (ids: (label: string) => string, date = TODAY) => ({
  format: "orbit-routine",
  version: 1,
  date,
  title: "A calm day",
  intro: "Two quests.",
  quests: [
    {
      id: "learn",
      title: "Learn vectors",
      about: "The basics",
      steps: [
        { title: "Watch", minutes: 25, how: "Watch the first part.", points: ["Length", "Direction"] },
        { title: "Practise", minutes: 30, how: "Do these.", questions: [ids("a3"), ids("a4")], group: "First set" },
      ],
    },
    {
      id: "review",
      title: "Review",
      extra: true,
      steps: [{ title: "Talk it out", minutes: 10, how: "Say it aloud." }],
    },
  ],
  schedule: [
    { start: "09:00", end: "09:25", quest: "learn", step: 1 },
    { start: "09:25", end: "09:40", kind: "break", title: "Tea" },
    { start: "09:40", end: "10:10", quest: "learn", step: 2 },
    { start: "10:10", end: "10:20", quest: "review", step: 1 },
  ],
});
/** One of every setting, none of them the default. */
export const CHOSEN = {
  name: "Asha",
  setup_skipped: "1",
  theme: "dark",
  cosmic: "asked",
  ambient: "off",
  routine_reminders: "silent",
  routine_times: "on",
  nudges: "off",
  desktop_notices: "off",
  sounds: "light-rain,nebula",
  sound_volume: "30",
  sound_mix: "on",
  sound_autoplay: "nature",
  strict_days: '[["pl_old@2026-01-05",1,1767600000000]]',
  focus_time: '{"2026-12-10":1500000}',
  buddy: "on",
  day_ends_at: "1",
  lock_hour: "20",
  revisit_days: "6",
  routine_style: "Short sessions.\nVideos first.",
  video_speed: "1.5",
  video_caption_size: "2",
  video_captions: "on",
  video_fullscreen: "on",
  export_plan: "off",
  export_questions: "off",
  export_mistakes: "off",
  export_stats: "off",
  export_routines: "on",
  routines_in_progress: "off",
  export_prompts: "off",
};

// ------------------------------------------------------------------ a full Orbit
export class World extends Orbit {
  /** A question's id in the bank, by its name in BANK. */
  id = (label: string): string =>
    this.rows<{ id: string }>(
      "SELECT id FROM questions WHERE stem = ? ORDER BY retired_at IS NOT NULL",
      `Question ${label}`,
    )[0].id;
  topic = (name: string): string => this.rows<{ id: string }>("SELECT id FROM topics WHERE name = ?", name)[0].id;
  subject = (name: string): string => this.rows<{ id: string }>("SELECT id FROM subjects WHERE name = ?", name)[0].id;
  mock = (name = "Paper 1"): string => this.rows<{ id: string }>("SELECT id FROM v_mocks WHERE name = ?", name)[0].id;
  dayId = (n: number): string =>
    this.rows<{ id: string }>(
      "SELECT d.id FROM v_days d JOIN v_active_plan p ON p.id = d.plan_id WHERE d.on_date = ?",
      day(n),
    )[0].id;
  tasks = (n: number) => this.do("plan.editDay", { dayId: this.dayId(n) })!.tasks;
  links = (n: number) => this.do("plan.editDay", { dayId: this.dayId(n) })!.questions;
  agenda = (n: number) => this.do("dashboard.day", { date: day(n), today: TODAY })!;
  answer = (
    label: string,
    outcome: "correct" | "incorrect" | "skipped",
    timeMs = 1000,
    on: { day?: IsoDate; catchUp?: IsoDate } = {},
  ) => this.do("question.record", { answers: [{ questionId: this.id(label), outcome, timeMs }], ...on });
}
export const clockNow = { today: TODAY, hour: HOUR };

/** A question's form as Manage pack fills it in. */
export const form = (o: World, more: Partial<QuestionForm> = {}): QuestionForm => ({
  type: "mcq",
  topicId: o.topic("Vectors"),
  difficulty: "medium",
  marks: "1",
  negativeMarks: "0",
  text: "A question typed in",
  explanation: "",
  options: ["yes", "no"],
  picked: [0],
  natValue: "",
  natTol: "0",
  strAnswers: "",
  strMatch: "exact",
  strCase: false,
  starter: "",
  tags: "",
  ...more,
});

/** The bank, the plan and today's routine, nothing answered or ticked. */
export function world(): World {
  const o = new World();
  const must = (r: { ok: boolean; errors?: string[]; error?: string }) => {
    if (!r.ok) throw new Error(`setup: ${r.errors?.join(" ") ?? r.error}`);
  };
  must(o.do("pack.import", { text: JSON.stringify(BANK), fileName: "bank.json", fileHash: "bank" }));
  must(o.do("plan.import", { text: JSON.stringify(planFile(o.id)) }));
  must(o.do("routine.save", { text: JSON.stringify(routineFile(o.id)), date: TODAY }));
  return o;
}
