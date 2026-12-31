// Reminders for today's routine (docs/PLANS.md §5f): when a slot of the timeline starts, Orbit plays a sound and shows
// a toast that opens it in the Planner (components/app/RoutineReminder.tsx). Pure: what to say, and the address the
// toast opens, which the Planner reads back with `routineLink`.

import type { IsoDate } from "@/lib/dates";
import { workHours } from "@/lib/nudges";
import { clockTime, hoursMinutes, slotAt, stepKey, type Routine } from "@/lib/routineFile";
import { resolveCurrentStep } from "@/lib/routineStep";

/** The sound plays only this many minutes into a slot: opening Orbit halfway through one shows the toast silently. */
export const SOUND_FRESH_MINUTES = 2;

/** Smart routine reminder cadence (slightly more frequent than Smart Nudges' 45 min / 6 per day). */
export const FIRST_REMIND_MS = 20 * 60_000;
export const REPEAT_REMIND_MS = 25 * 60_000;
export const ROUTINE_REMIND_DAY_MAX = 12;

export interface RoutineRemindLog {
  date: IsoDate;
  lastAt: number;
  count: number;
  stepKey: string;
  stepCount: number; // how many reminders sent for this specific step
}

export interface RoutineReminder {
  key: string; // names this reminder occurrence, so it is shown once across tabs
  text: string;
  href: string;
  fresh: boolean; // play sound too
}

/** The reminder for the slot running at `now` (minutes after `date`'s midnight, past 24:00 in the late hours).
 *  Null = nothing is running, or its step is already ticked. */
export function reminderAt(
  routine: Routine,
  done: ReadonlySet<string>,
  date: IsoDate,
  now: number,
): RoutineReminder | null {
  const slot = slotAt(routine.schedule, now);
  if (!slot) return null;
  const quest = slot.quest === null ? undefined : routine.quests.find((q) => q.id === slot.quest);
  const step = quest && slot.step !== null ? quest.steps[slot.step] : undefined;
  const id = quest && step ? stepKey(quest.id, slot.step!) : null;
  if (id && done.has(id)) return null;
  const until = `until ${clockTime(slot.end)}`;
  const params = new URLSearchParams({ routine: date, at: String(slot.start), ...(id ? { step: id } : {}) });
  const title = slot.title ?? (slot.kind === "break" ? "Break" : "Free time");
  return {
    key: [date, slot.start, id ?? `${slot.kind} ${title}`].join(" "),
    text: quest && step ? `Now: **${step.title}** · ${quest.title}, ${until}` : `Now: **${title}**, ${until}`,
    href: `/routine?${params}`,
    fresh: now - slot.start < SOUND_FRESH_MINUTES,
  };
}

/** Smart repeating reminder for the user's current unfinished quest & step (no clock schedule, no instant toast).
 *  Waits FIRST_REMIND_MS after switching to a step, then repeats every REPEAT_REMIND_MS (up to ROUTINE_REMIND_DAY_MAX/day)
 *  while the step stays unfinished and the user is away or off /routine. Returns null when quiet or everything is done. */
export function reminderForCurrentStep(
  routine: Routine,
  done: ReadonlySet<string>,
  date: IsoDate,
  saved: { quest: string; step: number; at?: number } | null,
  opts?: {
    now: number;
    log: RoutineRemindLog | null;
    pomodoro?: boolean;
    onRoutineVisible?: boolean;
    ends?: number;
    /** when this step became the current one, for a step nobody picked (`waitingSince`) */
    since?: number;
  },
): RoutineReminder | null {
  const current = resolveCurrentStep(routine, done, saved);
  if (!current) return null;
  const step = current.quest.steps[current.step];
  if (!step) return null;
  const id = stepKey(current.quest.id, current.step);
  const params = new URLSearchParams({ quest: current.quest.id, step: String(current.step) });

  // Pure direct mode (used when no timing context is passed)
  if (!opts) {
    return {
      key: `${date} ${id}`,
      text: `Reminder: **${step.title}** · ${current.quest.title}`,
      href: `/routine?${params}`,
      fresh: true,
    };
  }

  const { now, log, pomodoro = false, onRoutineVisible = false, ends, since } = opts;
  if (pomodoro || onRoutineVisible || !workHours(now, ends)) return null;
  if (log?.date === date && log.count >= ROUTINE_REMIND_DAY_MAX) return null;

  const sameStep = log?.date === date && log.stepKey === id;
  const lastAt = log?.date === date ? log.lastAt : 0;
  const picked = saved?.quest === current.quest.id && saved.step === current.step ? (saved.at ?? 0) : 0;
  const stepStartedAt = picked > 0 ? picked : (since ?? now);

  // Don't fire immediately when switching to or landing on a step: wait FIRST_REMIND_MS first.
  if (now - stepStartedAt < FIRST_REMIND_MS) return null;
  // Space repeats by REPEAT_REMIND_MS (or wait FIRST_REMIND_MS from the previous step's reminder).
  if (lastAt > 0 && now - lastAt < (sameStep ? REPEAT_REMIND_MS : FIRST_REMIND_MS)) return null;

  const seq = sameStep ? log.stepCount + 1 : 1;
  const waitedMin = Math.floor((now - stepStartedAt) / 60_000);
  const lead =
    seq > 1 && waitedMin >= 20
      ? `Still on **${step.title}** · ${current.quest.title} (${hoursMinutes(waitedMin)} so far)`
      : `Reminder: **${step.title}** · ${current.quest.title}`;

  return {
    key: `${date} ${id} ${seq}`,
    text: lead,
    href: `/routine?${params}`,
    fresh: true,
  };
}

/** Since when a step has been the current one. `kept` is what this gave back last time (`text`), and `step` names the day
 *  and the step: another one starts from `now`. */
export function waitingSince(kept: string | null, step: string, now: number): { at: number; text: string } {
  const [at, ...name] = (kept ?? "").split(" ");
  if (kept && name.join(" ") === step && Number(at) > 0 && Number(at) <= now) return { at: Number(at), text: kept };
  return { at: now, text: `${now} ${step}` };
}

/** Reads a reminder's address on the Planner. Null = not one, or one of another day (an old tab opened again).
 *  `start` = the step to open, null for a break, a meal or free time. */
export function routineLink(
  params: { get(name: string): string | null },
  today: IsoDate,
): { start: { quest: string; step: number } | null } | null {
  if (params.get("routine") !== today) return null;
  const m = /^(.+):(\d{1,3})$/.exec(params.get("step") ?? "");
  return { start: m ? { quest: m[1], step: Number(m[2]) } : null };
}
