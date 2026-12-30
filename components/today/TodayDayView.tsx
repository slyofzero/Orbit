"use client";
// Today's Day view, laid out like the mockup: tabs + date + week of moons | the moon with what is left | clock, diyas
// and coming dates; the tasks as lamps underneath. Everything else about the day is in the Edit plan menu.

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { KIND_LABEL } from "@/components/dashboard/kit";
import { IconCopy, IconGitHub, IconPencil } from "@/components/icons";
import { MoonSeat, useGround } from "@/components/rooftop";
import { AllTasksDialog } from "@/components/today/AllTasksDialog";
import { DateLanterns } from "@/components/today/DateLanterns";
import { DayClockFace } from "@/components/today/DayClockFace";
import { DayQuestionsDialog } from "@/components/today/DayQuestionsDialog";
import { DiyaRow } from "@/components/today/DiyaRow";
import { EditPlanGrid, EditPlanMenu } from "@/components/today/EditPlanMenu";
import { MoonCount } from "@/components/today/MoonCount";
import { MoonWeek, moonWeekDays } from "@/components/today/MoonWeek";
import { SkyButton } from "@/components/today/SkyButton";
import { TaskLamps } from "@/components/today/TaskLamps";
import { TodayTabs, type TodayView } from "@/components/today/TodayTabs";
import { Button, Heading, Link, Text, copyText, useToast } from "@/components/ui";
import { PLAN_MENU_SPOT, usePlanMenu } from "@/components/today/usePlanMenu";
import { useArrowNav } from "@/components/utils/useArrowNav";
import { dayHelpPrompt } from "@/lib/dashboard";
import {
  WEEKDAYS_SHORT,
  addDays,
  dayEndsAt,
  daysBetween,
  formatLong,
  formatShort,
  weekday,
  type IsoDate,
} from "@/lib/dates";
import { useMutation, useQuery } from "@/lib/db/client";
import { emptyDayNote, type PlannerDay } from "@/lib/planner";
import { STREAK_PART } from "@/lib/runway";
import { formatMinutesShort } from "@/lib/todayScene";

function dayHeadingText(date: IsoDate, today: IsoDate): string {
  const full = formatLong(date);
  if (date === addDays(today, 1)) return `Tomorrow, ${full}`;
  if (date === addDays(today, -1)) return `Yesterday, ${full}`;
  return full;
}

