"use client";
// /planner: tabs "Days", "Full plan" (every day, by month and week), "Pending" (what is still undone on each
// past day, with a count: components/planner/PendingList.tsx) and "Mistake log" (each day's questions still
// wrong and when they come back, with a count of those due: components/planner/MistakeList.tsx).
// The open tab is in the address (?tab=days | full_plan | pending | mistakes); each tab's content pops in,
// piece by piece, when it opens. Link questions and Study style (how the user likes to study, carried by every routine prompt:
// components/routine/RoutineStyle.tsx) sit beside Manage plan (/planner/manage), where the rest of
// the plan's actions live.
// "Days": one day open, the week around it always in view. The Day | Routine switch sits at the end of the tabs row;
// in Routine, a button beside it hides or shows the side panel (the clock and the timeline). Both are remembered.
//   - The week strip (full width, components/planner/WeekStrip.tsx): click a day to open it, ‹ › a week, ← / → a day.
//   - Left: the open day, its tasks folded so a long day stays short (components/planner/DayPanel.tsx).
//   - Right, sticky on wide screens: the day clock, today's whatever day is open, counting down to the end
//     of the plan's day at 3 AM IST (components/planner/DayClock.tsx); the open day's Practice; Up next
//     (components/planner/DaySide.tsx). Phones get one column: clock, day, practice, up next. The clock card can
//     be a Pomodoro clock instead (its own switch).

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useTab } from "@/components/utils/useTab";
import { Page } from "@/components/app/Page";
import { PageQuote } from "@/components/app/PageQuote";
import { KIND_LABEL, KIND_PILL } from "@/components/dashboard/kit";
import { IconCalendar, IconClock, IconSidebar, IconSparkle } from "@/components/icons";
import { DayClock } from "@/components/planner/DayClock";
import { DayPanel } from "@/components/planner/DayPanel";
import { CatchUp, PracticeCard, UpNext } from "@/components/planner/DaySide";
import { MistakeList } from "@/components/planner/MistakeList";
import { PendingList } from "@/components/planner/PendingList";
import { Pop } from "@/components/planner/Pop";
import { LinkQuestions } from "@/components/planner/PlanActions";
import { RowBody } from "@/components/planner/DayBody";
import { WeekStrip } from "@/components/planner/WeekStrip";
import { RoutineView } from "@/components/routine/RoutineView";
import { StudyStyleButton } from "@/components/routine/RoutineStyle";
import {
  Button,
  DayRow,
  DayStrip,
  Disclosure,
  EmptyState,
  Heading,
  IconButton,
  Loading,
  Pill,
  Segmented,
  Tabs,
  Text,
  Tooltip,
} from "@/components/ui";
import { useQuery } from "@/lib/db/client";
import { routineLink } from "@/lib/routineReminder";
import { WEEKDAYS_SHORT, formatShort, parseIso, planClock, weekday, type IsoDate } from "@/lib/dates";
import {
  dayCount,
  dayState,
  groupByMonth,
  pendingCount,
  stripLabel,
  stripSegments,
  type PlannerDay,
} from "@/lib/planner";

const VIEWS = ["days", "full_plan", "pending", "mistakes"] as const;
const DAY_VIEW_KEY = "orbit.planner.dayView"; // the Days tab's Day | Routine choice
const SIDE_KEY = "orbit.planner.routineSide"; // "off" = the Routine view's side panel hidden
type Clock = { today: IsoDate; hour: number };

/** useSearchParams (the tab) needs a Suspense boundary. */
export default function PlannerPage() {
  return (
    <Suspense fallback={null}>
      <PlannerLoader />
    </Suspense>
  );
}

/** Reads the clock only in the browser, so the server and the first render agree. */
function PlannerLoader() {
  const [now, setNow] = useState<Clock | null>(null);
  useEffect(() => setNow(planClock()), []);
  const { data } = useQuery("planner.days");
  if (data === undefined || !now) return <Loading label="Loading your plan…" />;
  return (
    <Page>
      {data ? (
        <Planner plan={data.plan} days={data.days} {...now} onDayOver={() => setNow(planClock())} />
      ) : (
        <EmptyState
          title="No plan yet"
          action={
            <Button variant="primary" href="/onboarding">
              Load a plan
            </Button>
          }
        >
          Load a plan and this page fills with what to do each day, with your milestones. Nothing is built in.
        </EmptyState>
      )}
    </Page>
  );
}

