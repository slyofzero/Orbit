// The day routine file ("orbit-routine", version 1): one day broken into quests, written by an AI chat from the prompt
// in lib/prompts/routinePrompt.ts and pasted into the Planner's Routine view (docs/PLANS.md §6). Orbit checks it here
// before anything is saved (AGENTS.md rule 5), in the screen and again in the worker (query `routine.save`).
//
//   { "format": "orbit-routine", "version": 1, "date": "2026-12-14",
//     "title": "…", "intro": "…",
//     "quests": [ { "id": "sql-core", "title": "…", "about": "…", "extra": false,
//                   "steps": [ { "title": "Study", "minutes": 25, "how": "…",
//                                "links": [ { "title": "…", "url": "https://…", "note": "…",
//                                             "parts": [ { "from": "12:40", "to": "27:05", "note": "…" },
//                                                        { "from": "31:00", "to": "35:10", "optional": true } ] } ],
//                                "points": ["…"], "checks": [ { "q": "…", "a": "…" } ],
//                                "questions": ["q_…"], "prompt": "…" } ] } ],
//     "schedule": [ { "start": "13:00", "end": "13:25", "quest": "sql-core", "step": 1 },
//                   { "start": "14:15", "end": "14:55", "kind": "meal", "title": "Lunch" } ],
//     "notes": [ { "title": "…", "body": "…" } ] }
//
// The quests are the heart of it: the main things to do, each broken into steps, and every step says how to tackle
// it. The schedule is optional: work slots point at a quest's step (numbered from 1 in the file), the other slots are
// breaks, meals, fixed events or free time. A time earlier than the slot before it is read as after midnight.
// A link is one video (or page): a video names its parts to watch ("parts": "from" / "to", M:SS or H:MM:SS, "optional"
// for extra parts shown in pink). A YouTube video plays inside Orbit with its parts marked on the bar and Next / Previous
// part buttons (components/ui/VideoClip.tsx). Links in one step to the same YouTube video are merged into one link
// with all their parts (owner's rule, 14 Dec 2026: one player per video, not one per stretch of it). A link with a
// plain "from" / "to" (routines from before "parts") is read as a link with one part.
// Every text is markdown + LaTeX. Pure: no database, no React.

import { isIsoDate, type IsoDate } from "@/lib/dates";
import { repairBackslashes } from "@/lib/planFile";
import { youtubeId } from "@/lib/video";

export const ROUTINE_FORMAT = "orbit-routine";
export const ROUTINE_VERSION = 1;

export const ROUTINE_LIMITS = {
  title: 160,
  intro: 1500,
  quests: 20,
  questId: 40,
  questTitle: 200,
  about: 1500,
  steps: 12,
  stepTitle: 80,
  groupWords: 4,
  group: 60,
  minutes: 600,
  how: 3000,
  links: 12,
  parts: 20,
  partNote: 600,
  linkTitle: 200,
  url: 2000,
  linkNote: 600,
  points: 15,
  point: 600,
  checks: 12,
  check: 600,
  questions: 200,
  prompt: 6000,
  slots: 120,
  slotTitle: 160,
  notes: 20,
  noteTitle: 120,
  noteBody: 1500,
} as const;

const MAX_ERRORS = 12;
/** Times run on past midnight up to this hour (a slot can't start or end later than 30:00, 6 AM the next morning). */
const LATEST_HOUR = 30;

export const SLOT_KINDS = ["work", "break", "meal", "event", "free"] as const;
export type SlotKind = (typeof SLOT_KINDS)[number];

