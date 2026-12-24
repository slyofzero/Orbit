// Changing part of a saved day routine with a JSON file ("orbit-routine-edit", version 1): Planner → Routine → Edit
// with JSON (components/routine/RoutineEdit.tsx, docs/PLANS.md §5f). The file holds only what changes; whatever it
// leaves out stays. The prompt that asks an AI for it is lib/prompts/routineEditPrompt.ts.
//
//   { "format": "orbit-routine-edit", "version": 1, "date": "2026-12-14", "saved_at": 1765700000000,
//     "title": "…", "intro": "…", "notes": [ … ],                      // the day itself
//     "quests": [ { "id": "sql-core", "about": "…",                     // an id the routine has: only these fields change
//                   "steps": [ { "was": 1 },                            // the quest's whole list of steps, in order:
//                              { "was": 2, "minutes": 30 },             //   "was" = the step's number now
//                              { "title": "Talk it out", "how": "…" } ] },  // no "was" = a new step
//                 { "id": "new-one", "position": 2, "title": "…", "steps": [ … ] },   // a new id: a new quest
//                 { "id": "old-one", "delete": true } ],
//     "schedule": [ … ] }                                               // the whole timeline, with the NEW step numbers
//
// "was" is what keeps a tick (saved per step number) and the timeline on their step when steps are added, moved or
// taken out. "saved_at" says which saved version the numbers are of: a file made from an older one is refused.
// The change is put into the routine's own file and that goes through parseRoutineFile, so an edit has the same rules
// as a whole routine. Pure: no database, no React.

import type { IsoDate } from "@/lib/dates";
import {
  ROUTINE_FORMAT,
  parseRoutineFile,
  parseTime,
  readPastedJson,
  routineToFile,
  stepKey,
  type Routine,
  type RoutineRules,
  type RoutineStep,
} from "@/lib/routineFile";

export const ROUTINE_EDIT_FORMAT = "orbit-routine-edit";
export const ROUTINE_EDIT_VERSION = 1;

/** Which part of the routine an edit file is made for. The reader takes any part from any file. */
export type RoutineEditScope =
  | { kind: "all" }
  | { kind: "timeline" }
  | { kind: "quest"; quest: string }
  | { kind: "step"; quest: string; step: number }; // step: its index, from 0

