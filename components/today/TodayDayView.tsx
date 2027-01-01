"use client";
// Today's Day view, all of it up in the sky: the date and week between two clouds (Routine, Left over and Mistakes; the
// coming dates), then the moon with the day's rangoli and what is left, and the tasks as pieces of quilt floating beside it.
// The sky holds eight pieces (lib/todayScene.ts); a longer day keeps the rest in the full list.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { KIND_LABEL } from "@/components/dashboard/kit";
import { IconCopy, IconGitHub, IconList, IconPencil, IconPlus } from "@/components/icons";
import { MoonSeat } from "@/components/rooftop";
import { AllTasksDialog } from "@/components/today/AllTasksDialog";
import { DayQuestionsDialog } from "@/components/today/DayQuestionsDialog";
import { EditPlanGrid, EditPlanMenu } from "@/components/today/EditPlanMenu";
import { MoonWeek, moonWeekDays } from "@/components/today/MoonWeek";
import { QuiltPiece } from "@/components/today/QuiltPiece";
import { Rangoli } from "@/components/today/Rangoli";
import { SkyButton } from "@/components/today/SkyButton";
import { BasketCloud, JarCloud } from "@/components/today/SkyClouds";
import { useGoToPlace, useStepsLeft } from "@/components/today/PlaceCloud";
import { Button, Heading, Link, Text, copyText, useToast } from "@/components/ui";
import { PLAN_MENU_SPOT, usePlanMenu } from "@/components/today/usePlanMenu";
import { useSkyPieces } from "@/components/today/useSkyPieces";
import { cx } from "@/components/utils/cx";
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
import { formatMinutesShort, skySides } from "@/lib/todayScene";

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
}) {
  const router = useRouter();
  const go = useGoToPlace(picked, today);
  const steps = useStepsLeft(picked);
  const toast = useToast();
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
  const tasks = useMemo(() => data?.tasks ?? [], [data]);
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
  const tasksOn = useMemo(() => tasks.map((t) => t.done), [tasks]);
  const nextTaskId = isToday ? tasks.find((t) => !t.done)?.id : undefined;
  const { pieces, rest } = useSkyPieces(picked, tasks);

  let moonLeft: number | null = null;
  let moonCaption = "No items yet";
  if (questions.total > 0) {
    moonLeft = questionsLeft;
    moonCaption = questionsLeft === 0 ? "answered, all done" : questionsLeft === 1 ? "item to go" : "items to go";
  } else if (tasks.length > 0) {
    moonLeft = tasksLeft;
    moonCaption = tasksLeft === 0 ? "all done" : tasksLeft === 1 ? "task to go" : "tasks to go";
  } else if (isExam) {
    moonCaption = "Exam day";
  }

  const minutesLeft = Math.max(0, Math.round(leftMs / 60_000));
  const hasWork = tasks.length > 0 || questions.total > 0;
  const kindName = day ? KIND_LABEL[day.kind].charAt(0).toUpperCase() + KIND_LABEL[day.kind].slice(1) : "";
  const title = !data ? "" : !day ? "Nothing planned" : day.title || (isExam ? "Exam day" : kindName);

  // Subtitle wording matching every state
  const subtitle = (() => {
    if (!data) return "";
    if (!day) return emptyDayNote(picked, plan);
    if (isExam) return "Everything has led to this one.";
    const hours = day.hours ? formatMinutesShort(Math.round(day.hours * 60)) : "";
    const kind = title === kindName ? "" : kindName;
    const about = [kind, hours].filter(Boolean).join(", ");
    const named = name ? `, ${name}` : "";
    if (isToday && hasWork && tasksLeft === 0) {
      if (questionsLeft === 0) return `All done${named}. Look up for a bit.`;
      if (tasks.length > 0) return `Every task done${named}. Only the items are left.`;
    }
    const clock = isToday && hasWork ? `${formatMinutesShort(minutesLeft)} left today` : "";
    return [about, clock]
      .filter(Boolean)
      .map((part) => `${part}.`)
      .join(" ");
  })();

  // What keeps the streak today (counts tasks + questions equally, matching lib/runway.ts)
  const streakTotal = tasks.length + questions.total;
  const streakDone = tasksDone + questions.answered;
  const streakGoal = streakTotal > 0 ? Math.ceil(streakTotal * STREAK_PART - 1e-9) : 0;

  const streakShort = Math.max(0, streakGoal - streakDone);
  const progress = [
    ...(tasks.length > 0 ? [`${tasksDone} of ${tasks.length} ${tasks.length === 1 ? "task" : "tasks"} done.`] : []),
    ...(isToday && !isExam && streakTotal > 0
      ? [streakShort > 0 ? `${streakShort} more to keep your streak.` : "Your streak is safe today."]
      : []),
  ].join(" ");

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

  const emptyLine = isExam
    ? "Your exam is the only thing on this day. Good luck!"
    : questions.total > 0
      ? `No tasks on this day, only the items. ${progress}`.trim()
      : "A quiet day is part of the plan too.";

  // The pieces: tasks, then the one that opens the full list. A lone task gets company, so the moon stays in the middle.
  const sky = pieces.map(({ task, index }) => (
    <QuiltPiece
      key={task.id}
      index={index}
      name={task.body}
      done={task.done}
      hint={task.done ? "Done" : task.id === nextTaskId ? "Up next" : undefined}
      onPress={() => void tickTask({ taskId: task.id, done: !task.done })}
    />
  ));
  if (rest) {
    sky.push(
      <QuiltPiece
        key="rest"
        index={tasks.length}
        name={rest}
        hint={`See all ${tasks.length}`}
        mark={<IconList className="size-4" />}
        onPress={() => setAllTasksOpen(true)}
      />,
    );
  } else if (tasks.length === 1) {
    sky.push(
      <QuiltPiece
        key="add"
        index={1}
        name="Room for one more"
        hint="Add a task"
        mark={<IconPlus className="size-4" />}
        onPress={() => router.push(`/plan/list?edit=${picked}`)}
      />,
    );
  }
  const [leftSide, rightSide] = skySides(sky);
  const flock = (side: ReactNode[]) =>
    side.length > 0 && (
      <div
        className={cx(
          "grid gap-3.5 max-[900px]:order-2 max-[900px]:mt-3.5 max-[900px]:grid-cols-2 max-[900px]:[&>:last-child:nth-child(odd)]:col-span-2",
          side.length > 3
            ? "min-[1151px]:grid-cols-2 min-[901px]:max-[1150px]:-mt-8 min-[901px]:max-[1150px]:gap-2.5"
            : "min-[901px]:mx-auto min-[901px]:w-full min-[901px]:max-w-[290px] min-[901px]:gap-2",
        )}
      >
        {side}
      </div>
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

      {/* On a wide screen one window of sky: date row, moon and pieces, buttons. On a phone the rows dissolve and `order`
          puts the moon first, then the tasks, then the clouds. */}
      <div className="mx-auto flex w-full max-w-[1240px] flex-col max-[900px]:pt-[60px] min-[901px]:min-h-[calc(100dvh-124px)]">
        <div className="max-[900px]:contents min-[901px]:grid min-[901px]:grid-cols-[minmax(0,1fr)_minmax(0,580px)_minmax(0,1fr)] min-[901px]:items-end min-[901px]:gap-x-6 min-[901px]:max-[1150px]:grid-cols-[minmax(0,1fr)_minmax(0,380px)_minmax(0,1fr)] min-[901px]:max-[1150px]:gap-x-5">
          <header className="grid justify-items-center text-center min-[901px]:col-start-2 min-[901px]:row-start-1">
            {/* The same space for every title, so the moon never moves: a longer one grows up into the sky on a wide screen. */}
            <div className="flex w-full flex-col items-center justify-end max-[900px]:h-[92px] min-[901px]:h-[62px]">
              <Text className="shrink-0 font-display text-lg! font-medium! leading-tight! text-on-sky!">
                {dayHeadingText(picked, today)}
              </Text>
              <Heading
                level={1}
                className={cx(
                  "line-clamp-2 shrink-0 leading-[1.12]! text-balance text-on-sky! max-[900px]:line-clamp-3",
                  title.length > 52
                    ? "text-[27px]! max-[900px]:text-[20px]!"
                    : title.length > 32
                      ? "text-[27px]! max-[900px]:text-[24px]!"
                      : "text-[34px]! max-[1150px]:text-[27px]! max-[900px]:text-[28px]!",
                )}
              >
                {title}
              </Heading>
            </div>
            <Text className="mt-0.5 min-h-6 text-on-sky-2!">{subtitle}</Text>
            <MoonWeek
              className="mt-1 w-full max-w-[420px]"
              days={weekDays}
              selected={picked}
              onSelect={onPick}
              onPrevious={() => onPick(addDays(picked, -7))}
              onNext={() => onPick(addDays(picked, 7))}
            />
          </header>
          <BasketCloud
            className="max-[900px]:order-3 max-[900px]:mx-auto max-[900px]:mt-9 min-[901px]:col-start-1 min-[901px]:row-start-1 min-[901px]:mb-6 min-[901px]:justify-self-center"
            steps={steps}
            pending={pending}
            due={due}
            onGo={go}
          />
          <JarCloud
            className="max-[900px]:order-3 max-[900px]:mx-auto max-[900px]:mt-12 min-[901px]:col-start-3 min-[901px]:row-start-1 min-[901px]:mb-6 min-[901px]:justify-self-center"
            dates={upcomingLanterns}
            onPress={() => router.push("/plan/list?open=dates")}
          />
        </div>

        <section
          aria-label="Tasks"
          className="mt-3 flex-1 max-[900px]:contents min-[901px]:grid min-[901px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] min-[901px]:min-h-[312px] min-[901px]:items-center min-[901px]:gap-x-9 min-[901px]:max-[1150px]:min-h-[392px] min-[901px]:max-[1150px]:gap-x-6"
        >
          {flock(leftSide)}
          <div className="grid justify-items-center gap-3.5 max-[900px]:order-1 max-[900px]:mt-7 min-[901px]:col-start-2">
            <div className="relative aspect-square w-[clamp(220px,100dvh-464px,420px)] max-[900px]:w-[250px]">
              <MoonSeat aria-hidden="true" className="pointer-events-none absolute inset-0" />
              <Rangoli
                tasks={tasksOn}
                answered={questions.answered}
                items={questions.total}
                className="absolute inset-[4%] size-[92%]"
              />
            </div>
            <div className="grid justify-items-center gap-1.5 text-center text-on-sky">
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
                <Text className="flex items-center gap-2 leading-tight! font-semibold! text-on-sky!">
                  {moonLeft !== null && moonLeft > 0 && (
                    <span className="font-display text-[38px] leading-none font-semibold tabular-nums">{moonLeft}</span>
                  )}
                  {moonLeft === 0 ? moonCaption.charAt(0).toUpperCase() + moonCaption.slice(1) : moonCaption}
                </Text>
                {start}
              </div>
              <Text className="text-sm! leading-snug! text-on-sky!">
                {data && tasks.length === 0 ? emptyLine : progress}
              </Text>
            </div>
          </div>
          {flock(rightSide)}
        </section>

        <div className="mt-2 flex flex-wrap justify-center gap-2 max-[900px]:order-4 max-[900px]:mt-12 min-[901px]:relative min-[901px]:self-center">
          {tasks.length > 0 ? (
            <>
              <SkyButton icon={<IconPencil className="size-4" />} href={`/plan/list?edit=${picked}`}>
                Edit this day
              </SkyButton>
              <SkyButton icon={<IconList className="size-4" />} onClick={() => setAllTasksOpen(true)}>
                Full list
              </SkyButton>
              <SkyButton icon={<IconCopy className="size-4" />} onClick={() => void handleCopyDay()}>
                Copy this day
              </SkyButton>
            </>
          ) : (
            data && !isExam && <SkyButton href={`/plan/list?edit=${picked}`}>Plan something</SkyButton>
          )}
          {!isToday && (
            <div className="min-[901px]:absolute min-[901px]:left-full min-[901px]:ml-2">
              <SkyButton onClick={() => onPick(today)}>Back to today</SkyButton>
            </div>
          )}
        </div>
        <EditPlanGrid actions={menu.actions} className="order-5 mt-7 min-[901px]:hidden!" />
      </div>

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