/** A stretch of a video to watch (seconds); `to` null = to the end. Same shape as lib/video.ts VideoPart. */
export interface RoutinePart {
  from: number;
  to: number | null;
  optional: boolean; // extra, worth it if there's time: pink on the player's bar
  note: string | null; // what this part covers
}
export interface RoutineLink {
  title: string; // a video: a title for the whole of what to watch in it
  url: string;
  note: string | null; // what to watch or read in it, and why
  parts: RoutinePart[]; // in order of "from"; empty = the whole thing
}
export interface RoutineCheck {
  q: string; // a self-check: think, then flip
  a: string;
}
export interface RoutineStep {
  title: string;
  minutes: number | null;
  how: string; // how to tackle it
  links: RoutineLink[];
  points: string[]; // key ideas, or talking points for a step with a prompt
  checks: RoutineCheck[];
  questions: string[]; // Orbit question ids, in order
  /** the short name (at most 4 words) of this step's group on the day's practice page (absent in routines saved
   *  before: the group is then "Quest · Step") */
  group: string | null;
  prompt: string | null; // text to copy into an AI chat for this step
}
export interface RoutineQuest {
  id: string;
  title: string;
  about: string | null;
  extra: boolean; // work outside the plan
  steps: RoutineStep[];
}
export interface RoutineSlot {
  start: number; // minutes after the day's midnight; may run past 24:00
  end: number;
  kind: SlotKind;
  quest: string | null; // work slots: the quest's id…
  step: number | null; // …and the step's index, from 0
  title: string | null; // other slots: what it is
}
export interface Routine {
  date: IsoDate | null; // the date the AI planned it for (informational: it is saved on the day it is pasted on)
  title: string;
  intro: string | null;
  quests: RoutineQuest[];
  schedule: RoutineSlot[];
  notes: { title: string; body: string }[];
}

export interface RoutineParse {
  routine: Routine | null; // null = refused; see errors
  errors: string[];
  warnings: string[];
}

export interface RoutineRules {
  /** the day it is being saved on: a different "date" in the file gets a warning */
  date?: IsoDate;
  /** which question ids exist (practice bank or not): others are dropped with a warning. Leave out to keep all. */
  known?: (id: string) => boolean;
  /** the day's linked question ids: any that no step names get a warning (they'd be left over on the practice page) */
  linked?: readonly string[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** "13:05" → 785; "24:30" → 1470. Null if it isn't a time. */
export function parseTime(s: unknown): number | null {
  if (typeof s !== "string") return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > LATEST_HOUR || min > 59 || (h === LATEST_HOUR && min > 0)) return null;
  return h * 60 + min;
}

/** A place in a video: "12:40" → 760, "1:02:05" → 3725, or a whole number of seconds. Null if it isn't one. */
export function parseClip(v: unknown): number | null {
  if (typeof v === "number") return Number.isInteger(v) && v >= 0 && v < 86400 ? v : null;
  if (typeof v !== "string") return null;
  const m = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/.exec(v.trim());
  if (!m) return null;
  const h = Number(m[1] ?? 0);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  if (sec > 59 || (m[1] !== undefined && min > 59)) return null;
  return h * 3600 + min * 60 + sec;
}

/** 760 → "12:40", 3725 → "1:02:05". */
export function clipTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const ss = String(sec % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** The part to watch, for the screen: "12:40 to 27:05 · 15 min", "from 12:40", "up to 27:05". */
export function clipRange(from: number | null | undefined, to: number | null | undefined): string {
  if (from != null && to != null)
    return `${clipTime(from)} to ${clipTime(to)} · ${hoursMinutes(Math.max(1, Math.round((to - from) / 60)))}`;
  if (from != null) return `from ${clipTime(from)}`;
  return to != null ? `up to ${clipTime(to)}` : "";
}

/** The address that opens a link at `from`: YouTube links get their `t` set; other addresses stay as they are. */
export function linkAt(url: string, from: number | null | undefined): string {
  if (!from) return url;
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\.|^m\./, "");
    if (host !== "youtube.com" && host !== "youtu.be") return url;
    if (host === "youtube.com" && u.pathname !== "/watch" && !u.pathname.startsWith("/live/")) return url;
    u.searchParams.set("t", `${from}s`);
    return u.toString();
  } catch {
    return url;
  }
}

