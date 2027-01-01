"use client";
// The cloud on Routine, Left over and Mistakes: the three places of Today you are not in now, and the way there. It keeps
// the open day (?day=). Today's own Day view draws the same cloud itself (BasketCloud in SkyClouds.tsx).

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useOpenDay } from "@/components/planner/PlanGate";
import { BasketCloud, type TodayPlace } from "@/components/today/SkyClouds";
import { pushQuery } from "@/components/utils/useTab";
import { formatShort, planToday, type IsoDate } from "@/lib/dates";
import { useQuery } from "@/lib/db/client";
import { pendingCount } from "@/lib/planner";
import { stepKeys } from "@/lib/routineFile";

/** The routine steps still open on a day; null without a routine. */
export function useStepsLeft(date: IsoDate): number | null {
  const { data } = useQuery("routine.timeline", { date });
  if (!data) return null;
  const done = new Set(data.done);
  return stepKeys(data.routine).filter((key) => !done.has(key)).length;
}

/** Goes to one of Today's four places with the open day kept. Views of /today change at once, without a page load. */
export function useGoToPlace(picked: IsoDate, today: IsoDate): (place: TodayPlace) => void {
  const router = useRouter();
  const pathname = usePathname();
  return (place) => {
    const params = new URLSearchParams();
    if (place === "left-over" || place === "mistakes") params.set("tab", place);
    if (picked !== today) params.set("day", picked);
    const target = place === "routine" ? "/routine" : "/today";
    if (target === pathname) return pushQuery(pathname, params);
    const query = params.toString();
    router.push(query ? `${target}?${query}` : target);
  };
}

export function PlaceCloud({ here, className }: { here: Exclude<TodayPlace, "day">; className?: string }) {
  const [today, setToday] = useState(planToday);
  useEffect(() => {
    const timer = setInterval(() => setToday(planToday()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const [picked] = useOpenDay(today);
  const { data: planner } = useQuery("planner.days");
  const { data: due } = useQuery("mistakes.due", { today });
  const steps = useStepsLeft(picked);
  const go = useGoToPlace(picked, today);
  return (
    <BasketCloud
      here={here}
      day={picked === today ? "Today" : formatShort(picked)}
      steps={steps}
      pending={planner ? pendingCount(planner.days, today) : null}
      due={due ?? null}
      onGo={go}
      className={className}
    />
  );
}
