"use client";
// The Routine page of one day: its name on the sky (RoutineHead), the walk over the hills (RoutineHills), and the
// ground below them (RoutineGround) with the open step written on it (RoutineStep). Without a routine: RoutineEmpty.

import { useEffect, useMemo, useRef, useState } from "react";
import { RoutineBar } from "@/components/routine/RoutineBar";
import { RoutineEditDialog } from "@/components/routine/RoutineEdit";
import { RoutineEmpty } from "@/components/routine/RoutineEmpty";
import { RoutineGround, ROUTINE_PAGE } from "@/components/routine/RoutineGround";
import { RoutineHead } from "@/components/routine/RoutineHead";
import { RoutineHills } from "@/components/routine/RoutineHills";
import { RoutinePlanAgain } from "@/components/routine/RoutineImport";
import { RoutineStep } from "@/components/routine/RoutineStep";
import { StudyStyleDialog } from "@/components/routine/RoutineStyle";
import { Dialog, Loading, Text, useToast } from "@/components/ui";
import type { EditPlanAction } from "@/components/today/EditPlanMenu";
import { useMutation, useQuery } from "@/lib/db/client";
import type { RemovedRoutine, RoutineData } from "@/lib/db/queries/routine";
import type { IsoDate } from "@/lib/dates";
import type { PlannerDay } from "@/lib/planner";
import type { RoutineEditScope } from "@/lib/routineEdit";
import { firstOpenStep, stepKey, type RoutineQuest } from "@/lib/routineFile";
import { readCurrentStep, resolveCurrentStep, saveCurrentStep } from "@/lib/routineStep";
import { buildRoutineHills, flattenRoutineSteps, remainingMinutes } from "@/lib/routineView";

function updateStepUrl(questId: string, stepIndex: number) {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  params.set("quest", questId);
  params.set("step", String(stepIndex));
  const query = params.toString();
  window.history.replaceState(null, "", query ? `${window.location.pathname}?${query}` : window.location.pathname);
}

export function RoutineView({
  date,
  today,
  byDate,
  onPickDay,
  start = null,
}: {
  date: IsoDate;
  today: IsoDate;
  byDate: Map<IsoDate, PlannerDay>;
  onPickDay: (day: IsoDate) => void;
  start?: { quest: string; step: number } | null;
}) {
  const { data } = useQuery("routine.get", { date });
  const [open, setOpen] = useState<{ quest: string; step: number } | null>(start);
  const [optimistic, setOptimistic] = useState<Record<string, boolean>>({});
  const [removed, setRemoved] = useState<RemovedRoutine | null>(null);

  useEffect(() => {
    if (start) {
      setOpen(start);
      saveCurrentStep(date, start.quest, start.step);
    } else {
      const saved = readCurrentStep(date);
      setOpen(saved ? { quest: saved.quest, step: saved.step } : null);
    }
  }, [date, start]);

  useEffect(() => setOptimistic({}), [data]);

  const done = useMemo(() => {
    const set = new Set(data?.done ?? []);
    for (const [key, value] of Object.entries(optimistic)) {
      if (value) set.add(key);
      else set.delete(key);
    }
    return set;
  }, [data, optimistic]);

  const routine = data?.routine;
  const active = useMemo(() => {
    if (!routine) return null;
    const picked = open ? routine.quests.find((quest) => quest.id === open.quest) : null;
    if (picked) {
      return { quest: picked, step: Math.max(0, Math.min(open!.step, picked.steps.length - 1)) };
    }
    const resolved = resolveCurrentStep(routine, done, null);
    if (resolved) return resolved;
    const fallback = routine.quests[0];
    return fallback ? { quest: fallback, step: 0 } : null;
  }, [routine, open, done]);

  const stepSectionRef = useRef<HTMLDivElement>(null);
  const scrollToStart = useRef(start !== null);
  useEffect(() => {
    if (!routine || !scrollToStart.current) return;
    const timer = setTimeout(() => {
      scrollToStart.current = false;
      const top = (stepSectionRef.current?.getBoundingClientRect().top ?? 0) + window.scrollY;
      if (top > window.innerHeight * 0.6) window.scrollTo({ top: top - 160, behavior: "smooth" });
    }, 150);
    return () => clearTimeout(timer);
  }, [routine]);

  const handleSelectStep = (questId: string, stepIndex: number) => {
    setOpen({ quest: questId, step: stepIndex });
    saveCurrentStep(date, questId, stepIndex);
    updateStepUrl(questId, stepIndex);
    // read from further down: bring the new step's name back into view
    const bar = window.innerWidth < 900 ? 118 : 84;
    const top = (stepSectionRef.current?.getBoundingClientRect().top ?? 0) + window.scrollY - bar;
    if (window.scrollY > top) window.scrollTo({ top });
  };

  if (data === undefined) {
    return (
      <div className="mx-auto w-full max-w-[1280px] px-[clamp(16px,3.5vw,100px)] py-20">
        <Loading label="Loading the routine…" />
      </div>
    );
  }

  if (data === null || !active) {
    return (
      <RoutineEmpty
        date={date}
        today={today}
        byDate={byDate}
        removed={removed}
        onPickDay={onPickDay}
        onSaved={() => setOpen(null)}
      />
    );
  }

  return (
    <LoadedRoutine
      data={data}
      date={date}
      today={today}
      done={done}
      active={active}
      stepSectionRef={stepSectionRef}
      onRemoved={setRemoved}
      onSelectStep={handleSelectStep}
      onTick={(key, value) => setOptimistic((prev) => ({ ...prev, [key]: value }))}
    />
  );
}