/** 785 → "13:05"; past midnight shows the clock time (1470 → "00:30"). */
export function clockTime(m: number): string {
  const h = Math.floor(m / 60) % 24;
  return `${String(h).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** The file's time again: past midnight keeps counting ("24:30"), so it reads back in the same order. */
export function fileTime(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** "1 h 30 min", "45 min". */
export function hoursMinutes(m: number): string {
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return `${r} min`;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/** The key a step's tick is saved under (table day_routine_ticks): "<quest id>:<step index from 0>". */
export const stepKey = (quest: string, step: number) => `${quest}:${step}`;

/** Splits a step key ("<quest id>:<step index from 0>") back into its parts, or null when malformed. */
export function parseStepKey(key: string): { quest: string; step: number } | null {
  const at = key.lastIndexOf(":");
  if (at <= 0 || at === key.length - 1) return null;
  const stepText = key.slice(at + 1);
  if (!/^\d+$/.test(stepText)) return null;
  return { quest: key.slice(0, at), step: Number(stepText) };
}

/** Every step key of a routine, in order. */
export function stepKeys(r: Routine): string[] {
  return r.quests.flatMap((q) => q.steps.map((_, i) => stepKey(q.id, i)));
}

/** One group of a day's practice page: a routine step's questions, or the day's questions no step names. */
export interface SittingGroup {
  key: string | null; // the step's key ("quest:index"), null for the questions left over
  title: string; // the step's "group" name (or "Quest · Step" in older routines)
  start: number; // index of its first question in the sitting
  size: number;
}

/** The order of a day's practice page when the date has a routine: every step's questions in turn (a question named
 *  by two steps goes in the first), then the day's linked questions that no step names. Groups without questions
 *  are left out. Only the day's own questions (`linked`, in the day's order) are grouped: ids a step names that the
 *  day doesn't link (mistakes due, extras) are practised elsewhere. `keep` drops ids (questions deleted since). */
export function routineGroups(
  r: Routine,
  linked: readonly string[],
  keep: (id: string) => boolean = () => true,
): { ids: string[]; groups: SittingGroup[] } {
  const ids: string[] = [];
  const groups: SittingGroup[] = [];
  const seen = new Set<string>();
  const add = (key: string | null, title: string, list: readonly string[]) => {
    const fresh = list.filter((id) => keep(id) && !seen.has(id) && seen.add(id));
    if (fresh.length) groups.push({ key, title, start: ids.length, size: fresh.length });
    ids.push(...fresh);
  };
  const day = new Set(linked);
  for (const q of r.quests)
    q.steps.forEach((st, i) =>
      add(
        stepKey(q.id, i),
        st.group ?? `${q.title} · ${st.title}`,
        st.questions.filter((id) => day.has(id)),
      ),
    );
  add(null, "Not in the routine", linked);
  return { ids, groups };
}

/** The group the question at `index` is in. */
export const groupAt = (groups: readonly SittingGroup[], index: number): SittingGroup | null =>
  groups.find((g) => index >= g.start && index < g.start + g.size) ?? null;

/** A quest's minutes: the sum of its steps' (steps without minutes count 0). */
export const questMinutes = (q: RoutineQuest): number => q.steps.reduce((s, st) => s + (st.minutes ?? 0), 0);

/** The slots a step is planned in. */
export function slotsOf(r: Routine, quest: string, step: number): RoutineSlot[] {
  return r.schedule.filter((s) => s.kind === "work" && s.quest === quest && s.step === step);
}

/** The first step of a quest not ticked yet (0 if all are). */
export function firstOpenStep(q: RoutineQuest, done: ReadonlySet<string>): number {
  const i = q.steps.findIndex((_, j) => !done.has(stepKey(q.id, j)));
  return i < 0 ? 0 : i;
}

/** The slot running at `now` (minutes after the day's midnight), if any. */
export function slotAt(slots: readonly RoutineSlot[], now: number): RoutineSlot | null {
  return slots.find((s) => now >= s.start && now < s.end) ?? null;
}

/** Pasted or dropped text → JSON: AI chats often wrap it in ``` fences or add a line around it. Anything that isn't
 *  text is taken as already parsed. */
export function readPastedJson(input: unknown): { data: unknown } | { error: string } {
  if (typeof input !== "string") return { data: input };
  let text = input
    .trim()
    .replace(/^```(?:json)?\s*\n?/i, "")
    .replace(/\n?```\s*$/, "")
    .trim();
  const open = text.indexOf("{");
  const close = text.lastIndexOf("}");
  if (open > 0 && close > open) text = text.slice(open, close + 1);
  if (!text) return { error: "Paste the AI's reply or drop its file first." };
  try {
    return { data: JSON.parse(text) };
  } catch (e) {
    const m = /line (\d+) column (\d+)/.exec(e instanceof Error ? e.message : "");
    return {
      error: `This isn't valid JSON${m ? ` (near line ${m[1]}, column ${m[2]})` : ""}. Ask the AI: "Reply again with only the JSON, nothing else", then paste the new reply.`,
    };
  }
}

/** Reads a routine file (its text, or already-parsed JSON) and checks every rule. */
export function parseRoutineFile(input: unknown, rules: RoutineRules = {}): RoutineParse {
  const errors: string[] = [];
  const warnings: string[] = [];
  const err = (m: string) => {
    if (errors.length < MAX_ERRORS) errors.push(m);
    else if (errors.length === MAX_ERRORS) errors.push("…and more. Fix these first.");
  };
  const refused = (): RoutineParse => ({ routine: null, errors, warnings });

  const read = readPastedJson(input);
  if ("error" in read) {
    err(read.error);
    return refused();
  }
  const data = read.data;
  if (!isObj(data)) {
    err('The routine must be one JSON object: { "format": "orbit-routine", … }.');
    return refused();
  }
  if (data.format !== ROUTINE_FORMAT)
    err(`This isn't a day routine: "format" must be "${ROUTINE_FORMAT}" (it is ${JSON.stringify(data.format)}).`);
  if (data.version !== undefined && data.version !== ROUTINE_VERSION)
    err(`This routine is version ${JSON.stringify(data.version)}; Orbit reads version ${ROUTINE_VERSION}.`);
  if (errors.length) return refused();

  let fixedSlashes = 0;
  /** A text field: trimmed, with LaTeX backslashes JSON ate put back; null if missing or empty. */
  // a step's group name: short, at most ROUTINE_LIMITS.groupWords words
  const groupName = (v: unknown, sw: string): string | null => {
    const g = text(v, `${sw}'s "group"`, ROUTINE_LIMITS.group, false);
    if (g && g.split(/\s+/).length > ROUTINE_LIMITS.groupWords)
      err(`${sw}: "group" must be at most ${ROUTINE_LIMITS.groupWords} words ("${g}").`);
    return g;
  };
  const text = (v: unknown, where: string, max: number, required: boolean): string | null => {
    if (v === undefined || v === null || (typeof v === "string" && !v.trim())) {
      if (required) err(`${where} is missing.`);
      return null;
    }
    if (typeof v !== "string") {
      err(`${where} must be text.`);
      return null;
    }
    const r = repairBackslashes(v.trim());
    fixedSlashes += r.fixed;
    if (r.text.length > max) {
      err(`${where} is longer than ${max} characters.`);
      return null;
    }
    return r.text;
  };
  const list = (v: unknown, where: string, max: number): unknown[] => {
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v)) {
      err(`${where} must be a list [ … ].`);
      return [];
    }
    if (v.length > max) err(`${where} holds at most ${max} (it has ${v.length}).`);
    return v.slice(0, max);
  };

  // ----- the day -----
  let date: IsoDate | null = null;
  if (data.date !== undefined && data.date !== null) {
    if (typeof data.date === "string" && isIsoDate(data.date)) date = data.date;
    else err(`"date" must be a date written YYYY-MM-DD (it is ${JSON.stringify(data.date)}).`);
  }
  if (date && rules.date && date !== rules.date)
    warnings.push(`This routine was made for ${date}; it will be saved on ${rules.date}, the day you have open.`);
  const title = text(data.title, '"title"', ROUTINE_LIMITS.title, true) ?? "";
  const intro = text(data.intro, '"intro"', ROUTINE_LIMITS.intro, false);

  // ----- quests -----
  const quests: RoutineQuest[] = [];
  const ids = new Set<string>();
  let unknown = 0;
  const rawQuests = list(data.quests, '"quests"', ROUTINE_LIMITS.quests);
  if (!rawQuests.length && Array.isArray(data.quests)) err("The routine has no quests: give it at least one.");
  else if (data.quests === undefined) err('"quests" is missing: the routine needs at least one quest.');
  rawQuests.forEach((rq, qi) => {
    const qw = `Quest ${qi + 1}`;
    if (!isObj(rq)) return err(`${qw} must be an object { "id": …, "title": …, "steps": [ … ] }.`);
    const id = typeof rq.id === "string" ? rq.id.trim() : "";
    if (!/^[A-Za-z0-9_-]+$/.test(id) || id.length > ROUTINE_LIMITS.questId)
      err(`${qw}: "id" must be a short name of letters, digits, - or _ (it is ${JSON.stringify(rq.id ?? null)}).`);
    else if (ids.has(id)) err(`${qw}: the id "${id}" is used by another quest. Give each quest its own id.`);
    ids.add(id);
    const qTitle = text(rq.title, `${qw}'s "title"`, ROUTINE_LIMITS.questTitle, true) ?? "";
    const about = text(rq.about, `${qw}'s "about"`, ROUTINE_LIMITS.about, false);
    const name = qTitle ? `Quest "${clip(qTitle)}"` : qw;
    const steps: RoutineStep[] = [];
    const rawSteps = list(rq.steps, `${name}'s "steps"`, ROUTINE_LIMITS.steps);
    if (!rawSteps.length) err(`${name} has no steps: give it at least one.`);
    rawSteps.forEach((rs, si) => {
      const sw = `${name}, step ${si + 1}`;
      if (!isObj(rs)) return err(`${sw} must be an object { "title": …, "how": … }.`);
      let minutes: number | null = null;
      if (rs.minutes !== undefined && rs.minutes !== null) {
        if (typeof rs.minutes === "number" && Number.isFinite(rs.minutes) && rs.minutes > 0) {
          minutes = Math.round(rs.minutes);
          if (minutes > ROUTINE_LIMITS.minutes) err(`${sw}: "minutes" must be at most ${ROUTINE_LIMITS.minutes}.`);
        } else err(`${sw}: "minutes" must be a number above 0.`);
      }
      const links: RoutineLink[] = [];
      list(rs.links, `${sw}'s "links"`, ROUTINE_LIMITS.links).forEach((rl, li) => {
        const lw = `${sw}, link ${li + 1}`;
        if (!isObj(rl)) return err(`${lw} must be an object { "title": …, "url": … }.`);
        const url = typeof rl.url === "string" ? rl.url.trim() : "";
        if (!/^https?:\/\/\S+$/i.test(url) || url.length > ROUTINE_LIMITS.url)
          return err(
            `${lw}: "url" must be a web address starting with https:// (it is ${JSON.stringify(rl.url ?? null)}).`,
          );
        const clip = (v: unknown, key: string): number | null => {
          if (v === undefined || v === null || v === "") return null;
          const t = parseClip(v);
          if (t === null)
            err(`${lw}: "${key}" must be a place in the video like "12:40" or "1:02:05" (it is ${JSON.stringify(v)}).`);
          return t;
        };
        const parts: RoutinePart[] = [];
        if (rl.parts !== undefined && rl.parts !== null)
          list(rl.parts, `${lw}'s "parts"`, ROUTINE_LIMITS.parts).forEach((rp, pi) => {
            const pw = `${lw}, part ${pi + 1}`;
            if (!isObj(rp)) return err(`${pw} must be an object { "from": "12:40", "to": "27:05" }.`);
            const from = clip(rp.from, "from");
            const to = clip(rp.to, "to");
            if (from === null && rp.from == null) return err(`${pw}: "from" is missing.`);
            if (from === null) return;
            if (to !== null && to <= from) return err(`${pw}: "to" must come after "from".`);
            parts.push({
              from,
              to,
              optional: rp.optional === true,
              note: text(rp.note, `${pw}'s "note"`, ROUTINE_LIMITS.partNote, false),
            });
          });
        else {
          const from = clip(rl.from, "from");
          const to = clip(rl.to, "to");
          if (from !== null && to !== null && to <= from) err(`${lw}: "to" must come after "from".`);
          else if (from !== null || to !== null) parts.push({ from: from ?? 0, to, optional: false, note: null });
        }
        links.push({
          title: text(rl.title, `${lw}'s "title"`, ROUTINE_LIMITS.linkTitle, true) ?? "",
          url,
          note: text(rl.note, `${lw}'s "note"`, ROUTINE_LIMITS.linkNote, false),
          parts: sortParts(parts),
        });
      });
      const points = list(rs.points, `${sw}'s "points"`, ROUTINE_LIMITS.points)
        .map((p, pi) => text(p, `${sw}, point ${pi + 1}`, ROUTINE_LIMITS.point, false))
        .filter((p): p is string => p !== null);
      const checks: RoutineCheck[] = [];
      list(rs.checks, `${sw}'s "checks"`, ROUTINE_LIMITS.checks).forEach((rc, ci) => {
        const cw = `${sw}, check ${ci + 1}`;
        if (!isObj(rc)) return err(`${cw} must be an object { "q": …, "a": … }.`);
        const q = text(rc.q, `${cw}'s "q"`, ROUTINE_LIMITS.check, true);
        const a = text(rc.a, `${cw}'s "a"`, ROUTINE_LIMITS.check, true);
        if (q && a) checks.push({ q, a });
      });
      const questions: string[] = [];
      list(rs.questions, `${sw}'s "questions"`, ROUTINE_LIMITS.questions).forEach((v) => {
        const qid = typeof v === "string" ? v.trim() : "";
        if (!qid) return err(`${sw}: every entry of "questions" must be a question id (text).`);
        if (questions.includes(qid)) return;
        if (rules.known && !rules.known(qid)) return void unknown++;
        questions.push(qid);
      });
      steps.push({
        title: text(rs.title, `${sw}'s "title"`, ROUTINE_LIMITS.stepTitle, true) ?? "",
        minutes,
        how: text(rs.how, `${sw}'s "how"`, ROUTINE_LIMITS.how, true) ?? "",
        links: mergeVideos(links),
        points,
        checks,
        questions,
        group: groupName(rs.group, sw),
        prompt: text(rs.prompt, `${sw}'s "prompt"`, ROUTINE_LIMITS.prompt, false),
      });
    });
    quests.push({ id, title: qTitle, about, extra: rq.extra === true, steps });
  });
  if (unknown)
    warnings.push(
      `${unknown} question id${unknown === 1 ? " isn't" : "s aren't"} in your question bank, so ${unknown === 1 ? "it was" : "they were"} left out.`,
    );

  if (rules.linked?.length) {
    const named = new Set(quests.flatMap((q) => q.steps.flatMap((st) => st.questions)));
    const left = rules.linked.filter((id) => !named.has(id)).length;
    if (left)
      warnings.push(
        `${left} of the day's ${rules.linked.length} questions ${left === 1 ? "isn't" : "aren't"} in any step: ${left === 1 ? "it goes" : "they go"} last on the day's practice page, as "Not in the routine". Ask the AI to put every question of the day in a step.`,
      );
  }

  // ----- schedule -----
  const schedule: RoutineSlot[] = [];
  const questById = new Map(quests.map((q) => [q.id, q]));
  let last = -1; // the previous slot's start: an earlier time means after midnight
  let wrapped = false;
  list(data.schedule, '"schedule"', ROUTINE_LIMITS.slots).forEach((rs, i) => {
    const w = `Time slot ${i + 1}`;
    if (!isObj(rs)) return err(`${w} must be an object { "start": "13:00", "end": "13:25", … }.`);
    let start = parseTime(rs.start);
    let end = parseTime(rs.end);
    if (start === null || end === null)
      return err(
        `${w}: "start" and "end" must be times written HH:MM, like "13:05" (it has ${JSON.stringify(rs.start)} to ${JSON.stringify(rs.end)}).`,
      );
    if (start < last && start + 1440 <= LATEST_HOUR * 60) {
      start += 1440;
      if (end < 1440) end += 1440;
      wrapped = true;
    }
    if (end <= start && end + 1440 <= LATEST_HOUR * 60) end += 1440;
    if (end <= start) return err(`${w} ends before it starts.`);
    last = start;
    const questId = typeof rs.quest === "string" ? rs.quest.trim() : null;
    if (questId) {
      const q = questById.get(questId);
      if (!q) return err(`${w} points at the quest "${questId}", which isn't in "quests".`);
      const n = typeof rs.step === "number" ? rs.step : 1;
      if (!Number.isInteger(n) || n < 1 || n > q.steps.length)
        return err(`${w}: "step" must be a step number of quest "${questId}", from 1 to ${q.steps.length}.`);
      schedule.push({ start, end, kind: "work", quest: questId, step: n - 1, title: null });
      return;
    }
    const kind = rs.kind ?? "free";
    if (!SLOT_KINDS.includes(kind as SlotKind) || kind === "work")
      return err(`${w}: "kind" must be one of break, meal, event, free (or give "quest" for work).`);
    schedule.push({
      start,
      end,
      kind: kind as SlotKind,
      quest: null,
      step: null,
      title: text(rs.title, `${w}'s "title"`, ROUTINE_LIMITS.slotTitle, kind === "event" || kind === "meal"),
    });
  });
  schedule.sort((a, b) => a.start - b.start || a.end - b.end);
  const overlaps = schedule.filter((s, i) => i > 0 && s.start < schedule[i - 1].end).length;
  if (overlaps)
    warnings.push(`${overlaps} time slot${overlaps === 1 ? " starts" : "s start"} before the one before it ends.`);
  if (wrapped) warnings.push("Some times are earlier than the slot before them, so they are read as after midnight.");
  if (schedule.length) {
    const unplanned = quests.flatMap((q) =>
      q.steps.filter((_, i) => !schedule.some((s) => s.quest === q.id && s.step === i)).map(() => q.id),
    ).length;
    if (unplanned)
      warnings.push(
        `${unplanned} step${unplanned === 1 ? " has" : "s have"} no time slot; ${unplanned === 1 ? "it shows" : "they show"} in the quests only.`,
      );
  }

  // ----- notes -----
  const notes: Routine["notes"] = [];
  list(data.notes, '"notes"', ROUTINE_LIMITS.notes).forEach((rn, i) => {
    const w = `Note ${i + 1}`;
    if (!isObj(rn)) return err(`${w} must be an object { "title": …, "body": … }.`);
    const t = text(rn.title, `${w}'s "title"`, ROUTINE_LIMITS.noteTitle, true);
    const b = text(rn.body, `${w}'s "body"`, ROUTINE_LIMITS.noteBody, true);
    if (t && b) notes.push({ title: t, body: b });
  });

  if (fixedSlashes)
    warnings.push(
      `${fixedSlashes} LaTeX backslash${fixedSlashes === 1 ? " was" : "es were"} broken by the JSON and put back. Check the maths reads right.`,
    );
  if (errors.length) return refused();
  return { routine: { date, title, intro, quests, schedule, notes }, errors, warnings };
}

