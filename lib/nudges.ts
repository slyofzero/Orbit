// Smart nudges (docs/PLANS.md §5g): now and then Orbit speaks up by itself, when you have been away with work left,
// fell behind the routine, are about to lose a streak… (components/app/Nudges.tsx shows them). Pure: `nudgeAt` picks
// at most one thing to say from what is known now, the most useful first, and what was said already.
// It keeps quiet at night, in breaks and meals of the routine, while the Pomodoro runs, on exam days and when
// everything is done. Two nudges are at least GAP_MS apart and a day has at most DAY_MAX.

import { daysBetween, formatLong, planToday, type IsoDate } from "@/lib/dates";
import { hoursMinutes, slotAt, stepKey, type Routine } from "@/lib/routineFile";
import { STREAK_PART } from "@/lib/runway";

const MIN = 60_000;
/** The least time between two nudges, and the most in one day. */
export const GAP_MS = 45 * MIN;
export const DAY_MAX = 6;
/** Work nudges come between these hours of the plan's day. */
export const FROM_HOUR = 8;
export const TO_HOUR = 23;
/** Away with work left: a nudge after each of these, then no more until you have been back. */
export const AWAY_MS = [45 * MIN, 120 * MIN, 240 * MIN];
/** Paused strict practice: the same. */
export const PAUSED_MS = [15 * MIN, 60 * MIN];
/** Time to rest after this long without a break (and again after as long). */
export const FOCUS_MS = 120 * MIN;
/** Without a touch for this long, the time counts as a break. */
export const REST_MS = 10 * MIN;
const HERE_MS = 5 * MIN;
const SLOT_START = 5; // the first minutes of a slot belong to its own reminder (lib/routineReminder.ts)
const LATE_STEP = 10; // minutes after its slot before an unticked step counts as behind
const LATE_START = 15; // minutes into a work slot before being away since before it counts

/** What the database knows (query `nudge.state`). */
export interface NudgeState {
  exam: boolean; // today is an exam day
  tasksLeft: number;
  questionsLeft: number;
  done: number; // today's tasks and questions done
  total: number;
  streak: number;
  overdue: number; // tasks and questions left on earlier days
  mistakes: number; // due by today
  lastAt: number | null; // the last ticked task or answered question, any day
  milestone: { name: string; on_date: IsoDate } | null; // the next one
}

/** What was said already, kept in the browser. `keys` = the nudges said, each once. */
export interface NudgeLog {
  date: IsoDate;
  count: number;
  last: number;
  keys: string[];
}
const KEYS_MAX = 60;

export interface NudgeInput {
  now: number;
  /** null = not asked for (`needsState` said it isn't needed) or no plan */
  state: NudgeState | null;
  routine: { routine: Routine; done: readonly string[] } | null;
  log: NudgeLog | null;
  activeAt: number; // the last touch of Orbit, in any tab
  focusFrom: number; // since when Orbit has been used without a break
  pausedAt: number | null; // strict practice is paused since
  pomodoro: boolean; // its clock is running
  /** when the plan's day ends (lib/dates.ts), for the checks; the app leaves it out */
  ends?: number;
}

