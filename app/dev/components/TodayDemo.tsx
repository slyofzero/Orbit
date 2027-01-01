"use client";
import { useState } from "react";
import { IconList } from "@/components/icons";
import {
  BasketCloud,
  DateLanterns,
  DayClockFace,
  DiyaRow,
  JarCloud,
  MoonCount,
  MoonWeek,
  QuiltPiece,
  Rangoli,
  TaskLamps,
  WeekLamps,
  type DateLanternItem,
  type MoonWeekDay,
  type TaskLampItem,
  type WeekLampItem,
} from "@/components/today";
import { Button, Code, Heading, Text } from "@/components/ui";

const WEEK_DAYS: MoonWeekDay[] = [
  { date: "2026-12-22", weekday: "Monday", day: 22, done: 4, total: 4, state: "past" },
  { date: "2026-12-23", weekday: "Tuesday", day: 23, done: 2, total: 5, state: "past" },
  { date: "2026-12-24", weekday: "Wednesday", day: 24, done: 3, total: 3, state: "past" },
  { date: "2026-12-25", weekday: "Thursday", day: 25, done: 0, total: 0, state: "rest" },
  { date: "2026-12-26", weekday: "Friday", day: 26, done: 3, total: 5, state: "today" },
  { date: "2026-12-27", weekday: "Saturday", day: 27, done: 0, total: 4, state: "future" },
  { date: "2026-12-28", weekday: "Sunday", day: 28, done: 0, total: 3, state: "future" },
];

const THREE_TASKS: TaskLampItem[] = [
  { id: "t1", name: "Watch probability lecture on $P(A \\mid B)$", minutes: 45, done: true },
  { id: "t2", name: "Solve eigenvalue drill problems $\\lambda_i$", minutes: 35, done: false },
  { id: "t3", name: "Update concise summary sheet", minutes: 20, done: false },
];

const LONG_MATH_NAME = "Derive and practise conditional expectation $E[X \\mid Y = y]$ across examples";

const TWENTY_THREE_TASKS: TaskLampItem[] = Array.from({ length: 23 }, (_, index) => ({
  id: `m-${index + 1}`,
  name:
    index === 0
      ? LONG_MATH_NAME
      : index % 4 === 0
        ? `Review theorem ${index + 1} with $\\sum_{k=1}^{n} k$`
        : `Practice task ${index + 1}`,
  minutes: 15 + (index % 5) * 10,
  done: index < 7,
}));

const ONE_WEEK: WeekLampItem[] = [{ week: 1, label: "22 Dec", done: 3, total: 12, late: false }];

const THIRTY_WEEKS: WeekLampItem[] = Array.from({ length: 30 }, (_, index) => {
  const week = index + 1;
  const isPast = week < 8;
  const total = 14;
  const done = isPast ? (week === 4 ? 8 : 14) : week === 8 ? 5 : 0;
  return {
    week,
    label: `W${week}`,
    done,
    total,
    late: isPast && done < total,
  };
});

const SAMPLE_DATES: DateLanternItem[] = [
  { id: "d1", name: "Mock 7", days: 0, label: "26 Dec" },
  { id: "d2", name: "Syllabus finished", days: 14, label: "9 Jan" },
  { id: "d3", name: "Main exam", days: 48, label: "12 Feb" },
  { id: "d4", name: "Extra milestone", days: 62, label: "26 Feb" },
];

const FIFTY_DONE = Array.from({ length: 50 }, (_, index) => index < 32);

const SkyPanel = ({ caption, children }: { caption: string; children: React.ReactNode }) => (
  <div
    className="grid gap-4 overflow-x-clip rounded-lg border border-line p-5 text-on-sky"
    style={{ background: "linear-gradient(180deg, var(--sky-1) 0%, var(--sky-2) 55%, var(--sky-3) 100%)" }}
  >
    <Text variant="caption" as="span" className="text-on-sky-2">
      {caption}
    </Text>
    {children}
  </div>
);

