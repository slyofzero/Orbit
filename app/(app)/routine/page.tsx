"use client";
// /routine: full-width Routine page with sky header, RoutineHills across the window, and the open step on
// solid ground below. Keeps ?day=, ?quest=&step=, and reminder links (?routine=&at=&step=).

import { useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";
import { PlanGate, useOpenDay, type PlanView } from "@/components/planner/PlanGate";
import { RoutineView } from "@/components/routine/RoutineView";
import { routineLink } from "@/lib/routineReminder";

/** useSearchParams (day, quest, step, reminder) needs a Suspense boundary. */
export default function RoutinePage() {
  return (
    <div className="w-full min-w-0">
      <Suspense fallback={null}>
        <PlanGate>{(view) => <DayRoutine {...view} />}</PlanGate>
      </Suspense>
    </div>
  );
}

function DayRoutine({ days, today }: PlanView) {
  const params = useSearchParams();
  const [picked, setPicked] = useOpenDay(today);
  const byDate = useMemo(() => new Map(days.map((day) => [day.on_date, day])), [days]);

  const reminder = routineLink(params, today);
  const questParam = params.get("quest");
  const stepParam = params.get("step");
  const start =
    picked === today && reminder?.start
      ? reminder.start
      : questParam
        ? { quest: questParam, step: Math.max(0, Number.parseInt(stepParam ?? "0", 10) || 0) }
        : null;

  return <RoutineView key={picked} date={picked} today={today} byDate={byDate} onPickDay={setPicked} start={start} />;
}
