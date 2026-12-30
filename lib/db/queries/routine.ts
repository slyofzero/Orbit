// Day routines (docs/PLANS.md §6): one day broken into quests and a timeline, pasted from an AI chat on the Planner's
// Routine view, and the steps ticked off in it. Named queries (docs/STORAGE.md §2); how to write one:
// lib/db/queries/index.ts. The file's rules are in lib/routineFile.ts; the prompt is lib/prompts/routinePrompt.ts.

import { edited } from "@/lib/db/queries/restorePoints";
import { read, write } from "@/lib/db/queries/core";
import { dueMistakes } from "@/lib/db/queries/mistakes";
import { SITTING_MAX, load } from "@/lib/db/queries/question";
import { settingsIn } from "@/lib/db/queries/settings";
import type { Sql } from "@/lib/db/sql";
import { formatDate, type IsoDate } from "@/lib/dates";
import type { RoutinePromptInput, RoutinePromptQuestion } from "@/lib/prompts/routinePrompt";
import type { TopicQuestions } from "@/lib/questions";
import { applyRoutineEdit, type RoutineEditSummary } from "@/lib/routineEdit";
import {
  parseRoutineFile,
  readSavedRoutine,
  stepKey,
  stepKeys,
  type Routine,
  type RoutineParse,
} from "@/lib/routineFile";
import type { AnswerOutcome, Difficulty, QuestionType } from "@/types/tables";

type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });

/** What a question tile shows. `result` = the latest answer given on or after the routine's date (any screen), so a
 *  tile shows what happened since the day began, not an answer from weeks ago. */
export interface RoutineQuestionInfo {
  id: string;
  type: QuestionType;
  difficulty: Difficulty;
  marks: number;
  topic: string;
  stem: string; // its start, for the tile's one line
  suspended: boolean;
  result: AnswerOutcome | null;
  linked: boolean; // one of the date's own plan questions (they are grouped on the day's practice page; the rest aren't)
}
export interface RoutineData {
  routine: Routine;
  savedAt: number;
  done: string[]; // step keys ticked (lib/routineFile.ts stepKey)
  questions: Record<string, RoutineQuestionInfo>; // every question the routine names that still exists
}
/** `routine.remove`'s answer: everything needed to put it back (`routine.restore`, the toast's Undo). */
export interface RemovedRoutine {
  date: IsoDate;
  routine: string;
  savedAt: number;
  ticks: { step: string; done_at: number }[];
}

/** How many later plan days the prompt lists, so the AI can say where a question that doesn't fit today belongs. */
const UPCOMING_DAYS = 5;
/** Plan days before the date the prompt lists, so the AI sees what came just before. */
const RECENT_DAYS = 3;
/** Milestones from the date on that the prompt lists. */
const MILESTONES = 5;
/** How much of a question's text the prompt carries (the prompt shortens them further if it gets too long). */
const PROMPT_STEM = 3000;

/** Questions for the prompt, in full: text and options, never the answer. `from` = the FROM … WHERE … ORDER BY
 *  part, with `q` the questions table. */
function promptQuestions(sql: Sql, from: string, params: (string | number)[]): RoutinePromptQuestion[] {
  const ids = sql.all<{ id: string }>(`SELECT q.id ${from} LIMIT 3000`, params).map((r) => r.id);
  const rank = new Map(ids.map((id, i) => [id, i]));
  const rows: RoutinePromptQuestion[] = [];
  for (let i = 0; i < ids.length; i += 500) rows.push(...promptRows(sql, ids.slice(i, i + 500)));
  return rows.sort((x, y) => (rank.get(x.id) ?? 0) - (rank.get(y.id) ?? 0));
}

