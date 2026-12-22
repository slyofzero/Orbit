// Plan actions on Manage plan (v1's planner header and /planner/edit): Export plan, Link questions (AI prompt in,
// checked reply out), Unlink questions, and the day-by-day editor. Locked days (lib/dashboard.ts dayLock: past days,
// and today after the lock hour) are never changed here; the screen passes `today` and `hour` (AGENTS.md rule 7).
// Named queries (docs/STORAGE.md §2); how to write one: lib/db/queries/index.ts.

import { dayLabel, edited, guarded } from "@/lib/db/queries/restorePoints";
import { read, write } from "@/lib/db/queries/core";
import type { Sql } from "@/lib/db/sql";
import { dayLock } from "@/lib/dashboard";
import { settingsIn } from "@/lib/db/queries/settings";
import { formatDate, type IsoDate } from "@/lib/dates";
import { checkDay, parseDayPatch, splitPatch, type DayForm } from "@/lib/planEdit";
import { LIMITS, planToFile, type PlanFile, type PlanFileDay } from "@/lib/planFile";
import type { PatchInput } from "@/lib/prompts/patchPrompt";
import { parseAdd, parseLinks, readAnswer, type DayLinks, type LinkInput, type LinkRules } from "@/lib/planLinks";
import { mistakePool, setQuestionRevisits } from "@/lib/db/queries/mistakes";
import { PENDING_MAX, pendingPool } from "@/lib/db/queries/catchUp";
import { catchUpWarning, type CatchUpChange } from "@/lib/planEdit";
import type { PlanDayKind, QuestionType, TopicRating } from "@/types/tables";

const MAX_QUESTIONS = 50_000;
const FIND_LIMIT = 8;

type Plan = { id: string; name: string; description: string | null; starts_on: IsoDate; ends_on: IsoDate };
type Clock = { today: IsoDate; hour: number };

const activePlan = (sql: Sql) =>
  sql.get<Plan>("SELECT id, name, description, starts_on, ends_on FROM plans WHERE is_active = 1");
/** Locked for editing, at the lock hour the user chose (setting `lock_hour`; read here: the worker has no copy). */
const isLocked = (sql: Sql, date: IsoDate, c: Clock) =>
  dayLock(date, c.today, c.hour, Number(settingsIn(sql).lock_hour)) === "locked";

/** Sets one day's linked questions to `ids`, in that order. Links that stay keep their ticks (no delete + insert).
 *  With `groups` (Link questions), each link's group becomes groups[id] (none when absent); without (Edit plan's
 *  patch), the groups of links that stay are kept and new links are in none. */
function setDayLinks(sql: Sql, dayId: number, ids: string[], groups?: Record<string, string>): void {
  const have = new Set(
    sql
      .all<{ q: string }>("SELECT question_id AS q FROM plan_day_questions WHERE day_id = ? LIMIT 1000", [dayId])
      .map((r) => r.q),
  );
  const keep = new Set(ids);
  for (const q of have)
    if (!keep.has(q)) sql.run("DELETE FROM plan_day_questions WHERE day_id = ? AND question_id = ?", [dayId, q]);
  ids.forEach((q, k) => {
    const g = groups?.[q] ?? null;
    if (have.has(q) && groups)
      sql.run("UPDATE plan_day_questions SET position = ?, group_name = ? WHERE day_id = ? AND question_id = ?", [
        k + 1,
        g,
        dayId,
        q,
      ]);
    else if (have.has(q))
      sql.run("UPDATE plan_day_questions SET position = ? WHERE day_id = ? AND question_id = ?", [k + 1, dayId, q]);
    else
      sql.run("INSERT INTO plan_day_questions (day_id, question_id, position, group_name) VALUES (?, ?, ?, ?)", [
        dayId,
        q,
        k + 1,
        g,
      ]);
  });
}

/** True when a question can be linked to a day: in the practice pool, not retired, not suspended. */
const canLink = (sql: Sql, id: string) =>
  !!sql.get(
    "SELECT 1 FROM questions WHERE id = ? AND pool = 'practice' AND retired_at IS NULL AND suspended_at IS NULL",
    [id],
  );

/** What an AI reply is checked against (lib/planLinks.ts LinkRules). */
function linkRules(sql: Sql, plan: Plan, c: Clock): LinkRules {
  const dates = sql
    .all<{ d: IsoDate }>("SELECT on_date AS d FROM plan_days WHERE plan_id = ? LIMIT 2000", [plan.id])
    .map((r) => r.d);
  const ids = sql.all<{ id: string; pool: string }>(
    `SELECT id, pool FROM questions WHERE retired_at IS NULL AND suspended_at IS NULL LIMIT ${MAX_QUESTIONS}`,
  );
  return {
    dates: new Set(dates),
    practice: new Set(ids.filter((q) => q.pool === "practice").map((q) => q.id)),
    mock: new Set(ids.filter((q) => q.pool === "mock").map((q) => q.id)),
    locked: new Set(dates.filter((d) => isLocked(sql, d, c))),
  };
}

/** Link questions and Add questions: the plan, its links and the practice bank, for the AI prompt
 *  (lib/planLinks.ts LinkInput). null = no plan. */
