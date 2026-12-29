// Global tracker for the user's current Routine quest & step (replaces the rigid clock-time schedule).
// Saved in localStorage per plan date, with a same-tab event so reminders and Routine stay in sync immediately.

import type { IsoDate } from "@/lib/dates";
import { firstOpenStep, stepKey, type Routine, type RoutineQuest } from "@/lib/routineFile";

export const ROUTINE_STEP_KEY = "orbit.routine.current";
export const ROUTINE_STEP_EVENT = "orbit:routine-step";

export type SavedRoutineStep = {
  date: IsoDate;
  quest: string;
  step: number;
  at: number; // epoch ms when the user moved to this step
};

export function readCurrentStep(date: IsoDate): SavedRoutineStep | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ROUTINE_STEP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedRoutineStep>;
    if (parsed.date !== date || typeof parsed.quest !== "string" || typeof parsed.step !== "number") return null;
    return {
      date: parsed.date,
      quest: parsed.quest,
      step: parsed.step,
      at: typeof parsed.at === "number" && Number.isFinite(parsed.at) ? parsed.at : 0,
    };
  } catch {
    return null;
  }
}

export function saveCurrentStep(date: IsoDate, quest: string, step: number, at = Date.now()): void {
  if (typeof window === "undefined") return;
  const payload: SavedRoutineStep = { date, quest, step, at };
  try {
    localStorage.setItem(ROUTINE_STEP_KEY, JSON.stringify(payload));
    window.dispatchEvent(new Event(ROUTINE_STEP_EVENT));
  } catch {
    // ignore storage errors in restricted contexts
  }
}

export function clearCurrentStep(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(ROUTINE_STEP_KEY);
    window.dispatchEvent(new Event(ROUTINE_STEP_EVENT));
  } catch {
    // ignore
  }
}

/**
 * Resolves the user's active unfinished quest & step:
 * 1. If `saved` points to a valid unfinished step, keep it (so skipping Quest 1 & 2 to Quest 3 Step 4 sticks).
 * 2. If `saved` is finished, advance to the next unfinished step in that quest, then the next quest after it.
 * 3. Otherwise fall back to the first unfinished step in the routine.
 * Returns null when every step in the routine is done (or there are no quests/steps).
 */
export function resolveCurrentStep(
  routine: Routine,
  done: ReadonlySet<string>,
  saved: { quest: string; step: number } | null,
): { quest: RoutineQuest; step: number } | null {
  if (routine.quests.length === 0) return null;

  const firstUnfinishedIn = (quest: RoutineQuest, from = 0): number => {
    for (let i = from; i < quest.steps.length; i++) {
      if (!done.has(stepKey(quest.id, i))) return i;
    }
    return -1;
  };

  if (saved) {
    const qIndex = routine.quests.findIndex((q) => q.id === saved.quest);
    if (qIndex >= 0) {
      const quest = routine.quests[qIndex];
      const clamped = Math.max(0, Math.min(saved.step, quest.steps.length - 1));
      if (quest.steps.length > 0 && !done.has(stepKey(quest.id, clamped))) {
        return { quest, step: clamped };
      }
      // Advance within the same quest first
      const laterInQuest = firstUnfinishedIn(quest, clamped + 1);
      if (laterInQuest >= 0) return { quest, step: laterInQuest };
      // Then move to the next quest onwards (e.g. finished Quest 3 -> Quest 4)
      for (let i = qIndex + 1; i < routine.quests.length; i++) {
        const nextQuest = routine.quests[i];
        const idx = firstUnfinishedIn(nextQuest, 0);
        if (idx >= 0) return { quest: nextQuest, step: idx };
      }
      // Check earlier quests only if all later ones are done
      for (let i = 0; i < qIndex; i++) {
        const earlier = routine.quests[i];
        const idx = firstUnfinishedIn(earlier, 0);
        if (idx >= 0) return { quest: earlier, step: idx };
      }
      return null;
    }
  }

  for (const quest of routine.quests) {
    if (quest.steps.some((_, i) => !done.has(stepKey(quest.id, i)))) {
      return { quest, step: firstOpenStep(quest, done) };
    }
  }
  return null;
}