export function TodayDayView({
  plan,
  days,
  picked,
  onPick,
  today,
  hour,
  onDayOver,
  pending,
  due,
  onTabChange,
}: {
  plan: { name: string; starts_on: IsoDate; ends_on: IsoDate };
  days: PlannerDay[];
  picked: IsoDate;
  onPick: (date: IsoDate) => void;
  today: IsoDate;
  hour: number;
  onDayOver: () => void;
  pending: number;
  due: number;
  onTabChange: (view: TodayView) => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const groundRef = useGround();
  const { run: tickTask } = useMutation("plan.tickTask");
  const { run: tickDay } = useMutation("plan.tickDay");

  const { data } = useQuery("dashboard.day", { date: picked, today });
  const { data: milestones } = useQuery("dashboard.milestones");
  const { data: settings } = useQuery("settings.all");
  const name = (settings?.name ?? "").trim();

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const [allTasksOpen, setAllTasksOpen] = useState(false);
  const [questionsOpen, setQuestionsOpen] = useState(false);

  const day = data?.day ?? null;
  const tasks = data?.tasks ?? [];
  const questions = data?.questions ?? { total: 0, answered: 0, correct: 0 };
  const topics = data?.topics ?? [];
  const isToday = picked === today;
  const isExam = day?.kind === "exam";

  // Day-end callback for Today's clock
  const endMs = dayEndsAt(today);
  const leftMs = Math.max(0, endMs - now);
  const firedRef = useRef(false);
  const overRef = useRef(onDayOver);
  overRef.current = onDayOver;
  useEffect(() => {
    if (!isToday || leftMs > 0 || firedRef.current) return;
    firedRef.current = true;
    overRef.current();
  }, [isToday, leftMs]);

  useArrowNav(
    () => onPick(addDays(picked, -1)),
    () => onPick(addDays(picked, 1)),
  );

  const byDate = useMemo(() => new Map(days.map((d) => [d.on_date, d])), [days]);
  const weekDays = useMemo(() => moonWeekDays(picked, byDate, today), [picked, byDate, today]);

  const upcomingLanterns = useMemo(
    () =>
      (milestones ?? [])
        .filter((m) => m.on_date >= today)
        .sort((a, b) => a.on_date.localeCompare(b.on_date))
        .map((m) => ({
          id: m.id,
          name: m.name,
          days: Math.max(0, daysBetween(today, m.on_date)),
          label: `${WEEKDAYS_SHORT[weekday(m.on_date)]} ${formatShort(m.on_date)}`,
        })),
    [milestones, today],
  );

  // Moon count state: questions to go, or tasks to go when no questions are linked
  const tasksDone = tasks.filter((t) => t.done).length;
  const tasksLeft = tasks.length - tasksDone;
  const questionsLeft = Math.max(0, questions.total - questions.answered);
  const allTasksDone = tasks.length > 0 && tasksLeft === 0;
  const nextTaskId = isToday ? tasks.find((t) => !t.done)?.id : undefined;

  let moonLeft = 0;
  let moonTotal = 0;
  let moonCaption = "No items yet";
  if (questions.total > 0) {
    moonTotal = questions.total;
    moonLeft = questionsLeft;
    moonCaption = questionsLeft === 0 ? "answered, all done" : questionsLeft === 1 ? "item to go" : "items to go";
  } else if (tasks.length > 0) {
    moonTotal = tasks.length;
    moonLeft = tasksLeft;
    moonCaption = tasksLeft === 0 ? "all done" : tasksLeft === 1 ? "task to go" : "tasks to go";
  } else if (isExam) {
    moonCaption = "Exam day";
  }

  // Subtitle wording matching every state
  const subtitle = (() => {
    if (!data) return "";
    if (!day) return `Nothing is planned for this day. ${emptyDayNote(picked, plan)}`.trim();
    if (isExam) return "Everything has led to this one.";
    const hoursLabel = day.hours ? `, ${formatMinutesShort(Math.round(day.hours * 60))}` : "";
    const kindLabel = KIND_LABEL[day.kind];
    const about = `${day.title ? `${day.title}. ` : ""}${kindLabel.charAt(0).toUpperCase() + kindLabel.slice(1)}${hoursLabel}.`;
    if (!isToday) return about;
    const named = name ? `, ${name}` : "";
    if (!tasks.length && !questions.total) return "No tasks today.";
    if (tasks.length > 0 && tasksLeft === 0) {
      return questionsLeft > 0
        ? `Every task done${named}. Only the items are left.`
        : `All done${named}. Look up for a bit.`;
    }
    return about;
  })();

  // Streak diyas for today (counts tasks + questions equally, matching lib/dayClock.ts)
  const streakTotal = tasks.length + questions.total;
  const streakDone = tasksDone + questions.answered;
  const streakGoal = streakTotal > 0 ? Math.ceil(streakTotal * STREAK_PART - 1e-9) : 0;

  // IST wall clock minutes for DayClockFace
  const istNow = new Date(now + 330 * 60_000);
  const minutesNow = istNow.getUTCHours() * 60 + istNow.getUTCMinutes();
  const minutesLeft = Math.max(0, Math.round(leftMs / 60_000));

  const menu = usePlanMenu({
    date: picked,
    dayId: day?.id,
    hasItems: questions.total > 0,
    today,
    hour,
    planName: plan.name,
    onSeeTasks: tasks.length > 0 ? () => setAllTasksOpen(true) : undefined,
    onSeeItems: questions.total > 0 ? () => setQuestionsOpen(true) : undefined,
  });

  const handleCopyDay = async () => {
    if (!day) return;
    const prompt = dayHelpPrompt({
      date: picked,
      kindLabel: KIND_LABEL[day.kind],
      hours: day.hours,
      title: day.title,
      note: day.note,
      tasks: tasks.map((t) => t.body),
      topics: topics.map((t) => t.name),
      questions: questions.total,
    });
    const ok = await copyText(prompt);
    toast(ok ? "Copied. Paste it into an AI chat." : "Could not copy to clipboard.", ok ? "success" : "error");
  };

  const start = isExam ? null : questions.total > 0 ? (
    <Button variant="primary" className="min-w-[180px]" href={`/practice/day?date=${picked}`}>
      {questionsLeft === 0 ? "Look back" : isToday ? "Practise these" : "Open these"}
    </Button>
  ) : day?.kind === "mock" ? (
    <Button variant="primary" className="min-w-[180px]" href="/practice/mocks">
      Start the mock
    </Button>
  ) : (
    <Button variant="primary" className="min-w-[180px]" onClick={menu.openLink}>
      Link items
    </Button>
  );

  return (
    <>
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

      {/* Tabs, date and week | the moon | what is left of today and the coming dates; the lamps under all three.
          On a phone the columns dissolve and `order` puts the moon first, then the tasks, then the dates. */}
      <div
        ref={groundRef}
        className="mx-auto w-full max-w-[1240px] max-[900px]:flex max-[900px]:flex-col max-[900px]:pt-[68px] min-[901px]:grid min-[901px]:grid-cols-[minmax(0,1fr)_258px_minmax(0,1fr)] min-[901px]:gap-x-[clamp(24px,3.5vw,56px)] min-[901px]:pt-[76px] min-[901px]:max-[1150px]:grid-cols-[minmax(0,1fr)_240px_minmax(0,1fr)] min-[901px]:max-[1150px]:gap-x-[18px]"
      >
        <div className="min-w-0 max-[900px]:contents min-[901px]:pt-4">
          <TodayTabs view="day" onChange={onTabChange} pending={pending} due={due} picked={picked} today={today} />
          <header className="mt-6 max-[900px]:mt-2.5">
            <Heading
              level={1}
              className="text-[40px]! leading-[46px]! text-on-sky! max-[900px]:text-[28px]! max-[900px]:leading-[1.15]!"
            >
              {dayHeadingText(picked, today)}
            </Heading>
            {subtitle && <Text className="mt-1.5 text-on-sky-2!">{subtitle}</Text>}
          </header>
          <MoonWeek
            className="mt-4 -ml-2 max-[900px]:-mx-1.5 max-[900px]:mt-2.5"
            days={weekDays}
            selected={picked}
            onSelect={onPick}
            onPrevious={() => onPick(addDays(picked, -7))}
            onNext={() => onPick(addDays(picked, 7))}
          />
        </div>

        <div className="relative z-1 grid justify-items-center justify-self-center max-[900px]:order-1 max-[900px]:mt-4 max-[900px]:self-center">
          <MoonSeat
            aria-hidden="true"
            className="pointer-events-none absolute top-[29px] left-1/2 size-[200px] -translate-x-1/2 max-[1150px]:size-[178px] max-[900px]:top-[26px] max-[900px]:size-[168px]"
          />
          <MoonCount left={moonLeft} total={moonTotal} caption={moonCaption} className="relative">
            {start ?? <Text className="text-on-sky!">No practice today. Good luck!</Text>}
          </MoonCount>
        </div>

        <div className="min-w-0 max-[900px]:contents">
          <div className="flex h-[92px] items-center gap-x-[30px] gap-y-3.5 min-[901px]:mb-5 max-[1150px]:gap-x-3.5 max-[900px]:mt-5 max-[900px]:h-auto max-[900px]:justify-between max-[900px]:gap-x-[18px] max-[900px]:empty:hidden">
            {isToday && !isExam && (
              <>
                <DayClockFace minutesNow={minutesNow} minutesLeft={minutesLeft} />
                <DiyaRow lit={streakDone} goal={streakGoal} />
              </>
            )}
          </div>
          <section className="min-w-0 max-[900px]:order-3 max-[900px]:mt-[30px]">
            <div className="mb-0.5 flex min-h-9 items-baseline justify-between gap-3">
              <Heading level={2} className="text-[20px]! text-on-sky!">
                Counting down to
              </Heading>
              <Link
                href="/plan/list?open=dates"
                className="text-base! font-medium! text-accent! underline underline-offset-4"
              >
                {upcomingLanterns.length > 0 ? "Change dates" : "Add a date"}
              </Link>
            </div>
            <DateLanterns dates={upcomingLanterns} onPress={() => router.push("/plan/list?open=dates")} />
          </section>
        </div>

        <section
          className="col-span-full pt-3.5 text-center max-[900px]:order-2 max-[900px]:pt-[22px] max-[900px]:text-left"
          aria-label="Tasks"
        >
          {tasks.length > 0 ? (
            <TaskLamps
              tasks={tasks.map((t) => ({ id: t.id, name: t.body, done: t.done }))}
              next={nextTaskId}
              onToggle={(taskId) => {
                const found = tasks.find((t) => t.id === taskId);
                if (found) void tickTask({ taskId, done: !found.done });
              }}
              onSeeAll={() => setAllTasksOpen(true)}
            />
          ) : (
            <Text className="text-on-sky-2!">
              {isExam
                ? "Your exam is the only thing on this day."
                : questions.total > 0
                  ? "No tasks on this day, only the items."
                  : "Nothing is planned for this day. A quiet day is part of the plan too."}
            </Text>
          )}
          <div className="mt-[18px] flex flex-wrap justify-center gap-2 max-[900px]:justify-start">
            {tasks.length > 0 ? (
              <>
                <SkyButton icon={<IconPencil className="size-4" />} href={`/plan/list?edit=${picked}`}>
                  Edit this day
                </SkyButton>
                <SkyButton icon={<IconCopy className="size-4" />} onClick={() => void handleCopyDay()}>
                  Copy this day
                </SkyButton>
              </>
            ) : (
              !isExam && <SkyButton href={`/plan/list?edit=${picked}`}>Plan something</SkyButton>
            )}
            {!isToday && <SkyButton onClick={() => onPick(today)}>Back to today</SkyButton>}
          </div>
        </section>
        <EditPlanGrid actions={menu.actions} className="order-4 mt-7 min-[901px]:hidden!" />
      </div>

      {/* Space for the page to scroll down to the rooftop wall */}
      <div aria-hidden="true" style={{ height: "var(--land)" }} />

      <AllTasksDialog
        open={allTasksOpen}
        onClose={() => setAllTasksOpen(false)}
        date={picked}
        note={day?.note ?? ""}
        tasks={tasks}
        onToggle={(taskId, done) => void tickTask({ taskId, done })}
        onTickAll={(done) => {
          if (day) void tickDay({ dayId: day.id, done });
        }}
      />
      <DayQuestionsDialog open={questionsOpen} onClose={() => setQuestionsOpen(false)} date={picked} today={today} />
      {menu.dialogs}
    </>
  );
}