function linkInputOf(sql: Sql, c: Clock): LinkInput | null {
  const plan = activePlan(sql);
  if (!plan) return null;
  const rows = sql.all<{
    id: number;
    on_date: IsoDate;
    kind: PlanDayKind;
    hours: number | null;
    title: string | null;
  }>("SELECT id, on_date, kind, hours, title FROM plan_days WHERE plan_id = ? ORDER BY on_date LIMIT 2000", [plan.id]);
  const tasks = new Map<number, string[]>();
  for (const t of sql.all<{ day_id: number; body: string }>(
    `SELECT t.day_id, t.body FROM plan_tasks t JOIN plan_days d ON d.id = t.day_id
     WHERE d.plan_id = ? ORDER BY t.position, t.id LIMIT 50000`,
    [plan.id],
  ))
    tasks.set(t.day_id, [...(tasks.get(t.day_id) ?? []), t.body]);
  const links = new Map<IsoDate, DayLinks>();
  for (const l of sql.all<{ on_date: IsoDate; question_id: string; group_name: string | null }>(
    `SELECT d.on_date, l.question_id, l.group_name FROM plan_day_questions l JOIN plan_days d ON d.id = l.day_id
     WHERE d.plan_id = ? ORDER BY d.on_date, l.position LIMIT 200000`,
    [plan.id],
  )) {
    const day = links.get(l.on_date) ?? { date: l.on_date, questions: [] };
    day.questions.push(l.question_id);
    if (l.group_name) day.groupOf = { ...day.groupOf, [l.question_id]: l.group_name };
    links.set(l.on_date, day);
  }
  const topics = sql.all<{ id: string; name: string; subject: string; rating: TopicRating | null }>(
    `SELECT t.id, t.name, s.name AS subject, r.rating FROM topics t JOIN subjects s ON s.id = t.subject_id
     LEFT JOIN topic_ratings r ON r.topic_id = t.id
     WHERE t.retired_at IS NULL ORDER BY s.position, s.name, t.position, t.name LIMIT 5000`,
  );
  const questions = sql
    .all<{
      id: string;
      topic_id: string;
      type: QuestionType;
      marks: number;
      difficulty: string;
      tags: string | null;
      text: string;
    }>(
      `SELECT q.id, q.topic_id, q.type, q.marks, q.difficulty, substr(q.stem, 1, 600) AS text,
              (SELECT group_concat(g.name, ',') FROM question_tags qt JOIN tags g ON g.id = qt.tag_id
               WHERE qt.question_id = q.id) AS tags
       FROM questions q WHERE q.pool = 'practice' AND q.retired_at IS NULL AND q.suspended_at IS NULL
       ORDER BY q.topic_id, q.created_at, q.rowid LIMIT ${MAX_QUESTIONS}`,
    )
    .map((q) => ({ ...q, tags: q.tags ? q.tags.split(",") : [] }));
  const input: LinkInput = {
    plan: { name: plan.name, description: plan.description },
    days: rows.map((d) => ({
      date: d.on_date,
      kind: d.kind,
      hours: d.hours,
      title: d.title,
      tasks: tasks.get(d.id) ?? [],
    })),
    topics,
    questions,
    current: [...links.values()],
    locked: rows.map((d) => d.on_date).filter((d) => isLocked(sql, d, c)),
  };
  return input;
}

/** Add questions: reads a reply for one locked day of the active plan. null = no plan or no such day. */
function readAdd(sql: Sql, p: Clock & { date: IsoDate; text: string }) {
  const plan = activePlan(sql);
  const day = plan
    ? sql.get<{ id: number }>("SELECT id FROM plan_days WHERE plan_id = ? AND on_date = ?", [plan.id, p.date])
    : undefined;
  if (!plan || !day) return null;
  const fail = (errors: string[], warnings: string[] = []) => ({
    dayId: day.id,
    add: null,
    groupOf: {} as Record<string, string>,
    errors,
    warnings,
  });
  if (!isLocked(sql, p.date, p))
    return fail(["This day is still open: change its questions with **Link questions** or **Edit plan**."]);
  const a = readAnswer(p.text);
  if (a.errors.length) return fail(a.errors, a.warnings);
  const have = sql
    .all<{ q: string }>("SELECT question_id AS q FROM plan_day_questions WHERE day_id = ? LIMIT 1000", [day.id])
    .map((r) => r.q);
  const r = parseAdd(a.value, linkRules(sql, plan, p), p.date, have);
  return { dayId: day.id, add: r.add, groupOf: r.groupOf, errors: r.errors, warnings: [...a.warnings, ...r.warnings] };
}

/** Edit plan, JSON update: reads and checks a patch against the active plan. Only the dates in it can change. */
function readPatch(sql: Sql, plan: Plan, c: Clock, text: string) {
  const parsed = parseDayPatch(text);
  if (!parsed.plan) return { errors: parsed.errors, warnings: parsed.warnings, apply: [] as PlanFileDay[] };
  const s = splitPatch(parsed.plan.days, plan, (d) => isLocked(sql, d, c));
  const warnings = [...parsed.warnings, ...s.warnings];
  if (!s.apply.length)
    return { errors: ["None of the days in this file can be changed (see the notes above)."], warnings, apply: [] };
  return { errors: [] as string[], warnings, apply: s.apply };
}

/** What a patch does to the links of each day it lists with "questions" (a day without it keeps its links): the
 *  ids it will link (`keep`), how many are new and how many go, and the ids that can't be linked (not in the
 *  practice bank; a link the day already has is kept even if since retired). Read before anything is written. */
function patchLinks(sql: Sql, plan: Plan, apply: PlanFileDay[]) {
  const days: { date: IsoDate; keep: string[]; added: number; removed: number; regrouped: number }[] = [];
  const unknown = new Set<string>();
  for (const d of apply) {
    if (!d.hasQuestions) continue;
    const at = sql.get<{ id: number }>("SELECT id FROM plan_days WHERE plan_id = ? AND on_date = ?", [plan.id, d.date]);
    const was = new Map(
      at
        ? sql
            .all<{
              q: string;
              g: string | null;
            }>("SELECT question_id AS q, group_name AS g FROM plan_day_questions WHERE day_id = ? LIMIT 1000", [at.id])
            .map((x) => [x.q, x.g] as const)
        : [],
    );
    const keep = d.questions.filter((q) => was.has(q) || canLink(sql, q));
    const kept = new Set(keep);
    for (const q of d.questions) if (!kept.has(q)) unknown.add(q);
    days.push({
      date: d.date,
      keep,
      added: keep.filter((q) => !was.has(q)).length,
      removed: [...was.keys()].filter((q) => !kept.has(q)).length,
      // links that stay but change group (or leave / join one)
      regrouped: keep.filter((q) => was.has(q) && (was.get(q) ?? null) !== (d.groupOf?.[q] ?? null)).length,
    });
  }
  return { days, unknown: [...unknown] };
}

/** What a patch does to the "mistakes" and "pending" lists of the days that have them (docs/PLANS.md §2c), read before
 *  anything is written. `links`: each day's own links once the patch is applied (`patchLinks`), so a question isn't
 *  caught up on a day that links it anyway.
 *  - mistakes: a listed id must be a mistake (still wrong) of a day before this one; it comes back on this day. A
 *    mistake that came back on the day and is left out of its list (and off every other list) is turned off.
 *  - pending: a listed id must be left undone on a day before this one; the day's list becomes exactly that, and the
 *    question leaves any other day's list. */
