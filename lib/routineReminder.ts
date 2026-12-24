// Reminders for today's routine (docs/PLANS.md §5f): when a slot of the timeline starts, Orbit plays a sound and shows
// a toast that opens it in the Planner (components/app/RoutineReminder.tsx). Pure: what to say, and the address the
// toast opens, which the Planner reads back with `routineLink`.

import type { IsoDate } from "@/lib/dates";
import { clockTime, slotAt, stepKey, type Routine } from "@/lib/routineFile";

/** The sound plays only this many minutes into a slot: opening Orbit halfway through one shows the toast silently. */
export const SOUND_FRESH_MINUTES = 2;

export interface RoutineReminder {
  key: string; // names this slot, so it is shown once (an edited slot counts as a new one)
  text: string;
  href: string;
  fresh: boolean; // it started just now: play the sound too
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
    href: `/planner?${params}`,
    fresh: now - slot.start < SOUND_FRESH_MINUTES,
  };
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
