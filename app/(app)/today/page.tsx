"use client";
// /today: Today's sky screen (Day, Routine link, Left over, Mistakes).
// No SkyPage or old Page wrapper: uses its own edge-to-edge padding and leaves room for the rooftop moon/wall.

import { useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { MistakeList } from "@/components/planner/MistakeList";
import { PendingList } from "@/components/planner/PendingList";
import { useOpenDay } from "@/components/planner/PlanGate";
import { PlaceMoves } from "@/components/today/PlaceMoves";
import { TodayDayView } from "@/components/today/TodayDayView";
import { EditPlanGrid, EditPlanMenu } from "@/components/today/EditPlanMenu";
import { PLAN_MENU_SPOT, usePlanMenu } from "@/components/today/usePlanMenu";
import { IconGitHub } from "@/components/icons";
import { Link, Loading } from "@/components/ui";
import { useTab } from "@/components/utils/useTab";
import { planClock, type IsoDate } from "@/lib/dates";
import { useQuery } from "@/lib/db/client";
import { pendingCount } from "@/lib/planner";

type TodayView = "day" | "left-over" | "mistakes";
const VIEWS: readonly TodayView[] = ["day", "left-over", "mistakes"];
/** The desk and the table run from edge to edge, so those views take the page's side margins themselves. */
const GUTTER = "px-[clamp(16px,3.5vw,100px)]";

/** useSearchParams (tab and day) needs a Suspense boundary. */
export default function TodayPage() {
  return (
    <Suspense fallback={null}>
      <TodayShell />
    </Suspense>
  );
}

function TodayShell() {
  const router = useRouter();
  const [now, setNow] = useState<{ today: IsoDate; hour: number } | null>(null);
  useEffect(() => {
    const read = () => setNow((was) => (was?.today === planClock().today ? was : planClock()));
    read();
    const timer = setInterval(read, 30_000);
    return () => clearInterval(timer);
  }, []);

  const { data } = useQuery("planner.days");

  useEffect(() => {
    if (data === null) router.replace("/?start=choose");
  }, [data, router]);

  return (
    <div className="sky-ink overflow-x-clip">
      {data === undefined || data === null || !now ? (
        <div className={`pt-16 ${GUTTER}`}>
          <Loading label="Loading your plan…" />
        </div>
      ) : (
        <TodayContent
          plan={data.plan}
          days={data.days}
          today={now.today}
          hour={now.hour}
          onDayOver={() => setNow(planClock())}
        />
      )}
    </div>
  );
}

function TodayContent({
  plan,
  days,
  today,
  hour,
  onDayOver,
}: {
  plan: { name: string; starts_on: IsoDate; ends_on: IsoDate };
  days: NonNullable<ReturnType<typeof useQuery<"planner.days">>["data"]>["days"];
  today: IsoDate;
  hour: number;
  onDayOver: () => void;
}) {
  const [view] = useTab(VIEWS, "day");
  const [picked, setPicked] = useOpenDay(today);
  const { data: dueCount } = useQuery("mistakes.due", { today });
  const pending = pendingCount(days, today);
  const due = dueCount ?? 0;
  const { data: pickedDay } = useQuery("dashboard.day", { date: picked, today });
  const menu = usePlanMenu({
    date: picked,
    dayId: pickedDay?.day?.id,
    hasItems: (pickedDay?.questions.total ?? 0) > 0,
    today,
    hour,
    planName: plan.name,
  });

  const editPlan = (
    <EditPlanGrid actions={menu.actions} className="mx-auto mt-10 w-full max-w-[1240px] min-[901px]:hidden!" />
  );
  return (
    <>
      <PlaceMoves view={view}>
        {view === "day" ? (
          <div className={GUTTER}>
            <TodayDayView
              plan={plan}
              days={days}
              picked={picked}
              onPick={setPicked}
              today={today}
              hour={hour}
              onDayOver={onDayOver}
              pending={pending}
              due={due}
            />
          </div>
        ) : (
          <>
            <div className={GUTTER}>
              <div className={PLAN_MENU_SPOT}>
                <Link
                  href="https://github.com/slyofzero/Orbit"
                  variant="nav"
                  className="h-11! min-h-11! gap-2! rounded-[13px]! bg-wood-dark! px-4! py-0! font-body! text-sm! font-medium! whitespace-nowrap text-cream! shadow-[0_4px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)] hover:bg-wood! hover:text-cream! focus-visible:bg-wood! focus-visible:text-cream!"
                >
                  <IconGitHub className="size-[18px]" />
                  GitHub
                </Link>
                <EditPlanMenu actions={menu.actions} />
              </div>
            </div>
            {view === "left-over" ? (
              <PendingList today={today} gutter={GUTTER}>
                {editPlan}
              </PendingList>
            ) : (
              <MistakeList today={today} gutter={GUTTER}>
                {editPlan}
              </MistakeList>
            )}
          </>
        )}
      </PlaceMoves>
      {view !== "day" && menu.dialogs}
    </>
  );
}