function promptRows(sql: Sql, ids: string[]): RoutinePromptQuestion[] {
  return sql
    .all<{
      id: string;
      subject: string;
      topic: string;
      type: string;
      difficulty: string;
      marks: number;
      stem: string;
      options: string | null;
      latest: AnswerOutcome | null;
    }>(
      `SELECT q.id, coalesce(s.name, '') AS subject, coalesce(t.name, '') AS topic, q.type, q.difficulty, q.marks,
              substr(q.stem, 1, ${PROMPT_STEM}) AS stem,
              coalesce((SELECT options FROM question_mcq WHERE question_id = q.id),
                       (SELECT options FROM question_msq WHERE question_id = q.id)) AS options,
              (SELECT outcome FROM question_answers a WHERE a.question_id = q.id AND a.outcome <> 'skipped'
               ORDER BY a.recorded_at DESC, a.rowid DESC LIMIT 1) AS latest
       FROM v_questions q LEFT JOIN topics t ON t.id = q.topic_id LEFT JOIN subjects s ON s.id = t.subject_id
       WHERE q.id IN (${ids.map(() => "?").join(",")})`,
      ids,
    )
    .map((q) => ({
      id: q.id,
      subject: q.subject,
      topic: q.topic,
      type: q.type,
      difficulty: q.difficulty,
      marks: q.marks,
      text: q.stem,
      options: q.options ? (JSON.parse(q.options) as string[]) : [],
      picture: /!\[[^\]\n]*\]\(img:/.test(q.stem + (q.options ?? "")),
      result: q.latest === "correct" ? ("right" as const) : q.latest === "incorrect" ? ("wrong" as const) : null,
    }));
}

/** When `date` starts (midnight IST), in Unix ms. */
const dayStart = (date: IsoDate) => Date.parse(`${date}T00:00:00+05:30`);

/** The saved routine of a date, or null. Stored already checked, so it is read back as it is. */
function stored(sql: Sql, date: IsoDate): { routine: Routine; savedAt: number } | null {
  const row = sql.get<{ routine: string; saved_at: number }>(
    "SELECT routine, saved_at FROM day_routines WHERE on_date = ?",
    [date],
  );
  return row ? { routine: readSavedRoutine(JSON.parse(row.routine)), savedAt: row.saved_at } : null;
}

/** Ids that may go in a routine: any question not deleted (practice or mock-only; a sitting shows them all). */
function knownIds(sql: Sql, text: string): Set<string> {
  const ids = [...new Set(text.match(/[A-Za-z0-9_-]{3,64}/g) ?? [])];
  const out = new Set<string>();
  for (let i = 0; i < ids.length; i += 500) {
    const part = ids.slice(i, i + 500);
    for (const r of sql.all<{ id: string }>(
      `SELECT id FROM v_questions WHERE retired_at IS NULL AND id IN (${part.map(() => "?").join(",")})`,
      part,
    ))
      out.add(r.id);
  }
  return out;
}

/** The day's own questions (active plan): a routine should put every one of them in a step. */
function linkedIds(sql: Sql, date: IsoDate): string[] {
  return sql
    .all<{ id: string }>(
      `SELECT l.question_id AS id FROM v_day_questions l JOIN v_days d ON d.id = l.day_id
       JOIN v_active_plan pl ON pl.id = d.plan_id
       JOIN v_questions q ON q.id = l.question_id AND q.retired_at IS NULL
       WHERE d.on_date = ? LIMIT 2000`,
      [date],
    )
    .map((r) => r.id);
}

function check(sql: Sql, text: string, date: IsoDate): RoutineParse {
  const known = knownIds(sql, text);
  return parseRoutineFile(text, { date, known: (id) => known.has(id), linked: linkedIds(sql, date) });
}

type StoredTick = { step: string; done_at: number };
const ticksOf = (sql: Sql, date: IsoDate) =>
  sql.all<StoredTick>("SELECT step, done_at FROM day_routine_ticks WHERE on_date = ? LIMIT 2000", [date]);

/** An edit file (lib/routineEdit.ts) worked out against the date's saved routine; saves nothing. */
function edit(sql: Sql, text: string, date: IsoDate) {
  const s = stored(sql, date);
  if (!s) return { ok: false as const, errors: ["This day has no routine to edit any more."] };
  const known = knownIds(sql, `${text} ${JSON.stringify(s.routine)}`);
  return applyRoutineEdit(text, s.routine, {
    date,
    savedAt: s.savedAt,
    known: (id) => known.has(id),
    linked: linkedIds(sql, date),
    done: ticksOf(sql, date).map((t) => t.step),
  });
}

function putTicks(sql: Sql, date: IsoDate, ticks: readonly StoredTick[]) {
  sql.run("DELETE FROM day_routine_ticks WHERE on_date = ?", [date]);
  for (const t of ticks.slice(0, 2000))
    sql.run("INSERT OR IGNORE INTO day_routine_ticks (on_date, step, done_at) VALUES (?, ?, ?)", [
      date,
      t.step,
      t.done_at,
    ]);
}