/** A routine as its file again (steps numbered from 1, past-midnight times kept counting), so it reads back the same.
 *  The prompt hands it to the AI when the day is planned again. */
export function routineToFile(r: Routine) {
  return {
    format: ROUTINE_FORMAT,
    version: ROUTINE_VERSION,
    ...(r.date ? { date: r.date } : {}),
    title: r.title,
    ...(r.intro ? { intro: r.intro } : {}),
    quests: r.quests.map((q) => ({
      id: q.id,
      title: q.title,
      ...(q.about ? { about: q.about } : {}),
      ...(q.extra ? { extra: true } : {}),
      steps: q.steps.map((s) => ({
        title: s.title,
        ...(s.minutes !== null ? { minutes: s.minutes } : {}),
        how: s.how,
        ...(s.links.length
          ? {
              links: s.links.map((l) => ({
                title: l.title,
                url: l.url,
                ...(l.note ? { note: l.note } : {}),
                ...(l.parts.length
                  ? {
                      parts: l.parts.map((p) => ({
                        from: clipTime(p.from),
                        ...(p.to != null ? { to: clipTime(p.to) } : {}),
                        ...(p.optional ? { optional: true } : {}),
                        ...(p.note ? { note: p.note } : {}),
                      })),
                    }
                  : {}),
              })),
            }
          : {}),
        ...(s.points.length ? { points: s.points } : {}),
        ...(s.checks.length ? { checks: s.checks } : {}),
        ...(s.questions.length ? { questions: s.questions } : {}),
        ...(s.group ? { group: s.group } : {}),
        ...(s.prompt ? { prompt: s.prompt } : {}),
      })),
    })),
    ...(r.schedule.length
      ? {
          schedule: r.schedule.map((s) =>
            s.kind === "work"
              ? { start: fileTime(s.start), end: fileTime(s.end), quest: s.quest, step: (s.step ?? 0) + 1 }
              : {
                  start: fileTime(s.start),
                  end: fileTime(s.end),
                  kind: s.kind,
                  ...(s.title ? { title: s.title } : {}),
                },
          ),
        }
      : {}),
    ...(r.notes.length ? { notes: r.notes } : {}),
  };
}