export interface Nudge {
  key: string;
  text: string;
  href: string | null;
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const stage = (ms: number, steps: readonly number[]) => steps.filter((s) => ms >= s).length;
const minuteOf = (now: number, today: IsoDate) => Math.floor((now - Date.parse(`${today}T00:00:00+05:30`)) / MIN);

/** "2 tasks and 5 questions" */
export function leftText(tasks: number, questions: number): string {
  return [tasks && plural(tasks, "task"), questions && plural(questions, "question")].filter(Boolean).join(" and ");
}

/** Too soon after the last nudge, or enough for today. */
export function spent(log: NudgeLog | null, now: number, ends?: number): boolean {
  if (!log) return false;
  return now - log.last < GAP_MS || (log.date === planToday(now, ends) && log.count >= DAY_MAX);
}

/** The log with one more nudge said. */
export function noted(log: NudgeLog | null, key: string, now: number, ends?: number): NudgeLog {
  const date = planToday(now, ends);
  return {
    date,
    count: log?.date === date ? log.count + 1 : 1,
    last: now,
    keys: [...(log?.keys ?? []), key].slice(-KEYS_MAX),
  };
}

/** Reads the saved log; anything else reads as none. */
export function readLog(raw: string | null): NudgeLog | null {
  try {
    const v = JSON.parse(raw ?? "null") as NudgeLog | null;
    const good =
      v &&
      typeof v.date === "string" &&
      Number.isFinite(v.count) &&
      Number.isFinite(v.last) &&
      Array.isArray(v.keys) &&
      v.keys.every((k) => typeof k === "string");
    return good ? v : null;
  } catch {
    return null;
  }
}

/** Is it a time of day for nudges about work? Outside it the database needn't be asked. */
export function workHours(now: number, ends?: number): boolean {
  const m = minuteOf(now, planToday(now, ends));
  return m >= FROM_HOUR * 60 && m < TO_HOUR * 60;
}

/** The one thing to say now, or null. */
export function nudgeAt(p: NudgeInput): Nudge | null {
  if (spent(p.log, p.now, p.ends)) return null;
  const said = new Set(p.log?.keys);
  return candidates(p).find((n) => !said.has(n.key)) ?? null;
}

/** Everything that could be said now, the most useful first. */
function candidates(p: NudgeInput): Nudge[] {
  const { now, state: s } = p;
  const out: Nudge[] = [];
  const add = (key: string, text: string, href: string | null) => void out.push({ key, text, href });

  if (p.pausedAt !== null) {
    const ms = now - p.pausedAt;
    const n = stage(ms, PAUSED_MS);
    if (n)
      add(
        `paused ${p.pausedAt} ${n}`,
        `Your practice has been paused for **${hoursMinutes(Math.floor(ms / MIN))}**. Press Resume to carry on where you stopped.`,
        null,
      );
    return out;
  }

  const away = now - p.activeAt;
  const here = away < HERE_MS;
  const focus = now - p.focusFrom;
  if (here && !p.pomodoro && focus >= FOCUS_MS)
    add(
      `rest ${p.focusFrom} ${Math.floor(focus / FOCUS_MS)}`,
      `You've been at it for **${hoursMinutes(Math.floor(focus / MIN))}** without a break. Stand up, drink some water, rest your eyes.`,
      null,
    );

  const today = planToday(now, p.ends);
  const minute = minuteOf(now, today);
  if (!s || s.exam || p.pomodoro || !workHours(now, p.ends)) return out;
  const slot = p.routine ? slotAt(p.routine.routine.schedule, minute) : null;
  if (slot && (slot.kind !== "work" || minute - slot.start < SLOT_START)) return out;

  const left = s.tasksLeft + s.questionsLeft;
  const leftNow = leftText(s.tasksLeft, s.questionsLeft);
  const work = s.tasksLeft ? "/planner" : `/practice/day?date=${today}`;
  const isAre = left === 1 ? "is" : "are";
  const studied = s.done > 0 || (s.lastAt !== null && planToday(s.lastAt, p.ends) === today);

  // back after days without a single tick or answer
  const gone = s.lastAt === null ? 0 : daysBetween(planToday(s.lastAt, p.ends), today);
  if (gone >= 3 && left + s.overdue > 0)
    add(
      `gone ${today}`,
      `It's been **${gone} days** since you last studied here. Start small: one task or question is enough to get going.`,
      left ? work : "/planner?tab=pending",
    );

  if (left) {
    // away: in a work slot only when you never came back for it (reading its step looks like being away too)
    const missed = !slot || (p.activeAt < now - (minute - slot.start) * MIN && minute - slot.start >= LATE_START);
    const n = planToday(p.activeAt, p.ends) === today ? stage(away, AWAY_MS) : 0;
    if (n && missed)
      add(
        `away ${p.activeAt} ${n}`,
        `You've been away for **${hoursMinutes(Math.floor(away / MIN))}**, and ${leftNow} ${isAre} left today. Ready to pick it up again?`,
        work,
      );

    // steps of the routine whose time is over, still unticked
    const late = p.routine ? lateSteps(p.routine.routine, new Set(p.routine.done), minute) : [];
    if (late.length >= 2) {
      const q = new URLSearchParams({ routine: today, at: String(late[0].at), step: late[0].key });
      add(
        `behind ${today} ${Math.floor(late.length / 2)}`,
        `**${late.length} steps** of today's routine are past their time and not ticked, from **${late[0].title}** on. Tick what you finished, or plan the rest again.`,
        `/planner?${q}`,
      );
    }

    const need = Math.ceil(s.total * STREAK_PART - 1e-9) - s.done;
    if (minute >= 20 * 60 && s.streak >= 2 && need > 0)
      add(`streak ${today}`, `**${need} more** today keeps your **${s.streak}-day streak** alive.`, work);
    if (minute >= 12 * 60 && !studied)
      add(
        `start ${today}`,
        `Nothing is ticked yet today: ${leftNow} ${isAre} waiting. The first one is the hardest.`,
        work,
      );
    if (minute >= 18 * 60 && studied && s.done * 2 < s.total)
      add(`half ${today}`, `Evening check: **${s.done} of ${s.total}** done today, ${leftNow} to go.`, work);
  }

  // things that can wait: only while you are here and in no step of the routine
  if (!here || slot) return out;
  if (s.milestone) {
    const d = daysBetween(today, s.milestone.on_date);
    if (d === 7 || d === 3 || d === 1)
      add(
        `milestone ${s.milestone.name} ${d}`,
        `**${s.milestone.name}** is ${d === 1 ? "tomorrow" : `in ${d} days`}, on ${formatLong(s.milestone.on_date)}.`,
        "/dashboard",
      );
  }
  if (minute >= 10 * 60 && s.mistakes >= 3)
    add(`mistakes ${today}`, `**${s.mistakes} old mistakes** are due for another try.`, "/planner?tab=mistakes");
  // every third day at most: a backlog doesn't go away in one evening
  if (minute >= 10 * 60 && s.overdue >= 5)
    add(
      `overdue ${Math.floor(daysBetween("2020-01-01", today) / 3)}`,
      `**${s.overdue} tasks and questions** from earlier days are still open. Clearing a few today helps.`,
      "/planner?tab=pending",
    );
  return out;
}

/** The routine's steps whose last slot ended a while ago, not ticked, in time order. Extra quests don't count. */
function lateSteps(r: Routine, done: ReadonlySet<string>, minute: number) {
  const steps = new Map<string, { key: string; title: string; at: number; end: number }>();
  for (const slot of r.schedule) {
    const quest = slot.quest === null ? undefined : r.quests.find((q) => q.id === slot.quest);
    const step = quest && slot.step !== null ? quest.steps[slot.step] : undefined;
    if (!quest || !step || quest.extra) continue;
    const key = stepKey(quest.id, slot.step!);
    const known = steps.get(key);
    if (known) known.end = Math.max(known.end, slot.end);
    else steps.set(key, { key, title: step.title, at: slot.start, end: slot.end });
  }
  return [...steps.values()].filter((s) => !done.has(s.key) && s.end + LATE_STEP <= minute).sort((a, b) => a.at - b.at);
}