export interface RoutineEditSummary {
  nothing: boolean; // the routine would stay exactly as it is
  day: string[]; // what changes about the day itself: "title", "quests in a new order"…
  quests: { title: string; state: "changed" | "added" | "removed"; changes: string[] }[];
  timeline: { slots: number; before: number } | null; // null = the same slots on the same steps
  ticksLost: number; // ticked steps that are taken out
}
export interface RoutineEditResult {
  routine: Routine; // the whole routine after the edit
  warnings: string[]; // only those the edit causes
  summary: RoutineEditSummary;
  ticks: { from: string; to: string }[]; // each step still there: its key before and after
}
export interface RoutineEditRules extends Omit<RoutineRules, "date"> {
  date: IsoDate; // the day the routine is saved on
  savedAt: number;
  done?: readonly string[]; // ticked step keys
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

const DAY_FIELDS = ["title", "intro", "notes"] as const;
const QUEST_FIELDS = ["title", "about", "extra"] as const;
const STEP_FIELDS = ["title", "minutes", "how", "links", "points", "checks", "questions", "group", "prompt"] as const;
const FIELD_NAME: Record<(typeof STEP_FIELDS)[number], string> = {
  title: "title",
  minutes: "minutes",
  how: "how to tackle it",
  links: "videos and links",
  points: "key ideas",
  checks: "self-checks",
  questions: "questions",
  group: "group name",
  prompt: "prompt to copy",
};

/** The routine's part as an edit file: every step says its number now ("was"). For one step, the quest's other steps
 *  are there as { "was", "title" } only, so the list is complete. */
export function routineEditFile(r: Routine, date: IsoDate, savedAt: number, scope: RoutineEditScope): Obj {
  const f = routineToFile(r);
  const head = { format: ROUTINE_EDIT_FORMAT, version: ROUTINE_EDIT_VERSION, date, saved_at: savedAt };
  if (scope.kind === "timeline") return { ...head, schedule: f.schedule ?? [] };
  const quests = f.quests
    .filter((q) => scope.kind === "all" || q.id === scope.quest)
    .map((q) => ({
      ...q,
      steps: q.steps.map((s, i) =>
        scope.kind === "step" && i !== scope.step ? { was: i + 1, title: s.title } : { was: i + 1, ...s },
      ),
    }));
  if (scope.kind !== "all") return { ...head, quests };
  return {
    ...head,
    title: f.title,
    ...(f.intro ? { intro: f.intro } : {}),
    quests,
    ...(f.schedule ? { schedule: f.schedule } : {}),
    ...(f.notes ? { notes: f.notes } : {}),
  };
}

/** `base` with the fields `raw` gives. null (or an empty list) clears a field; one left out stays. */
function withFields(base: Obj, raw: Obj, fields: readonly string[]): Obj {
  const out = { ...base };
  for (const k of fields) if (k in raw) out[k] = raw[k];
  return out;
}

/** A slot as text, to tell whether a file gives the timeline back untouched. */
const slotId = (s: unknown) =>
  isObj(s)
    ? [
        parseTime(s.start),
        parseTime(s.end),
        s.quest ?? "",
        s.quest ? (s.step ?? 1) : (s.kind ?? "free"),
        s.title ?? "",
      ].join("|")
    : "";

/** Reads an edit file against the saved routine and works out the routine after it. Changes nothing. */
export function applyRoutineEdit(
  input: unknown,
  current: Routine,
  rules: RoutineEditRules,
): { ok: true; result: RoutineEditResult } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const refused = () => ({ ok: false as const, errors });
  const read = readPastedJson(input);
  if ("error" in read) return { ok: false, errors: [read.error] };
  const data = read.data;
  if (!isObj(data))
    return { ok: false, errors: [`The edit must be one JSON object: { "format": "${ROUTINE_EDIT_FORMAT}", … }.`] };
  if (data.format === ROUTINE_FORMAT)
    return {
      ok: false,
      errors: [
        "This is a whole routine, not an edit. To replace the day's routine with it, use **Plan again** at the bottom of this dialog.",
      ],
    };
  if (data.format !== ROUTINE_EDIT_FORMAT)
    return {
      ok: false,
      errors: [
        `This isn't a routine edit: "format" must be "${ROUTINE_EDIT_FORMAT}" (it is ${JSON.stringify(data.format ?? null)}).`,
      ],
    };
  if (data.version !== undefined && data.version !== ROUTINE_EDIT_VERSION)
    errors.push(`This edit is version ${JSON.stringify(data.version)}; Orbit reads version ${ROUTINE_EDIT_VERSION}.`);
  if (data.date != null && data.date !== rules.date)
    errors.push(`This edit was made for ${JSON.stringify(data.date)}, but the day you have open is ${rules.date}.`);
  else if (data.saved_at != null && Number(data.saved_at) !== rules.savedAt)
    errors.push(
      "The routine has changed since this edit was made, so its step numbers may be wrong. Copy the prompt (or download the JSON) again and redo the edit from there.",
    );
  if (data.quests != null && !Array.isArray(data.quests)) errors.push('"quests" must be a list [ … ].');
  if (data.schedule != null && !Array.isArray(data.schedule)) errors.push('"schedule" must be a list [ … ].');
  if (errors.length) return refused();

  // ----- the quests: deleted, changed, added -----
  const file = routineToFile(current);
  const now = new Map(file.quests.map((q) => [q.id, q as unknown as Obj & { steps: Obj[] }]));
  const next = new Map<string, Obj>(now);
  const moved = new Map<string, string>(); // a step's key before → after, for the steps still there
  for (const q of current.quests) q.steps.forEach((_, i) => moved.set(stepKey(q.id, i), stepKey(q.id, i)));
  const forget = (id: string) => now.get(id)?.steps.forEach((_, i) => moved.delete(stepKey(id, i)));
  const listed: string[] = []; // the quests the file keeps or adds, in its order
  const positions: { id: string; at: number }[] = [];
  const seen = new Set<string>();

