"use client";
// /dashboard: v1's home screen. With no plan the app frame sends the user to /onboarding (or, if they skipped
// the setup, this page shows the setup guide and the cards that don't need a plan); right after a
// launch, LaunchWarp (components/app/Launch.tsx) plays over the dashboard and its sections rise in as the
// overlay dissolves.
import { useEffect, useState, type ReactNode } from "react";
import { useLaunch } from "@/components/app/Launch";
import { LAUNCH_MS } from "@/components/background/LaunchWarp";
import { Agenda } from "@/components/dashboard/Agenda";
import { CalendarCard, useDayFocus } from "@/components/dashboard/DayPanels";
import { Hero } from "@/components/dashboard/Hero";
import { MilestonesCard } from "@/components/dashboard/MilestonesCard";
import { SettingsBackup } from "@/components/dashboard/SettingsBackup";
import { StandingCard } from "@/components/dashboard/StandingCard";
import { MockScoresCard, WeakestCard, WeekCard } from "@/components/dashboard/Thirds";
import { cx } from "@/components/utils/cx";
import { SetupCard } from "@/components/dashboard/SetupCard";
import { TopRow } from "@/components/dashboard/TopRow";
import { useQuery } from "@/lib/db/client";
import { istHour, todayIST, type IsoDate } from "@/lib/dates";
import { Loading } from "@/components/ui";

/** After a launch: each section rises in, one after another, as the launch overlay fades (from ~1s). */
function Rise({ on, i, className, children }: { on: boolean; i: number; className?: string; children: ReactNode }) {
  if (!on) return className ? <div className={className}>{children}</div> : <>{children}</>;
  return (
    <div
      className={cx("animate-card-in", className)}
      style={{ animationDelay: `${LAUNCH_MS * 0.63 + i * 120}ms`, animationFillMode: "both" }}
    >
      {children}
    </div>
  );
}

// v1's dashboard grid: 12 columns. The main block (calendar 5 + agenda 4, then three cards of 3) takes 9,
// the side (milestones, where you stand) 3. Below 1500px both take the full width (the side as 2 columns);
// below 980px everything is one column. The side's two cards are always the same height (`auto-rows-fr`), side by
// side or stacked.
const GRID = "mt-[22px] grid grid-cols-12 items-start gap-[22px]";
const MAIN = "col-span-9 grid grid-cols-9 items-start gap-[22px] max-[1500px]:col-span-12 max-[980px]:grid-cols-1";
const SIDE =
  "col-span-3 grid auto-rows-fr gap-[22px] max-[1500px]:col-span-12 max-[1500px]:grid-cols-2 max-[980px]:grid-cols-1";
const CAL = "col-span-5 max-[980px]:col-span-1";
// the agenda is as tall as the calendar beside it and scrolls inside (v1)
const AGENDA = "col-span-4 max-[980px]:col-span-1 min-[981px]:relative min-[981px]:self-stretch";
const THIRD = "col-span-3 max-[980px]:col-span-1";

/** Everything under the hero. Reads the clock only in the browser, so the server and the first render agree. */
function DashboardBody({ landed }: { landed: boolean }) {
  const [now, setNow] = useState<{ today: IsoDate; hour: number } | null>(null);
  useEffect(() => setNow({ today: todayIST(), hour: istHour() }), []);
  return now ? <Body landed={landed} today={now.today} hour={now.hour} /> : <Loading label="Loading your day…" />;
}

function Body({ landed, today, hour }: { landed: boolean; today: IsoDate; hour: number }) {
  const focus = useDayFocus(today);
  if (!focus.cal) return <Loading label="Loading your day…" />;
  return (
    <>
      <div className={GRID}>
        <div className={MAIN}>
          <Rise on={landed} i={3} className={CAL}>
            <CalendarCard today={today} selected={focus.selected} onSelect={focus.pick} />
          </Rise>
          <Rise on={landed} i={4} className={AGENDA}>
            <Agenda today={today} hour={hour} selected={focus.selected} auto={focus.auto} pick={focus.pick} />
          </Rise>
          <Rise on={landed} i={5} className={THIRD}>
            <WeekCard today={today} />
          </Rise>
          <Rise on={landed} i={6} className={THIRD}>
            <MockScoresCard />
          </Rise>
          <Rise on={landed} i={7} className={THIRD}>
            <WeakestCard />
          </Rise>
        </div>
        <div className={SIDE}>
          <Rise on={landed} i={8} className="*:h-full">
            <MilestonesCard today={today} />
          </Rise>
          <Rise on={landed} i={9} className="*:h-full">
            <StandingCard today={today} />
          </Rise>
        </div>
      </div>
      <Rise on={landed} i={10}>
        <SettingsBackup />
      </Rise>
    </>
  );
}

/** Set up skipped and no plan yet: the setup guide, and (once questions are loaded) the cards that don't need a
 *  plan. The plan's cards (countdown, calendar, agenda, last 7 days, milestones) appear once one is loaded. */
function NoPlanDashboard({ hasQuestions }: { hasQuestions: boolean }) {
  return (
    <div className="px-[clamp(18px,3.5vw,44px)] pt-[34px] pb-20 max-[760px]:pb-[100px]">
      <TopRow />
      <SetupCard />
      {hasQuestions && (
        <div className="mb-[22px] grid items-start gap-[22px] min-[980px]:grid-cols-2">
          <MockScoresCard />
          <WeakestCard />
        </div>
      )}
      <SettingsBackup />
    </div>
  );
}

export default function DashboardPage() {
  const { data } = useQuery("setup.status");
  const { landed } = useLaunch(); // right after a launch the sections rise in (once, as they mount)
  // No plan and setup not skipped: AppFrame sends the user to /onboarding. The launch overlay lives in
  // LaunchProvider, so it keeps playing across that route change.
  if (!data) return <Loading label="Loading your dashboard…" />;
  if (!data.hasPlan) return <NoPlanDashboard hasQuestions={data.hasQuestions} />;

  // v1's page padding (the app frame has none, so the welcome can run edge to edge)
  return (
    <div className="px-[clamp(18px,3.5vw,44px)] pt-[34px] pb-20 max-[760px]:pb-[100px]">
      <Rise on={landed} i={0}>
        <TopRow />
      </Rise>
      <Rise on={landed} i={1}>
        <SetupCard />
      </Rise>
      <Rise on={landed} i={2}>
        <Hero />
      </Rise>
      <DashboardBody landed={landed} />
    </div>
  );
}
