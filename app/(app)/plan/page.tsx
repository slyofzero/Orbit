"use client";
// /plan: the wall calendar with rings and indigo header, beside the picked day's card.
// No big title: the calendar is the page and fills the window. "See it as a list" goes to /plan/list.

import { Suspense, useEffect, useState } from "react";
import { DatesDialog } from "@/components/plan/DatesDialog";
import { EditDayDialog } from "@/components/plan/EditDayDialog";
import { PlanCalendar } from "@/components/plan/PlanCalendar";
import { PlanDayCard } from "@/components/plan/PlanDayCard";
import { PlanGate, type PlanView } from "@/components/planner/PlanGate";
import { parseIso, type IsoDate } from "@/lib/dates";
import { useQuery } from "@/lib/db/client";

const ymOf = (d: IsoDate) => {
  const { y, m } = parseIso(d);
  return y * 12 + (m - 1);
};

export default function PlanPage() {
  return (
    <Suspense fallback={null}>
      <PlanGate>{(view) => <PlanCalendarScreen {...view} />}</PlanGate>
    </Suspense>
  );
}

function PlanCalendarScreen({ plan, days, today, hour }: PlanView) {
  const { data: milestonesData } = useQuery("dashboard.milestones");
  const milestones = milestonesData ?? [];
  const [selected, setSelected] = useState<IsoDate>(today);
  const [month, setMonth] = useState<number>(() => ymOf(today));
  const [editing, setEditing] = useState<IsoDate | null>(null);
  const [datesOpen, setDatesOpen] = useState(false);

  // Keep selected date inside the plan bounds when first loaded.
  useEffect(() => {
    if (selected < plan.starts_on) {
      setSelected(plan.starts_on);
      setMonth(ymOf(plan.starts_on));
    } else if (selected > plan.ends_on) {
      setSelected(plan.ends_on);
      setMonth(ymOf(plan.ends_on));
    }
  }, [plan.starts_on, plan.ends_on, selected]);

  return (
    <div className="max-[899px]:px-3 max-[899px]:pb-[90px]">
      <div className="flex flex-col gap-[18px] max-[899px]:pt-12 min-[900px]:absolute min-[900px]:inset-x-0 min-[900px]:top-[52px] min-[900px]:h-[max(520px,calc(100dvh-186px))] min-[900px]:flex-row min-[900px]:items-start min-[900px]:justify-between min-[900px]:gap-[49px] min-[900px]:pr-[43px] min-[900px]:pl-[clamp(16px,4vw,64px)]">
        <PlanCalendar
          plan={plan}
          days={days}
          milestones={milestones}
          today={today}
          selected={selected}
          onSelect={setSelected}
          month={month}
          onMonth={setMonth}
          onOpenDates={() => setDatesOpen(true)}
        />
        <PlanDayCard date={selected} today={today} milestones={milestones} onEdit={(date) => setEditing(date)} />
      </div>

      <EditDayDialog open={editing !== null} onClose={() => setEditing(null)} date={editing} clock={{ today, hour }} />
      <DatesDialog open={datesOpen} onClose={() => setDatesOpen(false)} />
    </div>
  );
}