function patchCatchUp(sql: Sql, plan: Plan, apply: PlanFileDay[], links: Map<IsoDate, string[]>) {
  const changes = new Map<IsoDate, CatchUpChange>();
  const change = (date: IsoDate) => {
    let c = changes.get(date);
    if (!c) changes.set(date, (c = { date, mistakesAdded: 0, mistakesRemoved: 0, pendingAdded: 0, pendingRemoved: 0 }));
    return c;
  };
  const skipped = {
    mistakes: new Set<string>(),
    early: new Set<string>(),
    pending: new Set<string>(),
    twice: new Set<string>(),
  };
  const revisits = new Map<string, IsoDate | null>();
  const mDays = apply.filter((d) => d.mistakes);
  if (mDays.length) {
    const pool = new Map(mistakePool(sql, plan.id, 20_000).map((m) => [m.id, m]));
    const listed = new Map<string, IsoDate>();
    for (const d of mDays)
      for (const id of d.mistakes!) {
        const m = pool.get(id);
        if (!m) skipped.mistakes.add(id);
        else if (m.day >= d.date) skipped.early.add(id);
        else if (listed.has(id)) skipped.twice.add(id);
        else listed.set(id, d.date);
      }
    for (const d of mDays) {
      for (const m of pool.values())
        if (m.revisit_on === d.date && listed.get(m.id) !== d.date) {
          change(d.date).mistakesRemoved++;
          if (!listed.has(m.id)) revisits.set(m.id, null);
        }
    }
    for (const [id, date] of listed)
      if (pool.get(id)!.revisit_on !== date) {
        revisits.set(id, date);
        change(date).mistakesAdded++;
      }
  }
  const pending = new Map<IsoDate, string[]>();
  const pDays = apply.filter((d) => d.pending);
  if (pDays.length) {
    const last = pDays.reduce((a, d) => (d.date > a ? d.date : a), pDays[0].date);
    const pool = new Map(pendingPool(sql, plan.id, last, 50_000).map((q) => [q.id, q]));
    const taken = new Set<string>();
    for (const d of pDays) {
      const own = new Set(links.get(d.date) ?? []);
      const had = new Set(
        sql
          .all<{ q: string }>(
            `SELECT p.question_id AS q FROM plan_day_pending p JOIN plan_days e ON e.id = p.day_id
             WHERE e.plan_id = ? AND e.on_date = ? LIMIT 1000`,
            [plan.id, d.date],
          )
          .map((r) => r.q),
      );
      const keep: string[] = [];
      for (const id of d.pending!) {
        const q = pool.get(id);
        // one already on the day's list stays even once done, so the day keeps counting it
        if (own.has(id) || (!had.has(id) && (!q || q.days[0] >= d.date))) skipped.pending.add(id);
        else if (taken.has(id)) skipped.twice.add(id);
        else if (keep.length < PENDING_MAX) {
          taken.add(id);
          keep.push(id);
        }
      }
      pending.set(d.date, keep);
      const now = new Set(keep);
      const added = keep.filter((q) => !had.has(q)).length;
      const removed = [...had].filter((q) => !now.has(q)).length;
      if (added) change(d.date).pendingAdded += added;
      if (removed) change(d.date).pendingRemoved += removed;
    }
  }
  return {
    revisits,
    pending,
    changes: [...changes.values()].sort((a, b) => (a.date < b.date ? -1 : 1)),
    warnings: catchUpWarning(skipped),
  };
}

/** Each patched day's own links once the patch is applied: its "questions" list, or the links it keeps. */
function finalLinks(sql: Sql, plan: Plan, apply: PlanFileDay[], keep: { date: IsoDate; keep: string[] }[]) {
  const out = new Map(keep.map((x) => [x.date, x.keep]));
  for (const d of apply)
    if (!out.has(d.date))
      out.set(
        d.date,
        sql
          .all<{ q: string }>(
            `SELECT l.question_id AS q FROM plan_day_questions l JOIN plan_days e ON e.id = l.day_id
             WHERE e.plan_id = ? AND e.on_date = ? LIMIT 1000`,
            [plan.id, d.date],
          )
          .map((r) => r.q),
      );
  return out;
}

/** The warning for ids a patch lists that can't be linked. */
const unknownWarning = (ids: string[]) =>
  `${ids.length} question id(s) aren't in your practice bank, so they won't be linked: ${ids.slice(0, 6).join(", ")}${ids.length > 6 ? ` and ${ids.length - 6} more` : ""}.`;

