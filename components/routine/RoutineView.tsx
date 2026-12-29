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
import { useNowMinutes } from "@/components/routine/RoutineTimeline";
import { Dialog, Loading, Text, useToast } from "@/components/ui";
import type { EditPlanAction } from "@/components/today/EditPlanMenu";
import { useMutation, useQuery } from "@/lib/db/client";
import type { RemovedRoutine, RoutineData } from "@/lib/db/queries/routine";
import type { IsoDate } from "@/lib/dates";
import type { PlannerDay } from "@/lib/planner";
import type { RoutineEditScope } from "@/lib/routineEdit";
import { firstOpenStep, slotAt, stepKey, type RoutineQuest } from "@/lib/routineFile";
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
  const showTimes = useQuery("settings.all").data?.routine_times === "on";
  const setSetting = useMutation("settings.set");

  useEffect(() => setOptimistic({}), [data]);

  const toggleTimes = () => void setSetting.run({ key: "routine_times", value: showTimes ? "off" : "on" });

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
    const first =
      routine.quests.find((quest) => quest.steps.some((_, index) => !done.has(stepKey(quest.id, index)))) ??
      routine.quests[0];
    return { quest: first, step: firstOpenStep(first, done) };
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
      showTimes={showTimes}
      stepSectionRef={stepSectionRef}
      onToggleTimes={toggleTimes}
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
  showTimes,
  stepSectionRef,
  onToggleTimes,
  onRemoved,
  onSelectStep,
  onTick,
}: {
  data: RoutineData;
  date: IsoDate;
  today: IsoDate;
  done: ReadonlySet<string>;
  active: { quest: RoutineQuest; step: number };
  showTimes: boolean;
  stepSectionRef: React.RefObject<HTMLDivElement | null>;
  onToggleTimes: () => void;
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
  const nowMinutes = useNowMinutes(date === today ? today : null);
  const nowSlot = nowMinutes === null ? null : slotAt(routine.schedule, nowMinutes);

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
    if (!nextDone) return;
    const updatedDone = new Set(done).add(key);
    const leftInQuest = quest.steps.findIndex((_, index) => !updatedDone.has(stepKey(quest.id, index)));
    if (leftInQuest >= 0) {
      onSelectStep(quest.id, leftInQuest);
      return;
    }
    toast(`Quest done: **${quest.title}**`, "success");
    const nextQuest = routine.quests.find((item) =>
      item.steps.some((_, index) => !updatedDone.has(stepKey(item.id, index))),
    );
    if (nextQuest) {
      onSelectStep(nextQuest.id, firstOpenStep(nextQuest, updatedDone));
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
        hasSchedule={routine.schedule.length > 0}
        showTimes={showTimes}
        actions={actions}
        onToggleTimes={onToggleTimes}
        onOpenQuest={(id) => {
          const quest = routine.quests.find((item) => item.id === id);
          if (quest) onSelectStep(id, firstOpenStep(quest, done));
        }}
      />

      <RoutineHills
        className={
          showTimes
            ? "-mt-[18px] transition-[margin] duration-[900ms] max-[899px]:mt-1"
            : "-mt-10 transition-[margin] duration-[900ms] max-[899px]:-mt-[26px]"
        }
        quests={hills.quests}
        rests={hills.rests}
        current={{ questId: active.quest.id, stepId: String(active.step) }}
        showTimes={showTimes}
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
            nowSlot={nowSlot}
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