/** The numbers the preview shows before saving. */
export function routineSummary(r: Routine) {
  const steps = r.quests.reduce((s, q) => s + q.steps.length, 0);
  const questions = new Set(r.quests.flatMap((q) => q.steps.flatMap((s) => s.questions))).size;
  const minutes = r.quests.filter((q) => !q.extra).reduce((s, q) => s + questMinutes(q), 0);
  const extra = r.quests.filter((q) => q.extra).reduce((s, q) => s + questMinutes(q), 0);
  return { quests: r.quests.length, steps, questions, minutes, extra, slots: r.schedule.length };
}

const sortParts = (parts: RoutinePart[]) => [...parts].sort((a, b) => a.from - b.from || (a.to ?? 1e9) - (b.to ?? 1e9));

/** Links of one step that are the same YouTube video become one link holding every part (in order, repeats dropped):
 *  one player per video. The first link's title stays; a link's note moves onto its parts that have none. */
export function mergeVideos(links: readonly RoutineLink[]): RoutineLink[] {
  const out: RoutineLink[] = [];
  const byVideo = new Map<string, { at: number; from: RoutineLink[] }>();
  for (const l of links) {
    const id = youtubeId(l.url);
    const seen = id ? byVideo.get(id) : undefined;
    if (seen) seen.from.push(l);
    else {
      if (id) byVideo.set(id, { at: out.length, from: [l] });
      out.push(l);
    }
  }
  for (const { at, from } of byVideo.values()) {
    if (from.length < 2) continue;
    const parts = new Map<string, RoutinePart>();
    for (const l of from)
      for (const p of l.parts.length ? l.parts : [{ from: 0, to: null, optional: false, note: null }]) {
        const k = `${p.from}-${p.to}`;
        if (!parts.has(k)) parts.set(k, { ...p, note: p.note ?? l.note });
      }
    out[at] = { title: from[0].title, url: from[0].url, note: null, parts: sortParts([...parts.values()]) };
  }
  return out;
}

/** A routine as saved in the database, brought up to date: links saved before "parts" (a plain "from" / "to") get
 *  their one part, and links to the same video in a step are merged (mergeVideos). */
export function readSavedRoutine(raw: unknown): Routine {
  const r = raw as Routine;
  for (const q of r.quests ?? [])
    for (const st of q.steps ?? []) {
      st.links = mergeVideos(
        (st.links ?? []).map((l) => {
          if (Array.isArray(l.parts)) return l;
          const old = l as unknown as { from?: number | null; to?: number | null };
          const parts: RoutinePart[] =
            old.from != null || old.to != null
              ? [{ from: old.from ?? 0, to: old.to ?? null, optional: false, note: null }]
              : [];
          return { title: l.title, url: l.url, note: l.note ?? null, parts };
        }),
      );
    }
  return r;
}

const clip = (s: string, n = 40) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