function LoadedRoutine({
  data,
  date,
  today,
  done,
  active,
  stepSectionRef,
  onRemoved,
  onSelectStep,
  onTick,
}: {
  data: RoutineData;
  date: IsoDate;
  today: IsoDate;
  done: ReadonlySet<string>;
  active: { quest: RoutineQuest; step: number };
  stepSectionRef: React.RefObject<HTMLDivElement | null>;
  onRemoved: (gone: RemovedRoutine) => void;
  onSelectStep: (questId: string, stepIndex: number) => void;
  onTick: (key: string, done: boolean) => void;
}) {
  const toast = useToast();
  const tick = useMutation("routine.tick");
  const remove = useMutation("routine.remove");
  const restore = useMutation("routine.restore");

  const [planAgainOpen, setPlanAgainOpen] = useState(false);
  const [editScope, setEditScope] = useState<RoutineEditScope | null>(null);
  const [styleOpen, setStyleOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);

  const routine = data.routine;

  const flatSteps = useMemo(() => flattenRoutineSteps(routine, done), [routine, done]);
  const minutesLeft = useMemo(() => remainingMinutes(routine, done), [routine, done]);
  const hills = useMemo(() => buildRoutineHills(routine, done), [routine, done]);

  const handleToggle = async (quest: RoutineQuest, stepIndex: number) => {
    const key = stepKey(quest.id, stepIndex);
    const nextDone = !done.has(key);
    onTick(key, nextDone);
    const result = await tick.run({ date, step: key, done: nextDone });
    if (!result?.ok) {
      onTick(key, !nextDone);
      return;
    }
    if (!nextDone) {
      saveCurrentStep(date, quest.id, stepIndex);
      return;
    }
    const updatedDone = new Set(done).add(key);
    const next = resolveCurrentStep(routine, updatedDone, { quest: quest.id, step: stepIndex });
    if (!next || next.quest.id !== quest.id) {
      toast(`Quest done: **${quest.title}**`, "success");
    }
    if (next) {
      onSelectStep(next.quest.id, next.step);
    }
  };

  const handleRemove = async () => {
    const gone = await remove.run({ date });
    if (!gone) return;
    onRemoved(gone);
    toast("Routine removed.", "neutral", { label: "Undo", onClick: () => void restore.run(gone) });
  };

  const at = flatSteps.findIndex((item) => item.questId === active.quest.id && item.stepIndex === active.step);
  const actions: EditPlanAction[] = [
    { id: "json", label: "Edit with JSON", icon: "json", onClick: () => setEditScope({ kind: "all" }) },
    { id: "again", label: "Plan again", icon: "again", onClick: () => setPlanAgainOpen(true) },
    { id: "style", label: "Study style", icon: "edit", onClick: () => setStyleOpen(true) },
    ...(routine.notes.length > 0
      ? [{ id: "notes", label: "Notes from the AI", icon: "notes" as const, onClick: () => setNotesOpen(true) }]
      : []),
    { id: "remove", label: "Remove", icon: "remove", onClick: () => void handleRemove() },
  ];

  return (
    <div className={ROUTINE_PAGE}>
      <RoutineHead
        title={routine.title}
        intro={routine.intro}
        quests={routine.quests}
        done={done}
        minutesLeft={minutesLeft}
        current={active.quest.id}
        actions={actions}
        onOpenQuest={(id) => {
          const quest = routine.quests.find((item) => item.id === id);
          if (quest) onSelectStep(id, firstOpenStep(quest, done));
        }}
      />

      <RoutineHills
        className="-mt-10 max-[899px]:-mt-[26px]"
        quests={hills.quests}
        current={{ questId: active.quest.id, stepId: String(active.step) }}
        showTimes={false}
        onOpen={(questId, stepId) => onSelectStep(questId, Number(stepId))}
      />

      <RoutineGround quest={routine.quests.indexOf(active.quest)} step={active.step}>
        <RoutineBar steps={flatSteps} at={at} onOpen={onSelectStep} />
        <div ref={stepSectionRef} className="flex flex-[1_0_auto] flex-col">
          <RoutineStep
            key={stepKey(active.quest.id, active.step)}
            date={date}
            routine={routine}
            quest={active.quest}
            stepIndex={active.step}
            done={done}
            questions={data.questions}
            next={flatSteps[at + 1] ?? null}
            nowSlot={null}
            onOpen={onSelectStep}
            onToggle={() => void handleToggle(active.quest, active.step)}
            onEdit={() => setEditScope({ kind: "step", quest: active.quest.id, step: active.step })}
          />
        </div>
      </RoutineGround>

      <Dialog open={notesOpen} onClose={() => setNotesOpen(false)} title="Notes from the AI">
        <div className="grid gap-2.5">
          {routine.notes.map((note, index) => (
            <Text key={index}>{`**${note.title}:** ${note.body}`}</Text>
          ))}
        </div>
      </Dialog>
      <RoutinePlanAgain open={planAgainOpen} onClose={() => setPlanAgainOpen(false)} date={date} today={today} />
      {editScope && (
        <RoutineEditDialog
          date={date}
          today={today}
          routine={routine}
          savedAt={data.savedAt}
          initial={editScope}
          onClose={() => setEditScope(null)}
          onPlanAgain={() => setPlanAgainOpen(true)}
        />
      )}
      <StudyStyleDialog open={styleOpen} onClose={() => setStyleOpen(false)} />
    </div>
  );
}
