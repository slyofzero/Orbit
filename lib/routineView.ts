// Pure helpers for mapping a saved Routine to RoutineHills geometry and stepping through quests/steps.

import { clockTime, questMinutes, stepKey, type Routine, type RoutineQuest } from "@/lib/routineFile";
import type { RoutineHillQuest, RoutineHillRest } from "@/lib/routineHills";

const HILL_TONES = ["brick", "pond", "leaf", "plum"] as const;

export function hillToneForQuest(quests: readonly RoutineQuest[], id: string): string {
  const index = quests.findIndex((quest) => quest.id === id);
  if (index < 0) return HILL_TONES[0];
  return quests[index].extra ? "amber" : HILL_TONES[index % HILL_TONES.length];
}

export interface FlatRoutineStep {
  questId: string;
  questTitle: string;
  stepIndex: number;
  title: string;
  done: boolean;
}

/** All steps in routine order, for Prev / Next navigation and "Step X of Y". */
export function flattenRoutineSteps(routine: Routine, done: ReadonlySet<string>): FlatRoutineStep[] {
  const list: FlatRoutineStep[] = [];
  for (const quest of routine.quests) {
    quest.steps.forEach((step, stepIndex) => {
      list.push({
        questId: quest.id,
        questTitle: quest.title,
        stepIndex,
        title: step.title,
        done: done.has(stepKey(quest.id, stepIndex)),
      });
    });
  }
  return list;
}

/** Total remaining minutes across all undone steps that have a duration. */
export function remainingMinutes(routine: Routine, done: ReadonlySet<string>): number {
  let total = 0;
  for (const quest of routine.quests) {
    quest.steps.forEach((step, stepIndex) => {
      if (!done.has(stepKey(quest.id, stepIndex)) && step.minutes !== null) {
        total += step.minutes;
      }
    });
  }
  return total;
}

/** Maps a Routine and its done step keys into the props RoutineHills expects. */
export function buildRoutineHills(
  routine: Routine,
  done: ReadonlySet<string>,
): { quests: RoutineHillQuest[]; rests: RoutineHillRest[] } {
  const quests: RoutineHillQuest[] = routine.quests.map((quest) => {
    const steps = quest.steps.map((step, stepIndex) => {
      const slot = routine.schedule.find((entry) => entry.quest === quest.id && entry.step === stepIndex);
      return {
        id: String(stepIndex),
        name: step.title,
        time: slot ? clockTime(slot.start) : undefined,
        done: done.has(stepKey(quest.id, stepIndex)),
      };
    });
    return {
      id: quest.id,
      name: quest.title,
      tone: hillToneForQuest(routine.quests, quest.id),
      minutes: questMinutes(quest),
      steps,
    };
  });

  // Collect non-work slots (breaks, meals, events, free) immediately before each work slot.
  const rests: RoutineHillRest[] = [];
  routine.schedule.forEach((slot, slotIndex) => {
    if (slot.kind !== "work" || slot.quest === null || slot.step === null) return;
    const before: RoutineHillRest[] = [];
    for (let cursor = slotIndex - 1; cursor >= 0; cursor -= 1) {
      const earlier = routine.schedule[cursor];
      if (earlier.kind === "work") break;
      before.unshift({
        id: `rest-${cursor}`,
        questId: slot.quest,
        beforeStepId: String(slot.step),
        label: earlier.title ?? (earlier.kind === "break" ? "Break" : "Free"),
        time: clockTime(earlier.start),
      });
    }
    rests.push(...before);
  });

  return { quests, rests };
}