  ((data.quests as unknown[] | null | undefined) ?? []).forEach((raw, i) => {
    const w = `Quest ${i + 1} of the edit`;
    if (!isObj(raw)) return errors.push(`${w} must be an object { "id": …, … }.`);
    const id = typeof raw.id === "string" ? raw.id.trim() : "";
    if (!id) return errors.push(`${w} has no "id".`);
    if (seen.has(id)) return errors.push(`The quest "${id}" is in the edit twice. List it once.`);
    seen.add(id);
    const old = now.get(id);
    if (raw.delete === true) {
      if (!old) return errors.push(`The edit deletes the quest "${id}", which isn't in the routine.`);
      next.delete(id);
      return forget(id);
    }
    if (!old && raw.title === undefined && raw.steps === undefined)
      return errors.push(
        `The quest "${id}" isn't in the routine (it has ${[...now.keys()].map((k) => `"${k}"`).join(", ")}). A new quest needs a "title" and "steps".`,
      );
    if (raw.position != null) {
      if (typeof raw.position !== "number" || !Number.isInteger(raw.position) || raw.position < 1)
        return errors.push(`The quest "${id}": "position" must be a whole number from 1.`);
      positions.push({ id, at: raw.position });
    }
    listed.push(id);
    const quest = withFields(old ?? { id }, raw, QUEST_FIELDS);
    if (raw.steps !== undefined) {
      if (!Array.isArray(raw.steps)) return errors.push(`The quest "${id}": "steps" must be a list [ … ].`);
      quest.steps = readSteps(id, raw.steps, old?.steps ?? []);
    }
    next.set(id, quest);
  });

  function readSteps(quest: string, raw: unknown[], old: Obj[]): unknown[] {
    const keys = new Map<number, number>(); // step index before → after
    // a hand-written file may forget every "was": then a step with the same title is the same step
    const byTitle = !raw.some((s) => isObj(s) && s.was != null);
    const steps: unknown[] = [];
    raw.forEach((s, i) => {
      if (!isObj(s)) return void steps.push(s); // parseRoutineFile says what's wrong with it
      if (s.delete === true) return;
      const w = `The quest "${quest}", step ${i + 1} of the edit`;
      let was = -1;
      if (s.was != null) {
        if (typeof s.was !== "number" || !Number.isInteger(s.was) || s.was < 1 || s.was > old.length)
          return void errors.push(
            old.length
              ? `${w}: "was" must be the number of a step the quest has now, from 1 to ${old.length} (it is ${JSON.stringify(s.was)}). Leave it out for a new step.`
              : `${w}: a new quest's steps have no "was".`,
          );
        was = s.was - 1;
        if (keys.has(was)) return void errors.push(`${w}: "was": ${s.was} is used twice. A copied step has no "was".`);
      } else if (byTitle) was = old.findIndex((o, j) => o.title === s.title && !keys.has(j));
      if (was >= 0) keys.set(was, steps.length);
      steps.push(withFields(was >= 0 ? old[was] : {}, s, STEP_FIELDS));
    });
    old.forEach((_, i) => {
      const to = keys.get(i);
      if (to === undefined) moved.delete(stepKey(quest, i));
      else moved.set(stepKey(quest, i), stepKey(quest, to));
    });
    return steps;
  }
  if (errors.length) return refused();

  // ----- their order: a file that lists every quest sets it; then each "position" -----
  const kept = [...now.keys()].filter((id) => next.has(id));
  let order = kept.every((id) => listed.includes(id)) ? [...listed] : [...next.keys()];
  if (positions.length) {
    order = order.filter((id) => !positions.some((p) => p.id === id));
    for (const p of [...positions].sort((a, b) => a.at - b.at)) order.splice(p.at - 1, 0, p.id);
  }

  // ----- the timeline: given whole, or the slots follow their steps -----
  const slots = (file.schedule ?? []) as Obj[];
  let lostSlots = 0;
  const follow = () =>
    slots.flatMap((s) => {
      if (!s.quest) return [s];
      const to = moved.get(stepKey(String(s.quest), Number(s.step) - 1));
      if (to === undefined) return (lostSlots++, []);
      return [{ ...s, step: Number(to.slice(to.lastIndexOf(":") + 1)) + 1 }];
    });
  const given = data.schedule as unknown[] | null | undefined;
  const untouched = given === undefined || same((given ?? []).map(slotId), slots.map(slotId));
  const schedule = untouched ? follow() : (given ?? []);