function Planner({
  plan,
  days,
  today,
  hour,
  onDayOver,
}: {
  plan: { name: string; starts_on: IsoDate; ends_on: IsoDate };
  days: PlannerDay[];
  onDayOver: () => void; // the plan's day ended (3 AM): read the clock again
} & Clock) {
  const [view, setView] = useTab(VIEWS, "days");
  const [picked, setPicked] = useState<IsoDate>(today); // the open day on "Days"
  const [linking, setLinking] = useState(false);
  const { data: due } = useQuery("mistakes.due", { today });
  const pending = pendingCount(days, today);
  const byDate = useMemo(() => new Map(days.map((d) => [d.on_date, d])), [days]);
  // Days tab: the open day as its tasks (Day) or as its routine (quests and a timeline). Not in the address: a new
  // query string remounts the page (app/(app)/template.tsx), which would drop the picked day. Remembered instead.
  // A routine reminder's address (lib/routineReminder.ts) opens today's routine on its step, whatever was remembered.
  const link = routineLink(useSearchParams(), today);
  const [dayView, setDayViewState] = useState<"day" | "routine">(link ? "routine" : "day");
  const [side, setSideState] = useState(true);
  useEffect(() => {
    if (localStorage.getItem(DAY_VIEW_KEY) === "routine") setDayViewState("routine");
    if (localStorage.getItem(SIDE_KEY) === "off") setSideState(false);
  }, []);
  const setDayView = (v: "day" | "routine") => {
    setDayViewState(v);
    localStorage.setItem(DAY_VIEW_KEY, v);
  };
  const setSide = (on: boolean) => {
    setSideState(on);
    localStorage.setItem(SIDE_KEY, on ? "on" : "off");
  };
  // The day clock moves the page on when the day ends; with the side panel hidden it isn't there, so check here too.
  const dayOver = useRef(onDayOver);
  dayOver.current = onDayOver;
  useEffect(() => {
    const t = setInterval(() => {
      if (planClock().today !== today) dayOver.current();
    }, 30_000);
    return () => clearInterval(t);
  }, [today]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5 justify-between">
        <Heading level={1} className="mr-2">
          Planner
        </Heading>
        <PageQuote className="order-last min-w-0 basis-full min-[1300px]:order-none min-[1300px]:flex-1 min-[1300px]:basis-0" />
        <div className="flex flex-wrap gap-2">
          <Tooltip
            placement="bottom"
            content="Let an AI chat pair each open day with practice questions from your bank. You copy one prompt, paste its reply back, and every day gets **questions that match its topics**, so you open a day and just practise. Past days are never changed."
          >
            <Button variant="special" icon={<IconSparkle />} onClick={() => setLinking(true)}>
              Link questions
            </Button>
          </Tooltip>
          <StudyStyleButton />
          <Button variant="soft" href="/planner/manage">
            Manage plan
          </Button>
        </div>
      </div>
      <LinkQuestions open={linking} onClose={() => setLinking(false)} clock={{ today, hour }} />
      <Text variant="hint" className="mt-1 mb-4">
        {plan.name}
      </Text>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Tabs
          label="Planner views"
          value={view}
          onChange={setView}
          tabs={[
            { value: "days", label: "Days" },
            { value: "full_plan", label: "Full plan" },
            { value: "pending", label: "Pending", ...(pending ? { count: pending } : {}) },
            { value: "mistakes", label: "Mistake log", ...(due ? { count: due } : {}) },
          ]}
        />
        {view === "days" && (
          <div className="flex items-center gap-2">
            {dayView === "routine" && (
              <Tooltip
                placement="bottom"
                content={
                  side
                    ? "**Hide the side panel**: the day clock (time left, or your Pomodoro) and the routine's timeline. The routine then takes the full width. Press again to bring them back."
                    : "**Show the side panel** again: the day clock (time left, or your Pomodoro) and the routine's timeline, beside the routine."
                }
              >
                <IconButton
                  size="sm"
                  label={side ? "Hide the side panel (clock and timeline)" : "Show the side panel (clock and timeline)"}
                  title={undefined}
                  aria-pressed={side}
                  onClick={() => setSide(!side)}
                >
                  <IconSidebar open={side} />
                </IconButton>
              </Tooltip>
            )}
            <Segmented
              label="Show the day as"
              size="sm"
              value={dayView}
              onChange={setDayView}
              segments={[
                { value: "day", label: "Day", icon: <IconCalendar /> },
                { value: "routine", label: "Routine", icon: <IconClock /> },
              ]}
            />
          </div>
        )}
      </div>

      {/* keyed by the tab, so switching tabs mounts the new content and its pieces pop in again */}
      <div key={view} className="mt-5">
        {view === "days" && (
          <>
            <WeekStrip picked={picked} onPick={setPicked} today={today} byDate={byDate} />
            {dayView === "routine" ? (
              <div className="mt-5">
                <RoutineView
                  key={picked}
                  date={picked}
                  today={today}
                  onDayOver={onDayOver}
                  side={side}
                  start={picked === today ? link?.start : null}
                />
              </div>
            ) : (
              <div className="mt-5 grid items-start gap-5 min-[1100px]:grid-cols-[minmax(0,1fr)_380px]">
                {/* the clock comes first on phones, on the right on wide screens */}
                <aside className="grid gap-5 min-[1100px]:sticky min-[1100px]:top-6 min-[1100px]:col-start-2 min-[1100px]:row-start-1">
                  <Pop i={0}>
                    {/* keyed by the day, so a new day starts a fresh clock */}
                    <DayClock key={today} today={today} onDayOver={onDayOver} />
                  </Pop>
                  <Pop i={2}>
                    <PracticeCard date={picked} today={today} hour={hour} />
                  </Pop>
                  <Pop i={3}>
                    <UpNext from={picked} today={today} days={days} onPick={setPicked} />
                  </Pop>
                </aside>
                <div className="min-w-0 min-[1100px]:col-start-1 min-[1100px]:row-start-1">
                  <Pop i={1}>
                    {/* keyed by the day, so its folds start closed */}
                    <DayPanel key={picked} date={picked} today={today} hour={hour} plan={plan} />
                  </Pop>
                  {picked === today && (
                    <Pop i={4} className="mt-5">
                      <CatchUp today={today} days={days} />
                    </Pop>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {view === "pending" && <PendingList today={today} />}

        {view === "mistakes" && <MistakeList today={today} />}

        {view === "full_plan" && <FullPlan days={days} today={today} hour={hour} />}
      </div>
    </>
  );
}

/** One day as a row; opening it loads the day's body. */
function Row({ d, today, hour }: { d: PlannerDay } & Clock) {
  const state = dayState(d, today);
  return (
    <DayRow
      lead={{ big: String(parseIso(d.on_date).d), small: WEEKDAYS_SHORT[weekday(d.on_date)] }}
      title={d.title ?? KIND_LABEL[d.kind]}
      end={<Pill tone={KIND_PILL[d.kind]}>{KIND_LABEL[d.kind]}</Pill>}
      count={dayCount(d)}
      today={d.on_date === today}
      past={d.on_date < today}
      tone={state === "won" ? "won" : state === "missed" ? "missed" : undefined}
    >
      <RowBody date={d.on_date} today={today} hour={hour} />
    </DayRow>
  );
}

/** "Full plan": one section per month (the current one open), weeks inside, each day a row. */
function FullPlan({ days, today, hour }: { days: PlannerDay[] } & Clock) {
  return (
    <div className="grid gap-2">
      {groupByMonth(days, today).map((m, mi) => {
        const segments = stripSegments(m.days, today);
        return (
          <Pop key={m.key} i={mi}>
            <Disclosure
              defaultOpen={m.current}
              className="rounded-[18px]"
              bodyClassName="grid gap-2.5 px-3.5 pt-1 pb-3.5"
              title={
                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 py-1">
                  <Heading level={2} className="flex-1 text-[1.12rem]">
                    {m.label}
                  </Heading>
                  <Text as="span" variant="hint" className="font-normal">
                    {`${formatShort(m.from)} to ${formatShort(m.to)}`}
                  </Text>
                  <DayStrip segments={segments} label={stripLabel(segments)} />
                </span>
              }
            >
              {m.weeks.map((w, i) => (
                <div key={w.start}>
                  <Text
                    className={
                      i === 0
                        ? "mt-1 mb-2.5 font-display text-[1.15rem] font-bold"
                        : "mt-5 mb-2.5 font-display text-[1.15rem] font-bold"
                    }
                  >
                    {w.label}
                  </Text>
                  <div className="grid gap-1.5">
                    {w.days.map((d) => (
                      <Row key={d.on_date} d={d} today={today} hour={hour} />
                    ))}
                  </div>
                </div>
              ))}
            </Disclosure>
          </Pop>
        );
      })}
    </div>
  );
}