export function TodayDemo() {
  const [selectedDay, setSelectedDay] = useState("2026-12-26");
  const [threeTasks, setThreeTasks] = useState<TaskLampItem[]>(THREE_TASKS);
  const [manyTasks, setManyTasks] = useState<TaskLampItem[]>(TWENTY_THREE_TASKS);
  const [selectedWeekOne, setSelectedWeekOne] = useState(1);
  const [selectedWeekMany, setSelectedWeekMany] = useState(8);
  const [moonLeft, setMoonLeft] = useState(4);
  const [diyaLit, setDiyaLit] = useState(2);
  const [lastLantern, setLastLantern] = useState<string | null>(null);

  const toggleIn = (setter: React.Dispatch<React.SetStateAction<TaskLampItem[]>>, id: string) => {
    setter((items) => items.map((item) => (item.id === id ? { ...item, done: !item.done } : item)));
  };

  const nextThree = threeTasks.find((task) => !task.done)?.id;
  const nextMany = manyTasks.find((task) => !task.done)?.id;

  return (
    <section id="today" className="grid min-w-0 scroll-mt-20 grid-cols-[minmax(0,1fr)] gap-4">
      <header className="grid gap-1 border-b-2 border-ink pb-2">
        <Heading level={2}>Today&apos;s moons &amp; lamps</Heading>
        <Code>components/today/* · lib/todayScene.ts · styles/animations/today.css</Code>
        <Text variant="muted" className="text-sm">
          {"Sky-mounted components for Today: moons, sagging lamp strings, week lamps, lanterns, diyas and clock."}
        </Text>
      </header>

      <SkyPanel caption="MoonWeek: past (done and missed), rest, today and future">
        <MoonWeek
          days={WEEK_DAYS}
          selected={selectedDay}
          onSelect={setSelectedDay}
          onPrevious={() => setSelectedDay(WEEK_DAYS[0].date)}
          onNext={() => setSelectedDay(WEEK_DAYS[WEEK_DAYS.length - 1].date)}
        />
        <Text className="text-sm text-on-sky-2">{`Selected day: ${selectedDay}`}</Text>
      </SkyPanel>

      <SkyPanel caption="Rangoli: one petal per task (3 tasks, live), 50 tasks, and an empty day">
        <div className="flex flex-wrap items-center justify-around gap-6">
          <Rangoli tasks={threeTasks.map((task) => task.done)} answered={2} items={5} className="size-56" />
          <Rangoli tasks={FIFTY_DONE} answered={30} items={45} className="size-56" />
          <Rangoli tasks={[]} answered={0} items={0} className="size-56" />
        </div>
      </SkyPanel>

      <SkyPanel caption="QuiltPiece: press to tick (same 3 tasks as above), and a piece that is a button">
        <div className="grid gap-4 min-[700px]:grid-cols-2">
          {threeTasks.map((task, index) => (
            <QuiltPiece
              key={task.id}
              index={index}
              name={task.name}
              done={task.done}
              hint={task.done ? "Done" : task.id === nextThree ? "Up next" : undefined}
              onPress={() => toggleIn(setThreeTasks, task.id)}
            />
          ))}
          <QuiltPiece
            index={3}
            name="13 more to do"
            hint="See all 20"
            mark={<IconList className="size-4" />}
            onPress={() => {}}
          />
        </div>
      </SkyPanel>

      <SkyPanel caption="BasketCloud and JarCloud: counts, 4 dates (3 shown), and no dates">
        <div className="flex flex-wrap items-end justify-around gap-8">
          <BasketCloud steps={6} pending={9} due={2} onGo={() => {}} />
          <BasketCloud here="mistakes" steps={null} pending={9} due={2} onGo={() => {}} />
          <JarCloud dates={SAMPLE_DATES} onPress={() => {}} />
          <JarCloud dates={[]} onPress={() => {}} />
        </div>
      </SkyPanel>

      <SkyPanel caption="MoonCount (showDisc for demo): orbiting planet at done / total">
        <div className="flex flex-wrap items-center justify-around gap-8">
          <MoonCount left={moonLeft} total={10} caption={moonLeft > 0 ? "items to go" : "answered, all done"} showDisc>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setMoonLeft((current) => (current > 0 ? current - 1 : 10))}
            >
              {moonLeft > 0 ? "Mark one done" : "Reset $10$"}
            </Button>
          </MoonCount>
          <MoonCount left={0} total={0} caption="No items yet" showDisc />
        </div>
      </SkyPanel>

      <SkyPanel caption="TaskLamps: 0 tasks, 3 tasks, and 23 tasks (paged with long maths name)">
        <div className="grid gap-8">
          <div>
            <Text variant="caption" as="span" className="text-on-sky-2">
              {"0 tasks"}
            </Text>
            <TaskLamps tasks={[]} onToggle={() => {}} />
          </div>
          <div>
            <Text variant="caption" as="span" className="text-on-sky-2">
              {"3 tasks (working toggles)"}
            </Text>
            <TaskLamps tasks={threeTasks} onToggle={(id) => toggleIn(setThreeTasks, id)} next={nextThree} />
          </div>
          <div>
            <Text variant="caption" as="span" className="text-on-sky-2">
              {"23 tasks (two strings at a time, arrows, 60+ letter maths name)"}
            </Text>
            <TaskLamps tasks={manyTasks} onToggle={(id) => toggleIn(setManyTasks, id)} next={nextMany} />
          </div>
        </div>
      </SkyPanel>

      <SkyPanel caption="WeekLamps: 1 week and 30 weeks (scrolls sideways inside itself)">
        <div className="grid gap-6">
          <WeekLamps weeks={ONE_WEEK} selected={selectedWeekOne} onSelect={setSelectedWeekOne} />
          <WeekLamps weeks={THIRTY_WEEKS} selected={selectedWeekMany} onSelect={setSelectedWeekMany} />
        </div>
      </SkyPanel>

      <SkyPanel caption="DateLanterns: 3 coming dates (with 1 extra) and empty state">
        <div className="grid gap-6 min-[900px]:grid-cols-2">
          <div>
            <DateLanterns dates={SAMPLE_DATES} onPress={(id) => setLastLantern(id)} />
            {lastLantern && <Text className="mt-2 text-sm text-on-sky-2">{`Pressed lantern: ${lastLantern}`}</Text>}
          </div>
          <DateLanterns dates={[]} />
        </div>
      </SkyPanel>

      <SkyPanel caption="DayClockFace & DiyaRow: normal (goal 4), goal > 6 (single diya), and empty">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <DayClockFace minutesNow={1300} minutesLeft={140} />
          <DiyaRow lit={diyaLit} goal={4} />
          <DiyaRow lit={diyaLit} goal={9} />
          <DiyaRow lit={9} goal={9} />
          <Button variant="secondary" size="sm" onClick={() => setDiyaLit((n) => (n >= 4 ? 0 : n + 1))}>
            {`Light diya (${diyaLit}/4)`}
          </Button>
        </div>
      </SkyPanel>
    </section>
  );
}