  // ----- the whole routine through the normal check -----
  const check = { known: rules.known, linked: rules.linked };
  const before = parseRoutineFile(file, check);
  const base = before.routine ?? current;
  const after = parseRoutineFile(
    { ...withFields(file, data, DAY_FIELDS), quests: order.map((id) => next.get(id)), schedule },
    check,
  );
  if (!after.routine) return { ok: false, errors: after.errors };
  const routine = after.routine;

  const warnings = after.warnings.filter((w) => !before.warnings.includes(w));
  if (lostSlots)
    warnings.unshift(
      `${plural(lostSlots, "time slot")} of steps that are taken out ${lostSlots === 1 ? "goes" : "go"} too, which leaves a gap in the timeline.`,
    );
  return {
    ok: true,
    result: {
      routine,
      warnings,
      summary: summarize(base, routine, moved, rules.done ?? []),
      ticks: [...moved].map(([from, to]) => ({ from, to })),
    },
  };
}

function summarize(
  a: Routine,
  b: Routine,
  moved: ReadonlyMap<string, string>,
  done: readonly string[],
): RoutineEditSummary {
  const origin = new Map([...moved].map(([from, to]) => [to, from]));
  const old = new Map(a.quests.map((q) => [q.id, q]));
  const quests: RoutineEditSummary["quests"] = [];
  for (const q of b.quests) {
    const o = old.get(q.id);
    if (!o) {
      const n = q.steps.length;
      quests.push({ title: q.title, state: "added", changes: [`${plural(n, "step")}`] });
      continue;
    }
    const changes: string[] = [];
    if (o.title !== q.title) changes.push("title");
    if (o.about !== q.about) changes.push("description");
    if (o.extra !== q.extra) changes.push(q.extra ? "now extra work" : "now plan work");
    const froms: number[] = [];
    q.steps.forEach((s, i) => {
      const key = origin.get(stepKey(q.id, i));
      if (key === undefined) return void changes.push(`new step ${i + 1} **${s.title}**`);
      const from = Number(key.slice(key.lastIndexOf(":") + 1));
      froms.push(from);
      const fields = STEP_FIELDS.filter((f) => !same(o.steps[from][f as keyof RoutineStep], s[f as keyof RoutineStep]));
      if (fields.length) changes.push(`step ${i + 1} **${s.title}**: ${fields.map((f) => FIELD_NAME[f]).join(", ")}`);
    });
    if (froms.some((f, i) => i > 0 && f < froms[i - 1])) changes.push("steps in a new order");
    o.steps.forEach((s, i) => {
      if (!froms.includes(i)) changes.push(`takes out step **${s.title}**`);
    });
    if (changes.length) quests.push({ title: q.title, state: "changed", changes });
  }
  for (const q of a.quests)
    if (!b.quests.some((x) => x.id === q.id))
      quests.push({ title: q.title, state: "removed", changes: [plural(q.steps.length, "step")] });

  const day: string[] = [];
  if (a.title !== b.title) day.push("title");
  if (a.intro !== b.intro) day.push("intro");
  if (!same(a.notes, b.notes)) day.push("notes");
  const stay = b.quests.filter((q) => old.has(q.id)).map((q) => q.id);
  const was = a.quests.filter((q) => stay.includes(q.id)).map((q) => q.id);
  if (!same(stay, was)) day.push("quests in a new order");

  // the old slots on their steps' new numbers: the same ones = the timeline didn't change
  const followed = a.schedule.map((s) => {
    const to = s.quest === null ? null : moved.get(stepKey(s.quest, s.step ?? 0));
    return to ? { ...s, step: Number(to.slice(to.lastIndexOf(":") + 1)) } : s;
  });
  const timeline = same(followed, b.schedule) ? null : { slots: b.schedule.length, before: a.schedule.length };
  return {
    nothing: !quests.length && !day.length && !timeline,
    day,
    quests,
    timeline,
    ticksLost: done.filter((k) => !moved.has(k)).length,
  };
}