export const planEditQueries = {
  /** Edit plan, JSON update: the plan and its open (not locked) days with their tasks, for the AI prompt
   *  (lib/prompts/patchPrompt.ts). null = no plan. */
  "plan.patchInput": read(
    [
      "plans",
      "plan_days",
      "plan_tasks",
      "plan_day_questions",
      "plan_question_ticks",
      "plan_day_revisits",
      "question_revisits",
      "plan_day_pending",
      "question_answers",
      "questions",
      "topics",
      "settings",
    ],
    (sql, c: Clock): PatchInput | null => {
      const plan = activePlan(sql);
      if (!plan) return null;
      const rows = sql
        .all<{
          id: number;
          on_date: IsoDate;
          title: string | null;
          kind: PlanDayKind;
          hours: number | null;
          note: string | null;
        }>(
          "SELECT id, on_date, title, kind, hours, note FROM plan_days WHERE plan_id = ? ORDER BY on_date LIMIT 2000",
          [plan.id],
        )
        .filter((d) => !isLocked(sql, d.on_date, c));
      const tasks = new Map<number, string[]>();
      for (const t of sql.all<{ day_id: number; body: string }>(
        `SELECT t.day_id, t.body FROM plan_tasks t JOIN plan_days d ON d.id = t.day_id
       WHERE d.plan_id = ? ORDER BY t.position, t.id LIMIT 50000`,
        [plan.id],
      ))
        tasks.set(t.day_id, [...(tasks.get(t.day_id) ?? []), t.body]);
      const links = new Map<number, string[]>();
      const groupOf = new Map<number, Record<string, string>>(); // the day's link groups, by question id
      for (const l of sql.all<{ day_id: number; question_id: string; group_name: string | null }>(
        `SELECT l.day_id, l.question_id, l.group_name FROM plan_day_questions l JOIN plan_days d ON d.id = l.day_id
         WHERE d.plan_id = ? ORDER BY l.position LIMIT 200000`,
        [plan.id],
      )) {
        links.set(l.day_id, [...(links.get(l.day_id) ?? []), l.question_id]);
        if (l.group_name) groupOf.set(l.day_id, { ...groupOf.get(l.day_id), [l.question_id]: l.group_name });
      }
      const pend = new Map<number, string[]>();
      for (const l of sql.all<{ day_id: number; question_id: string }>(
        `SELECT p.day_id, p.question_id FROM plan_day_pending p JOIN plan_days d ON d.id = p.day_id
         WHERE d.plan_id = ? ORDER BY p.position LIMIT 100000`,
        [plan.id],
      ))
        pend.set(l.day_id, [...(pend.get(l.day_id) ?? []), l.question_id]);
      const mistakes = mistakePool(sql, plan.id, 1000);
      const back = new Map<IsoDate, string[]>();
      for (const m of mistakes) if (m.revisit_on) back.set(m.revisit_on, [...(back.get(m.revisit_on) ?? []), m.id]);
      return {
        plan,
        mistakes,
        pending: pendingPool(sql, plan.id, c.today, 1000),
        days: rows.map((d) => ({
          date: d.on_date,
          title: d.title ?? "Day",
          kind: d.kind,
          hours: d.hours,
          note: d.note,
          tasks: tasks.get(d.id) ?? [],
          questions: links.get(d.id) ?? [],
          ...(groupOf.has(d.id) ? { groupOf: groupOf.get(d.id) } : {}),
          mistakes: back.get(d.on_date) ?? [],
          pending: pend.get(d.id) ?? [],
        })),
      };
    },
  ),

  /** Edit plan, JSON update, step 1: what a pasted / uploaded patch would do, without saving anything: days
   *  updated and added, and each day whose linked questions change (how many added, how many unlinked). */
  "plan.checkPatch": read(
    [
      "plans",
      "plan_days",
      "plan_tasks",
      "plan_day_questions",
      "plan_question_ticks",
      "plan_day_revisits",
      "question_revisits",
      "plan_day_pending",
      "question_answers",
      "questions",
      "topics",
      "settings",
    ],
    (sql, p: Clock & { text: string }) => {
      const plan = activePlan(sql);
      if (!plan) return null;
      const r = readPatch(sql, plan, p, p.text);
      const have = new Set(
        sql
          .all<{ d: IsoDate }>("SELECT on_date AS d FROM plan_days WHERE plan_id = ? LIMIT 2000", [plan.id])
          .map((x) => x.d),
      );
      const updated = r.apply.filter((d) => have.has(d.date)).length;
      const l = patchLinks(sql, plan, r.apply);
      const c = patchCatchUp(sql, plan, r.apply, finalLinks(sql, plan, r.apply, l.days));
      return {
        errors: r.errors,
        warnings: [...r.warnings, ...(l.unknown.length ? [unknownWarning(l.unknown)] : []), ...c.warnings],
        updated,
        added: r.apply.length - updated,
        links: l.days
          .filter((d) => d.added || d.removed || d.regrouped)
          .map(({ date, added, removed, regrouped }) => ({ date, added, removed, regrouped })),
        catchUp: c.changes,
      };
    },
  ),

  /** Edit plan, JSON update, step 2: checks again and writes the listed dates only. A day in the file gets its
   *  title, type, hours, note and tasks from the file (a task with the same text keeps its tick) and its links if
   *  the file has "questions". Every other day, the plan's name and its milestones stay as they are. One transaction. */
  "plan.applyPatch": guarded(
    "updating plan days with JSON",
    write(
      ["plans", "plan_days", "plan_tasks", "plan_day_questions", "question_revisits", "plan_day_pending"],
      (sql, p: Clock & { text: string }) => {
        const plan = activePlan(sql);
        if (!plan) return { ok: false as const, errors: ["There is no plan to update."] };
        const r = readPatch(sql, plan, p, p.text);
        if (r.errors.length) return { ok: false as const, errors: r.errors };
        let updated = 0;
        let added = 0;
        let tasks = 0;
        const l = patchLinks(sql, plan, r.apply); // worked out before any day changes
        const keep = new Map(l.days.map((x) => [x.date, x.keep]));
        const c = patchCatchUp(sql, plan, r.apply, finalLinks(sql, plan, r.apply, l.days));
        for (const d of r.apply) {
          const at = sql.get<{ id: number }>("SELECT id FROM plan_days WHERE plan_id = ? AND on_date = ?", [
            plan.id,
            d.date,
          ]);
          let dayId: number;
          if (at) {
            dayId = at.id;
            sql.run("UPDATE plan_days SET title = ?, kind = ?, hours = ?, note = ? WHERE id = ?", [
              d.title,
              d.kind,
              d.hours,
              d.note,
              dayId,
            ]);
            updated++;
          } else {
            dayId = sql.get<{ id: number }>(
              "INSERT INTO plan_days (plan_id, on_date, title, kind, hours, note) VALUES (?, ?, ?, ?, ?, ?) RETURNING id",
              [plan.id, d.date, d.title, d.kind, d.hours, d.note],
            )!.id;
            added++;
          }
          // tasks: reuse a saved task with the same text (its tick stays), delete the rest, add the new ones
          const old = sql.all<{ id: number; body: string }>(
            "SELECT id, body FROM plan_tasks WHERE day_id = ? ORDER BY position, id LIMIT 100",
            [dayId],
          );
          const ids: (number | null)[] = d.tasks.map((body) => {
            const i = old.findIndex((t) => t.body === body);
            return i < 0 ? null : old.splice(i, 1)[0].id;
          });
          for (const t of old) sql.run("DELETE FROM plan_tasks WHERE id = ?", [t.id]);
          d.tasks.forEach((body, k) => {
            const id = ids[k];
            if (id === null)
              sql.run("INSERT INTO plan_tasks (day_id, position, body) VALUES (?, ?, ?)", [dayId, k + 1, body]);
            else sql.run("UPDATE plan_tasks SET position = ? WHERE id = ?", [k + 1, id]);
          });
          tasks += d.tasks.length;
          const links = keep.get(d.date);
          if (links) setDayLinks(sql, dayId, links, d.groupOf ?? {}); // the entry's groups, or none
          const pend = c.pending.get(d.date);
          if (pend) {
            sql.run("DELETE FROM plan_day_pending WHERE day_id = ?", [dayId]);
            pend.forEach((q, k) => {
              sql.run(
                `DELETE FROM plan_day_pending WHERE question_id = ?
               AND day_id IN (SELECT id FROM plan_days WHERE plan_id = ?)`,
                [q, plan.id],
              );
              sql.run("INSERT INTO plan_day_pending (day_id, question_id, position) VALUES (?, ?, ?)", [
                dayId,
                q,
                k + 1,
              ]);
            });
          }
        }
        if (c.revisits.size) setQuestionRevisits(sql, plan.id, c.revisits);
        sql.run("UPDATE plans SET updated_at = ? WHERE id = ?", [Date.now(), plan.id]);
        const warnings = [...r.warnings, ...(l.unknown.length ? [unknownWarning(l.unknown)] : []), ...c.warnings];
        const linked = l.days.reduce((n, x) => n + x.added, 0);
        const unlinked = l.days.reduce((n, x) => n + x.removed, 0);
        const sum = (k: keyof Omit<CatchUpChange, "date">) => c.changes.reduce((n, x) => n + x[k], 0);
        const mistakes = { added: sum("mistakesAdded"), removed: sum("mistakesRemoved") };
        const pending = { added: sum("pendingAdded"), removed: sum("pendingRemoved") };
        return { ok: true as const, updated, added, tasks, linked, unlinked, mistakes, pending, warnings };
      },
    ),
  ),

  /** Export plan: the active plan as an orbit-plan file (lib/planFile.ts planToFile). null = no plan. */
  "plan.export": read(["plans", "plan_days", "plan_tasks", "plan_day_questions", "milestones"], (sql) => {
    const plan = activePlan(sql);
    if (!plan) return null;
    const days = sql.all<{
      id: number;
      on_date: IsoDate;
      title: string | null;
      kind: PlanDayKind;
      hours: number | null;
      note: string | null;
    }>("SELECT id, on_date, title, kind, hours, note FROM plan_days WHERE plan_id = ? ORDER BY on_date LIMIT 2000", [
      plan.id,
    ]);
    const tasks = new Map<number, string[]>();
    for (const t of sql.all<{ day_id: number; body: string }>(
      `SELECT t.day_id, t.body FROM plan_tasks t JOIN plan_days d ON d.id = t.day_id
       WHERE d.plan_id = ? ORDER BY t.position, t.id LIMIT 50000`,
      [plan.id],
    ))
      tasks.set(t.day_id, [...(tasks.get(t.day_id) ?? []), t.body]);
    const links = new Map<number, string[]>();
    const groupOf = new Map<number, Record<string, string>>(); // the day's link groups, by question id
    for (const l of sql.all<{ day_id: number; question_id: string; group_name: string | null }>(
      `SELECT l.day_id, l.question_id, l.group_name FROM plan_day_questions l JOIN plan_days d ON d.id = l.day_id
       WHERE d.plan_id = ? ORDER BY l.position LIMIT 200000`,
      [plan.id],
    )) {
      links.set(l.day_id, [...(links.get(l.day_id) ?? []), l.question_id]);
      if (l.group_name) groupOf.set(l.day_id, { ...groupOf.get(l.day_id), [l.question_id]: l.group_name });
    }
    const milestones = sql.all<{ name: string; short: string | null; date: IsoDate; note: string | null }>(
      "SELECT name, short, on_date AS date, note FROM milestones WHERE plan_id = ? ORDER BY on_date LIMIT 100",
      [plan.id],
    );
    const file: PlanFile = {
      name: plan.name,
      description: plan.description,
      starts_on: plan.starts_on,
      ends_on: plan.ends_on,
      milestones,
      days: days.map((d) => ({
        date: d.on_date,
        title: d.title ?? "Day",
        kind: d.kind,
        hours: d.hours,
        note: d.note,
        tasks: tasks.get(d.id) ?? [],
        questions: links.get(d.id) ?? [],
        ...(groupOf.has(d.id) ? { groupOf: groupOf.get(d.id) } : {}),
      })),
    };
    return {
      file: planToFile(file),
      name: plan.name,
      days: days.length,
      tasks: [...tasks.values()].reduce((n, t) => n + t.length, 0),
      links: [...links.values()].reduce((n, l) => n + l.length, 0),
    };
  }),

  /** Link questions: the plan, its current links and the practice bank, for the AI prompt (lib/planLinks.ts).
   *  null = no plan. */
  "plan.linkInput": read(
    [
      "plans",
      "plan_days",
      "plan_tasks",
      "plan_day_questions",
      "questions",
      "topics",
      "subjects",
      "topic_ratings",
      "question_tags",
      "tags",
      "settings",
    ],
    (sql, c: Clock) => {
      const input = linkInputOf(sql, c);
      if (!input) return null;
      const open = input.days.length - input.locked.length;
      const linkedOpen = input.current.filter((l) => !input.locked.includes(l.date)).length;
      return { input, open, linkedOpen, lockedLinked: input.current.length - linkedOpen };
    },
  ),

  /** Add questions (planner Practice card, issue #203): a locked day's links stay, but more can be added after
   *  them. The plan and bank for the prompt, the day's links (`have`) and whether the day is locked. null = no plan
   *  or no such day. */
  "plan.addInput": read(
    [
      "plans",
      "plan_days",
      "plan_tasks",
      "plan_day_questions",
      "questions",
      "topics",
      "subjects",
      "topic_ratings",
      "question_tags",
      "tags",
      "settings",
    ],
    (sql, p: Clock & { date: IsoDate }) => {
      const input = linkInputOf(sql, p);
      if (!input || !input.days.some((d) => d.date === p.date)) return null;
      const links: DayLinks = input.current.find((c) => c.date === p.date) ?? { date: p.date, questions: [] };
      return { input, links, locked: input.locked.includes(p.date) };
    },
  ),

  /** Add questions, step 2: checks a pasted reply for one day without saving anything. */
  "plan.checkAdd": read(
    ["plans", "plan_days", "plan_day_questions", "questions", "settings"],
    (sql, p: Clock & { date: IsoDate; text: string }) => {
      const r = readAdd(sql, p);
      return (
        r && {
          errors: r.errors,
          warnings: r.warnings,
          questions: r.add?.length ?? 0,
          groups: new Set(Object.values(r.groupOf)).size,
        }
      );
    },
  ),

  /** Add questions, step 3: appends the new ids after the day's own links. Only a locked day (an open day uses
   *  Link questions or Edit plan); every existing link, its position and its tick stay as they are. One transaction. */
  "plan.addLinks": edited(
    (_, p) => `adding questions to ${formatDate(p.date)}`,
    write(["plan_day_questions"], (sql, p: Clock & { date: IsoDate; text: string }) => {
      const r = readAdd(sql, p);
      if (!r) return { ok: false as const, errors: ["That day isn't in your plan any more."] };
      if (!r.add) return { ok: false as const, errors: r.errors };
      const last = sql.get<{ n: number | null }>("SELECT max(position) AS n FROM plan_day_questions WHERE day_id = ?", [
        r.dayId,
      ]);
      let pos = last?.n ?? 0;
      for (const q of r.add)
        sql.run("INSERT INTO plan_day_questions (day_id, question_id, position, group_name) VALUES (?, ?, ?, ?)", [
          r.dayId,
          q,
          ++pos,
          r.groupOf[q] ?? null,
        ]);
      return { ok: true as const, added: r.add.length, warnings: r.warnings };
    }),
  ),

  /** Link questions, step 2: checks a pasted AI reply against the plan and bank without saving anything. */
  "plan.checkLinks": read(["plans", "plan_days", "questions", "settings"], (sql, p: Clock & { text: string }) => {
    const plan = activePlan(sql);
    if (!plan) return null;
    const a = readAnswer(p.text);
    if (a.errors.length) return { errors: a.errors, warnings: a.warnings, days: 0, questions: 0, groups: 0 };
    const r = parseLinks(a.value, linkRules(sql, plan, p));
    return {
      errors: r.errors,
      warnings: [...a.warnings, ...r.warnings],
      days: r.days,
      questions: r.questions,
      groups: r.groups,
    };
  }),

  /** Link questions, step 3: checks the reply again and makes it the links of every open day: a day in the reply
   *  gets exactly its questions, an open day left out loses its links. Locked days keep theirs. One transaction. */
  "plan.applyLinks": guarded(
    "linking questions",
    write(["plan_day_questions"], (sql, p: Clock & { text: string }) => {
      const plan = activePlan(sql);
      if (!plan) return { ok: false as const, errors: ["There is no plan to link questions to."] };
      const a = readAnswer(p.text);
      if (a.errors.length) return { ok: false as const, errors: a.errors };
      const r = parseLinks(a.value, linkRules(sql, plan, p));
      if (!r.links) return { ok: false as const, errors: r.errors };
      const want = new Map(r.links.map((l) => [l.date, l]));
      const days = sql.all<{ id: number; on_date: IsoDate }>(
        "SELECT id, on_date FROM plan_days WHERE plan_id = ? LIMIT 2000",
        [plan.id],
      );
      let cleared = 0;
      for (const d of days) {
        if (isLocked(sql, d.on_date, p)) continue;
        const l = want.get(d.on_date);
        const ids = l?.questions ?? [];
        if (!ids.length && sql.get("SELECT 1 FROM plan_day_questions WHERE day_id = ? LIMIT 1", [d.id])) cleared++;
        setDayLinks(sql, d.id, ids, l?.groupOf ?? {});
      }
      return {
        ok: true as const,
        days: r.days,
        questions: r.questions,
        groups: r.groups,
        cleared,
        warnings: [...a.warnings, ...r.warnings],
      };
    }),
  ),

  /** Unlink questions: removes the links of every open day of the plan. Locked days keep theirs (and their ticks). */
  "plan.unlinkAll": guarded(
    "unlinking questions",
    write(["plan_day_questions"], (sql, c: Clock) => {
      const plan = activePlan(sql);
      if (!plan) return { days: 0, links: 0, kept: 0 };
      const days = sql.all<{ id: number; on_date: IsoDate; n: number }>(
        `SELECT d.id, d.on_date, count(*) AS n FROM plan_days d JOIN plan_day_questions l ON l.day_id = d.id
       WHERE d.plan_id = ? GROUP BY d.id LIMIT 2000`,
        [plan.id],
      );
      let links = 0;
      let n = 0;
      let kept = 0;
      for (const d of days) {
        if (isLocked(sql, d.on_date, c)) {
          kept++;
          continue;
        }
        links += sql.run("DELETE FROM plan_day_questions WHERE day_id = ?", [d.id]);
        n++;
      }
      return { days: n, links, kept };
    }),
    { changed: (r) => r.links > 0 },
  ),

  /** Unlink this day (planner): removes one open day's linked questions. A locked day is refused. Returns what it
   *  removed (links and their ticks), so Undo (`plan.relinkDay`) can put the day back exactly. */
  "plan.unlinkDay": edited(
    (sql, p) => dayLabel(sql, "unlinking questions from", p.dayId),
    write(["plan_day_questions"], (sql, p: Clock & { dayId: number }) => {
      const plan = activePlan(sql);
      const day = plan
        ? sql.get<{ on_date: IsoDate }>("SELECT on_date FROM plan_days WHERE id = ? AND plan_id = ?", [
            p.dayId,
            plan.id,
          ])
        : undefined;
      if (!day) return { ok: false as const, error: "That day isn't in your plan any more." };
      if (isLocked(sql, day.on_date, p))
        return { ok: false as const, error: "This day is locked, so its questions stay." };
      const links = sql.all<{ question_id: string; position: number; group_name: string | null }>(
        "SELECT question_id, position, group_name FROM plan_day_questions WHERE day_id = ? ORDER BY position LIMIT 1000",
        [p.dayId],
      );
      const ticks = sql.all<{ question_id: string; answer_id: number; done_at: number }>(
        "SELECT question_id, answer_id, done_at FROM plan_question_ticks WHERE day_id = ? LIMIT 1000",
        [p.dayId],
      );
      sql.run("DELETE FROM plan_day_questions WHERE day_id = ?", [p.dayId]); // ticks go with them (cascade)
      return { ok: true as const, dayId: p.dayId, links, ticks };
    }),
  ),

  /** Undo of Unlink this day: puts the links and their ticks back. Questions or answers deleted since are skipped. */
  "plan.relinkDay": write(
    ["plan_day_questions", "plan_question_ticks"],
    (
      sql,
      p: Clock & {
        dayId: number;
        links: { question_id: string; position: number; group_name?: string | null }[];
        ticks: { question_id: string; answer_id: number; done_at: number }[];
      },
    ) => {
      const plan = activePlan(sql);
      const day = plan
        ? sql.get<{ on_date: IsoDate }>("SELECT on_date FROM plan_days WHERE id = ? AND plan_id = ?", [
            p.dayId,
            plan.id,
          ])
        : undefined;
      if (!day) return { ok: false as const, error: "That day isn't in your plan any more." };
      if (isLocked(sql, day.on_date, p))
        return { ok: false as const, error: "This day is locked now, so it can't change." };
      for (const l of p.links.slice(0, 1000))
        sql.run(
          `INSERT INTO plan_day_questions (day_id, question_id, position, group_name)
           SELECT ?, id, ?, ? FROM questions WHERE id = ?
             AND NOT EXISTS (SELECT 1 FROM plan_day_questions WHERE day_id = ? AND question_id = ?)`,
          [p.dayId, l.position, l.group_name ?? null, l.question_id, p.dayId, l.question_id],
        );
      for (const t of p.ticks.slice(0, 1000))
        sql.run(
          `INSERT INTO plan_question_ticks (day_id, question_id, answer_id, done_at)
           SELECT ?, ?, a.id, ? FROM question_answers a
           WHERE a.id = ? AND EXISTS (SELECT 1 FROM plan_day_questions WHERE day_id = ? AND question_id = ?)
             AND NOT EXISTS (SELECT 1 FROM plan_question_ticks WHERE day_id = ? AND question_id = ?)`,
          [p.dayId, t.question_id, t.done_at, t.answer_id, p.dayId, t.question_id, p.dayId, t.question_id],
        );
      const links = sql.get<{ n: number }>("SELECT count(*) AS n FROM plan_day_questions WHERE day_id = ?", [
        p.dayId,
      ])!.n;
      return { ok: true as const, links };
    },
  ),

  /** Edit plan: the plan's details and every day with its task and question counts. null = no plan. */
  "plan.editDays": read(["plans", "plan_days", "plan_tasks", "plan_day_questions"], (sql) => {
    const plan = activePlan(sql);
    if (!plan) return null;
    const days = sql.all<{
      id: number;
      on_date: IsoDate;
      title: string | null;
      kind: PlanDayKind;
      hours: number | null;
      tasks: number;
      questions: number;
    }>(
      `SELECT d.id, d.on_date, d.title, d.kind, d.hours,
              (SELECT count(*) FROM plan_tasks t WHERE t.day_id = d.id) AS tasks,
              (SELECT count(*) FROM plan_day_questions q WHERE q.day_id = d.id) AS questions
       FROM plan_days d WHERE d.plan_id = ? ORDER BY d.on_date LIMIT 2000`,
      [plan.id],
    );
    return { plan, days };
  }),

  /** Edit plan: one day as the editor needs it, with which tasks are ticked and which questions are done. */
  "plan.editDay": read(
    ["plan_days", "plan_tasks", "plan_task_ticks", "plan_day_questions", "plan_question_ticks", "questions", "topics"],
    (sql, p: { dayId: number }) => {
      const day = sql.get<{
        id: number;
        on_date: IsoDate;
        title: string | null;
        kind: PlanDayKind;
        hours: number | null;
        note: string | null;
      }>("SELECT id, on_date, title, kind, hours, note FROM plan_days WHERE id = ?", [p.dayId]);
      if (!day) return null;
      const tasks = sql
        .all<{ id: number; body: string; done: number }>(
          `SELECT t.id, t.body, EXISTS (SELECT 1 FROM plan_task_ticks k WHERE k.task_id = t.id) AS done
           FROM plan_tasks t WHERE t.day_id = ? ORDER BY t.position, t.id LIMIT 100`,
          [p.dayId],
        )
        .map((t) => ({ ...t, done: !!t.done }));
      const questions = sql
        .all<{ id: string; stem: string | null; topic: string | null; done: number }>(
          `SELECT l.question_id AS id, substr(q.stem, 1, 300) AS stem, t.name AS topic,
                  EXISTS (SELECT 1 FROM plan_question_ticks k WHERE k.day_id = l.day_id AND k.question_id = l.question_id) AS done
           FROM plan_day_questions l LEFT JOIN questions q ON q.id = l.question_id LEFT JOIN topics t ON t.id = q.topic_id
           WHERE l.day_id = ? ORDER BY l.position LIMIT ${LIMITS.questions + 50}`,
          [p.dayId],
        )
        .map((q) => ({ ...q, done: !!q.done }));
      return { day, tasks, questions };
    },
  ),

  /** Edit plan: practice questions to add to a day, found by id or text (`search`), or looked up by `ids`
   *  (pasted links). Only questions that can be linked: practice pool, not retired or suspended. */
  "plan.findQuestions": read(["questions", "topics"], (sql, p: { search: string; ids?: string[] }) => {
    const cols =
      "SELECT q.id, substr(q.stem, 1, 300) AS stem, t.name AS topic FROM questions q JOIN topics t ON t.id = q.topic_id";
    const base = "q.pool = 'practice' AND q.retired_at IS NULL AND q.suspended_at IS NULL";
    type Hit = { id: string; stem: string; topic: string };
    if (p.ids) {
      const ids = p.ids.slice(0, LIMITS.questions);
      if (!ids.length) return [];
      const found = sql.all<Hit>(
        `${cols} WHERE ${base} AND q.id IN (${ids.map(() => "?").join(",")}) LIMIT ${LIMITS.questions}`,
        ids,
      );
      const by = new Map(found.map((h) => [h.id, h]));
      return ids.flatMap((id) => by.get(id) ?? []);
    }
    const needle = p.search.trim().toLowerCase();
    if (!needle) return [];
    return sql.all<Hit>(
      `${cols} WHERE ${base} AND (instr(lower(q.id), ?) > 0 OR instr(lower(q.stem), ?) > 0 OR instr(lower(t.name), ?) > 0)
       ORDER BY lower(q.id) = ? DESC, t.position, q.created_at, q.rowid LIMIT ${FIND_LIMIT}`,
      [needle, needle, needle, needle],
    );
  }),

  /** Edit plan: saves one day (checked again with lib/planEdit.ts checkDay). Tasks keep their id, so ticks follow
   *  them; a removed task takes its tick with it. Locked days are refused. One transaction. */
  "plan.saveDay": edited(
    (sql, p) => dayLabel(sql, "editing", p.dayId),
    write(
      ["plans", "plan_days", "plan_tasks", "plan_day_questions"],
      (sql, p: Clock & { dayId: number; form: DayForm }) => {
        const at = sql.get<{ on_date: IsoDate }>("SELECT on_date FROM plan_days WHERE id = ?", [p.dayId]);
        if (!at) return { ok: false as const, errors: ["That day is gone. Reload the page."] };
        if (isLocked(sql, at.on_date, p))
          return { ok: false as const, errors: ["This day is locked, so it can't be changed any more."] };
        const { day, errors } = checkDay(p.form);
        if (!day) return { ok: false as const, errors };
        const own = new Set(
          sql.all<{ id: number }>("SELECT id FROM plan_tasks WHERE day_id = ? LIMIT 100", [p.dayId]).map((t) => t.id),
        );
        if (day.tasks.some((t) => t.id !== null && !own.has(t.id)))
          return { ok: false as const, errors: ["A task belongs to another day. Reload the page and try again."] };
        // links: only questions that can be linked, or ones this day links already (kept even if since retired)
        const linked = new Set(
          sql
            .all<{
              q: string;
            }>("SELECT question_id AS q FROM plan_day_questions WHERE day_id = ? LIMIT 1000", [p.dayId])
            .map((r) => r.q),
        );
        const questions = day.questions.filter((id) => linked.has(id) || canLink(sql, id));
        sql.run("UPDATE plan_days SET title = ?, kind = ?, hours = ?, note = ? WHERE id = ?", [
          day.title,
          day.kind,
          day.hours,
          day.note,
          p.dayId,
        ]);
        const keep = new Set(day.tasks.flatMap((t) => (t.id === null ? [] : [t.id])));
        for (const id of own) if (!keep.has(id)) sql.run("DELETE FROM plan_tasks WHERE id = ?", [id]);
        day.tasks.forEach((t, k) => {
          if (t.id === null)
            sql.run("INSERT INTO plan_tasks (day_id, position, body) VALUES (?, ?, ?)", [p.dayId, k + 1, t.body]);
          else sql.run("UPDATE plan_tasks SET position = ?, body = ? WHERE id = ?", [k + 1, t.body, t.id]);
        });
        setDayLinks(sql, p.dayId, questions);
        sql.run("UPDATE plans SET updated_at = ? WHERE id = (SELECT plan_id FROM plan_days WHERE id = ?)", [
          Date.now(),
          p.dayId,
        ]);
        return {
          ok: true as const,
          date: at.on_date,
          tasks: day.tasks.length,
          questions: questions.length,
          dropped: day.questions.length - questions.length,
        };
      },
    ),
  ),

  /** Edit plan: adds a day on a free date inside the plan (v1: titled "New day", with one task to edit). */
  "plan.addDay": edited(
    (_, p) => `adding ${formatDate(p.date)}`,
    write(["plan_days", "plan_tasks"], (sql, p: { date: IsoDate }) => {
      const plan = activePlan(sql);
      if (!plan) return { ok: false as const, error: "There is no plan to add a day to." };
      if (p.date < plan.starts_on || p.date > plan.ends_on)
        return { ok: false as const, error: "Pick a date inside the plan's dates." };
      if (sql.get("SELECT 1 FROM plan_days WHERE plan_id = ? AND on_date = ?", [plan.id, p.date]))
        return { ok: false as const, error: "That date is already in your plan. Open it in the list to edit it." };
      const dayId = sql.get<{ id: number }>(
        "INSERT INTO plan_days (plan_id, on_date, title, kind) VALUES (?, ?, 'New day', 'study') RETURNING id",
        [plan.id, p.date],
      )!.id;
      sql.run("INSERT INTO plan_tasks (day_id, position, body) VALUES (?, 1, 'New task')", [dayId]);
      return { ok: true as const, dayId };
    }),
  ),

  /** Edit plan: deletes a day with its tasks, links and ticks (cascade). Answers are kept. Locked days are refused. */
  "plan.deleteDay": edited(
    (sql, p) => dayLabel(sql, "deleting", p.dayId),
    write(["plan_days"], (sql, p: Clock & { dayId: number }) => {
      const at = sql.get<{ on_date: IsoDate }>("SELECT on_date FROM plan_days WHERE id = ?", [p.dayId]);
      if (!at) return { ok: false as const, error: "That day is gone already." };
      if (isLocked(sql, at.on_date, p))
        return { ok: false as const, error: "This day is locked, so it can't be deleted." };
      sql.run("DELETE FROM plan_days WHERE id = ?", [p.dayId]);
      return { ok: true as const, date: at.on_date };
    }),
  ),

  /** Edit plan: the plan's name and description (the words the Link questions prompt hands the AI). */
  "plan.saveDetails": edited(
    "editing the plan's details",
    write(["plans"], (sql, p: { name: string; description: string }) => {
      const name = p.name.trim();
      const description = p.description.trim();
      if (!name) return { ok: false as const, error: "Give the plan a name." };
      if (name.length > LIMITS.name)
        return { ok: false as const, error: `The name is longer than ${LIMITS.name} characters.` };
      if (description.length > LIMITS.description)
        return { ok: false as const, error: `The description is longer than ${LIMITS.description} characters.` };
      const n = sql.run("UPDATE plans SET name = ?, description = ?, updated_at = ? WHERE is_active = 1", [
        name,
        description || null,
        Date.now(),
      ]);
      return n ? { ok: true as const } : { ok: false as const, error: "There is no plan to rename." };
    }),
  ),
};