export const routineQueries = {
  /** The Routine view: the date's routine, its ticks and its questions (null = none saved). */
  "routine.get": read(
    [
      "day_routines",
      "day_routine_ticks",
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "topics",
      "question_answers",
      "plans",
      "plan_days",
      "plan_day_kinds",
      "tasks",
      "practice_sets",
      "practice_set_questions",
    ],
    (sql, p: { date: IsoDate }): RoutineData | null => {
      const s = stored(sql, p.date);
      if (!s) return null;
      const done = sql
        .all<{
          step: string;
        }>("SELECT step FROM day_routine_ticks WHERE on_date = ? ORDER BY step LIMIT 2000", [p.date])
        .map((r) => r.step);
      const ids = [...new Set(s.routine.quests.flatMap((q) => q.steps.flatMap((st) => st.questions)))].slice(0, 2000);
      const questions: Record<string, RoutineQuestionInfo> = {};
      for (let i = 0; i < ids.length; i += 500) {
        const part = ids.slice(i, i + 500);
        const rows = sql.all<Omit<RoutineQuestionInfo, "suspended" | "linked"> & { suspended: number; linked: number }>(
          `SELECT q.id, q.type, q.difficulty, q.marks, coalesce(t.name, '') AS topic, substr(q.stem, 1, 400) AS stem,
                  q.suspended_at IS NOT NULL AS suspended,
                  (SELECT outcome FROM question_answers a WHERE a.question_id = q.id AND a.recorded_at >= ?
                   ORDER BY a.recorded_at DESC, a.rowid DESC LIMIT 1) AS result,
                  EXISTS (SELECT 1 FROM v_day_questions l JOIN v_days d ON d.id = l.day_id
                          JOIN v_active_plan pl ON pl.id = d.plan_id
                          WHERE l.question_id = q.id AND d.on_date = ?) AS linked
           FROM v_questions q LEFT JOIN topics t ON t.id = q.topic_id
           WHERE q.retired_at IS NULL AND q.id IN (${part.map(() => "?").join(",")})`,
          [dayStart(p.date), p.date, ...part],
        );
        for (const r of rows) questions[r.id] = { ...r, suspended: r.suspended === 1, linked: r.linked === 1 };
      }
      return { routine: s.routine, savedAt: s.savedAt, done, questions };
    },
  ),

  /** A sitting of the exact questions named by one routine step (/practice/day?date=&routine=<quest:step>), in the
   *  step's order. When `only` is "other", leaves out the day's own linked questions (those open via &group=).
   *  Answers recorded before the routine's date start cleared so overdue mistakes are redone cold. */
  "routine.sitting": read(
    [
      "day_routines",
      "plans",
      "plan_days",
      "plan_day_kinds",
      "tasks",
      "practice_sets",
      "practice_set_questions",
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "question_mcq",
      "question_msq",
      "question_nat",
      "question_str",
      "question_code",
      "question_answers",
    ],
    (sql, p: { date: IsoDate; quest: string; step: number; only?: "other" }): TopicQuestions => {
      const s = stored(sql, p.date);
      const q = s?.routine.quests.find((item) => item.id === p.quest);
      const st = q?.steps[p.step];
      if (!q || !st) return { topic: null, items: [] };
      const topic = { id: `${p.date}:${stepKey(p.quest, p.step)}`, name: st.title, subject_name: q.title };
      const excluded = p.only === "other" ? new Set(linkedIds(sql, p.date)) : null;
      const seen = new Set<string>();
      const ids: string[] = [];
      for (const id of st.questions) {
        if (seen.has(id) || excluded?.has(id)) continue;
        seen.add(id);
        ids.push(id);
        if (ids.length >= SITTING_MAX) break;
      }
      if (!ids.length) return { topic, items: [] };
      const rank = new Map(ids.map((id, i) => [id, i]));
      const start = dayStart(p.date);
      const items = load(sql, `q.retired_at IS NULL AND q.id IN (${ids.map(() => "?").join(",")})`, ids, "")
        .map((x) =>
          x.lastAt != null && x.lastAt >= start ? x : { ...x, latest: null, lastOutcome: null, lastAt: null },
        )
        .sort((a, b) => rank.get(a.question.id)! - rank.get(b.question.id)!);
      return { topic, items };
    },
  ),

  /** A date's routine and ticks alone, for the reminders that run on every page (components/app/RoutineReminder.tsx):
   *  unlike `routine.get` it isn't read again after every answer. */
  "routine.timeline": read(
    ["day_routines", "day_routine_ticks"],
    (sql, p: { date: IsoDate }): Pick<RoutineData, "routine" | "done"> | null => {
      const s = stored(sql, p.date);
      return s && { routine: s.routine, done: ticksOf(sql, p.date).map((t) => t.step) };
    },
  ),

  /** Which dates have a routine, for the week strip (a list: every list has a LIMIT). */
  "routine.dates": read(["day_routines"], (sql, p: { from: IsoDate; to: IsoDate }): IsoDate[] =>
    sql
      .all<{
        on_date: IsoDate;
      }>("SELECT on_date FROM day_routines WHERE on_date BETWEEN ? AND ? ORDER BY on_date LIMIT 400", [p.from, p.to])
      .map((r) => r.on_date),
  ),

  /** Everything the AI prompt needs about a date (lib/prompts/routinePrompt.ts), except the clock, which the screen
   *  adds: the plan's day, its tasks with ticks, its linked questions and the mistakes due (each in full: text and
   *  options, never the answer), the next plan days, and any routine already saved. The prompt must hold everything:
   *  it is pasted into a plain web AI chat that can't look anything up (AGENTS.md rule 9). */
  "routine.promptData": read(
    [
      "settings",
      "plans",
      "milestones",
      "plan_days",
      "plan_day_kinds",
      "tasks",
      "practice_sets",
      "task_ticks",
      "practice_set_questions",
      "practice_set_ticks",
      "plan_day_revisits",
      "question_revisits",
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "question_mcq",
      "question_msq",
      "topics",
      "subjects",
      "question_answers",
      "day_routines",
    ],
    (
      sql,
      p: { date: IsoDate },
    ): Pick<
      RoutinePromptInput,
      "plan" | "day" | "questions" | "mistakes" | "recent" | "upcoming" | "current" | "savedAt" | "style"
    > => {
      const active = sql.get<{
        id: string;
        name: string;
        description: string | null;
        starts_on: IsoDate;
        ends_on: IsoDate;
      }>("SELECT id, name, description, starts_on, ends_on FROM v_active_plan");
      const day = active
        ? sql.get<{ id: string; title: string | null; kind: string; hours: number | null; note: string | null }>(
            "SELECT id, title, kind, hours, note FROM v_days WHERE plan_id = ? AND on_date = ?",
            [active.id, p.date],
          )
        : undefined;
      const tasksOf = (dayId: string) =>
        sql
          .all<{ body: string; done: number }>(
            `SELECT t.body, EXISTS (SELECT 1 FROM task_ticks k WHERE k.task_id = t.id) AS done
             FROM v_day_tasks t WHERE t.day_id = ? ORDER BY t.position LIMIT 500`,
            [dayId],
          )
          .map((t) => ({ text: t.body, done: t.done === 1 }));
      const questions = day
        ? promptQuestions(
            sql,
            `FROM v_day_questions l JOIN v_questions q ON q.id = l.question_id
             WHERE l.day_id = ? AND q.retired_at IS NULL AND q.suspended_at IS NULL ORDER BY l.position`,
            [day.id],
          )
        : [];
      const due = dueMistakes(sql, p.date).map((m) => m.id);
      const mistakes = due.length
        ? promptQuestions(sql, `FROM v_questions q WHERE q.id IN (${due.map(() => "?").join(",")})`, due)
        : [];
      const upcoming = active
        ? sql
            .all<{ id: string; on_date: IsoDate; title: string | null; kind: string; hours: number | null }>(
              `SELECT id, on_date, title, kind, hours FROM v_days WHERE plan_id = ? AND on_date > ?
               ORDER BY on_date LIMIT ${UPCOMING_DAYS}`,
              [active.id, p.date],
            )
            .map((d) => ({
              date: d.on_date,
              title: d.title,
              kind: d.kind,
              hours: d.hours,
              tasks: tasksOf(d.id)
                .filter((t) => !t.done)
                .map((t) => t.text),
              topics: sql
                .all<{ topic: string; n: number }>(
                  `SELECT coalesce(t.name, 'No topic') AS topic, count(*) AS n
                   FROM v_day_questions l JOIN v_questions q ON q.id = l.question_id LEFT JOIN topics t ON t.id = q.topic_id
                   WHERE l.day_id = ? AND q.retired_at IS NULL AND q.suspended_at IS NULL
                   GROUP BY t.name ORDER BY n DESC LIMIT 30`,
                  [d.id],
                )
                .map((t) => `${t.topic} (${t.n})`),
            }))
        : [];
      const recent = active
        ? sql
            .all<{ id: string; on_date: IsoDate; title: string | null }>(
              `SELECT id, on_date, title FROM v_days WHERE plan_id = ? AND on_date < ?
               ORDER BY on_date DESC LIMIT ${RECENT_DAYS}`,
              [active.id, p.date],
            )
            .reverse()
            .map((d) => {
              const tasks = tasksOf(d.id);
              return { date: d.on_date, title: d.title, done: tasks.filter((t) => t.done).length, tasks: tasks.length };
            })
        : [];
      const saved = stored(sql, p.date);
      return {
        plan: active
          ? {
              name: active.name,
              description: active.description,
              startsOn: active.starts_on,
              endsOn: active.ends_on,
              milestones: sql.all<{ name: string; date: IsoDate; note: string | null }>(
                `SELECT name, on_date AS date, note FROM milestones WHERE plan_id = ? AND on_date >= ?
                 ORDER BY on_date LIMIT ${MILESTONES}`,
                [active.id, p.date],
              ),
            }
          : null,
        recent,
        style: settingsIn(sql).routine_style,
        day: day
          ? { title: day.title, kind: day.kind, hours: day.hours, note: day.note, tasks: tasksOf(day.id) }
          : null,
        questions,
        mistakes,
        upcoming,
        current: saved?.routine ?? null,
        savedAt: saved?.savedAt ?? null,
      };
    },
  ),

  /** Checks a pasted routine for the preview (the same check `routine.save` runs again before saving). Question ids
   *  that aren't in the bank are left out with a warning. */
  "routine.check": read(
    [
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "plans",
      "plan_days",
      "plan_day_kinds",
      "tasks",
      "practice_sets",
      "practice_set_questions",
    ],
    (sql, p: { text: string; date: IsoDate }): RoutineParse => check(sql, p.text, p.date),
  ),

  /** Saves a routine on a date, replacing the one there. Ticks on steps that are still there (same quest id, same
   *  step number) stay; the rest go. Refuses anything the check refuses. */
  "routine.save": edited(
    (_, p) => `saving the routine of ${formatDate(p.date)}`,
    write(
      ["day_routines", "day_routine_ticks"],
      (sql, p: { text: string; date: IsoDate }): { ok: true; warnings: string[]; kept: number } | Fail => {
        const r = check(sql, p.text, p.date);
        if (!r.routine) return fail(r.errors[0] ?? "The routine couldn't be read.");
        sql.run(
          `INSERT INTO day_routines (on_date, routine, saved_at) VALUES (?, ?, ?)
         ON CONFLICT (on_date) DO UPDATE SET routine = excluded.routine, saved_at = excluded.saved_at`,
          [p.date, JSON.stringify(r.routine), Date.now()],
        );
        const keys = new Set(stepKeys(r.routine));
        const ticks = sql.all<{ step: string }>("SELECT step FROM day_routine_ticks WHERE on_date = ? LIMIT 2000", [
          p.date,
        ]);
        let kept = 0;
        for (const t of ticks)
          if (keys.has(t.step)) kept++;
          else sql.run("DELETE FROM day_routine_ticks WHERE on_date = ? AND step = ?", [p.date, t.step]);
        return { ok: true, warnings: r.warnings, kept };
      },
    ),
  ),

  /** Checks an edit of part of the saved routine (lib/routineEdit.ts) and says what it would change. */
  "routine.checkEdit": read(
    [
      "day_routines",
      "day_routine_ticks",
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "plans",
      "plan_days",
      "plan_day_kinds",
      "tasks",
      "practice_sets",
      "practice_set_questions",
    ],
    (
      sql,
      p: { text: string; date: IsoDate },
    ): { ok: true; warnings: string[]; summary: RoutineEditSummary } | { ok: false; errors: string[] } => {
      const r = edit(sql, p.text, p.date);
      return r.ok ? { ok: true, warnings: r.result.warnings, summary: r.result.summary } : r;
    },
  ),

  /** Applies an edit file to the saved routine. Every tick follows its step to the step's new number; ticks of steps
   *  taken out go. Returns what was there (`previous`) and the new version, for the toast's Undo. */
  "routine.applyEdit": edited(
    (_, p) => `editing the routine of ${formatDate(p.date)}`,
    write(
      ["day_routines", "day_routine_ticks"],
      (
        sql,
        p: { text: string; date: IsoDate },
      ): { ok: true; previous: RemovedRoutine; savedAt: number } | { ok: false; errors: string[] } => {
        const r = edit(sql, p.text, p.date);
        if (!r.ok) return r;
        const row = sql.get<{ routine: string; saved_at: number }>(
          "SELECT routine, saved_at FROM day_routines WHERE on_date = ?",
          [p.date],
        )!;
        const ticks = ticksOf(sql, p.date);
        const savedAt = Math.max(Date.now(), row.saved_at + 1); // always a new version: edit files name it
        sql.run("UPDATE day_routines SET routine = ?, saved_at = ? WHERE on_date = ?", [
          JSON.stringify(r.result.routine),
          savedAt,
          p.date,
        ]);
        const to = new Map(r.result.ticks.map((t) => [t.from, t.to]));
        putTicks(
          sql,
          p.date,
          ticks.flatMap((t) => (to.has(t.step) ? [{ ...t, step: to.get(t.step)! }] : [])),
        );
        return {
          ok: true,
          previous: { date: p.date, routine: row.routine, savedAt: row.saved_at, ticks },
          savedAt,
        };
      },
    ),
  ),

  /** Undo for `routine.applyEdit`: the routine and ticks from before it, unless the routine has changed since. */
  "routine.undoEdit": write(
    ["day_routines", "day_routine_ticks"],
    (sql, p: { previous: RemovedRoutine; savedAt: number }): boolean => {
      const { date, routine, savedAt, ticks } = p.previous;
      if (!sql.get("SELECT 1 FROM day_routines WHERE on_date = ? AND saved_at = ?", [date, p.savedAt])) return false;
      sql.run("UPDATE day_routines SET routine = ?, saved_at = ? WHERE on_date = ?", [routine, savedAt, date]);
      putTicks(sql, date, ticks);
      return true;
    },
  ),

  /** Removes a date's routine and its ticks. Returns them, so the toast's Undo can put them back. */
  "routine.remove": edited(
    (_, p) => `removing the routine of ${formatDate(p.date)}`,
    write(["day_routines"], (sql, p: { date: IsoDate }): RemovedRoutine | null => {
      const row = sql.get<{ routine: string; saved_at: number }>(
        "SELECT routine, saved_at FROM day_routines WHERE on_date = ?",
        [p.date],
      );
      if (!row) return null;
      const ticks = sql.all<{ step: string; done_at: number }>(
        "SELECT step, done_at FROM day_routine_ticks WHERE on_date = ? LIMIT 2000",
        [p.date],
      );
      sql.run("DELETE FROM day_routines WHERE on_date = ?", [p.date]);
      return { date: p.date, routine: row.routine, savedAt: row.saved_at, ticks };
    }),
  ),

  /** Undo for `routine.remove`: puts the routine and its ticks back, unless another one was saved on the date since. */
  "routine.restore": write(["day_routines", "day_routine_ticks"], (sql, p: RemovedRoutine): boolean => {
    if (sql.get("SELECT 1 FROM day_routines WHERE on_date = ?", [p.date])) return false;
    sql.run("INSERT INTO day_routines (on_date, routine, saved_at) VALUES (?, ?, ?)", [p.date, p.routine, p.savedAt]);
    for (const t of p.ticks.slice(0, 2000))
      sql.run("INSERT OR IGNORE INTO day_routine_ticks (on_date, step, done_at) VALUES (?, ?, ?)", [
        p.date,
        t.step,
        t.done_at,
      ]);
    return true;
  }),

  /** Ticks a step done, or unticks it. Only steps of the saved routine can be ticked. */
  "routine.tick": write(
    ["day_routine_ticks"],
    (sql, p: { date: IsoDate; step: string; done: boolean }): { ok: true } | Fail => {
      const s = stored(sql, p.date);
      if (!s || !stepKeys(s.routine).includes(p.step)) return fail("This step isn't in the day's routine any more.");
      if (p.done)
        sql.run("INSERT OR IGNORE INTO day_routine_ticks (on_date, step, done_at) VALUES (?, ?, ?)", [
          p.date,
          p.step,
          Date.now(),
        ]);
      else sql.run("DELETE FROM day_routine_ticks WHERE on_date = ? AND step = ?", [p.date, p.step]);
      return { ok: true };
    },
  ),
};
