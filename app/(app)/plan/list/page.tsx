"use client";
// /plan/list: the plan as a list — ToolShelf beside the title, WeekLamps to pick a week,
// that week's days hanging as sheets on the cord, and "Find in the plan" below.
// Handles ?open=dates|link|upload|days|name and ?edit=<date>.

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { SkyPage } from "@/components/app/SkyPage";
import { IconChevronLeft, IconChevronRight } from "@/components/icons";
import { ChangeDaysDialog } from "@/components/plan/ChangeDaysDialog";
import { DatesDialog } from "@/components/plan/DatesDialog";
import { EditDayDialog } from "@/components/plan/EditDayDialog";
import { FindInPlan } from "@/components/plan/FindInPlan";
import { PlanNameDialog } from "@/components/plan/PlanNameDialog";
import { ToolShelf, type PlanToolId } from "@/components/plan/ToolShelf";
import { WeekSheets, type WeekSheetDay } from "@/components/plan/WeekSheets";
import { LinkQuestions, UnlinkQuestions, UploadPlan } from "@/components/planner/PlanActions";
import { PlanGate, type PlanView } from "@/components/planner/PlanGate";
import { WeekLamps, type WeekLampItem } from "@/components/today/WeekLamps";
import { Button, Heading, Text } from "@/components/ui";
import {
  MONTHS,
  WEEKDAYS_SHORT,
  addDays,
  daysBetween,
  formatShort,
  isIsoDate,
  parseIso,
  weekday,
  type IsoDate,
} from "@/lib/dates";
import { useQuery } from "@/lib/db/client";
import type { PlannerDay } from "@/lib/planner";

type OpenTool = "dates" | "link" | "upload" | "days" | "name" | "unlink" | null;

const dayMonth = (d: IsoDate) => {
  const { m, d: day } = parseIso(d);
  return `${day} ${MONTHS[m - 1]}`;
};
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function weekTitleOf(days: WeekSheetDay[]): string {
  const counts = new Map<string, number>();
  for (const d of days) {
    if (d.title && d.kind !== "mock" && d.kind !== "exam") {
      counts.set(d.title, (counts.get(d.title) ?? 0) + 1);
    }
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  return sorted[0]?.[0] ?? "Free week";
}

export default function PlanListPage() {
  return (
    <Suspense fallback={null}>
      <PlanGate>{(view) => <PlanListScreen {...view} />}</PlanGate>
    </Suspense>
  );
}

function PlanListScreen({ plan, days, today, hour }: PlanView) {
  const params = useSearchParams();
  const { data: milestonesData } = useQuery("dashboard.milestones");
  const { data: editDaysData } = useQuery("plan.editDays");
  const { data: taskCountsData } = useQuery("planner.tasks", {
    search: "",
    when: "all",
    kind: null,
    today,
    page: 0,
    days: 1,
  });

  const milestones = milestonesData ?? [];
  const planDescription = editDaysData?.plan.description ?? null;
  const hasLinked = taskCountsData?.linked ?? true;

  // Build 7-day weeks covering plan.starts_on .. plan.ends_on
  const totalSpan = Math.max(1, daysBetween(plan.starts_on, plan.ends_on) + 1);
  const weekCount = Math.ceil(totalSpan / 7);
  const todayWeek = Math.max(
    1,
    Math.min(weekCount, Math.floor(Math.max(0, daysBetween(plan.starts_on, today)) / 7) + 1),
  );

  const [week, setWeek] = useState<number>(todayWeek);
  const [openTool, setOpenTool] = useState<OpenTool>(null);
  const [editDate, setEditDate] = useState<IsoDate | null>(null);

  // Sync URL ?open= and ?edit=
  useEffect(() => {
    const openParam = params.get("open");
    if (
      openParam === "dates" ||
      openParam === "link" ||
      openParam === "upload" ||
      openParam === "days" ||
      openParam === "name"
    ) {
      setOpenTool(openParam);
    }
    const editParam = params.get("edit");
    if (editParam && isIsoDate(editParam)) {
      setEditDate(editParam);
    }
  }, [params]);

  const byDate = useMemo(() => {
    const map = new Map<IsoDate, PlannerDay>();
    for (const d of days) map.set(d.on_date, d);
    return map;
  }, [days]);

  const weekLamps = useMemo<WeekLampItem[]>(() => {
    return Array.from({ length: weekCount }, (_, idx) => {
      const start = addDays(plan.starts_on, idx * 7);
      const end = addDays(start, 6);
      let done = 0;
      let total = 0;
      for (let i = 0; i < 7; i += 1) {
        const d = byDate.get(addDays(start, i));
        if (d) {
          done += d.tasks_done;
          total += d.tasks_total;
        }
      }
      return {
        week: idx + 1,
        label: formatShort(start),
        done,
        total,
        late: end < today && done < total,
      };
    });
  }, [weekCount, plan.starts_on, byDate, today]);

  const weekStartDate = addDays(plan.starts_on, (week - 1) * 7);
  const weekEndDate = addDays(weekStartDate, 6);
  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStartDate, i)).filter((d) => d <= plan.ends_on),
    [weekStartDate, plan.ends_on],
  );

  // Query tasks for the selected week using planner.tasks with a date range
  const { data: weekTasksData } = useQuery("planner.tasks", {
    search: "",
    when: "all",
    kind: null,
    range: { from: weekStartDate, to: weekEndDate },
    today,
    page: 0,
    days: 7,
  });

  const weekSheetDays = useMemo<WeekSheetDay[]>(() => {
    const tasksByDate = new Map<IsoDate, { id: string; body: string; done: boolean }[]>();
    for (const r of weekTasksData?.rows ?? []) {
      const list = tasksByDate.get(r.on_date) ?? [];
      list.push({ id: r.id, body: r.body, done: r.done });
      tasksByDate.set(r.on_date, list);
    }
    return weekDates.map((date) => {
      const meta = byDate.get(date);
      return {
        id: null,
        on_date: date,
        title: meta?.title ?? null,
        kind: meta?.kind ?? "buffer",
        tasks: tasksByDate.get(date) ?? [],
        questions_total: meta?.questions_total ?? 0,
      };
    });
  }, [weekDates, weekTasksData, byDate]);

  const currentWeekTitle = weekTitleOf(weekSheetDays);

  // Title: "14 weeks to <last milestone>" or plan name
  const lastMs = [...milestones].sort((a, b) => a.on_date.localeCompare(b.on_date)).at(-1);
  const pageTitle = lastMs
    ? `${plural(weekCount, "week")} to ${byDate.get(lastMs.on_date)?.kind === "exam" || /\bexam\b/i.test(lastMs.name) ? "the exam" : lastMs.name}`
    : plan.name;
  const totalTasks = taskCountsData?.counts.all ?? days.reduce((s, d) => s + d.tasks_total, 0);
  const doneTasks = taskCountsData?.counts.done ?? days.reduce((s, d) => s + d.tasks_done, 0);
  const subText = `${WEEKDAYS_SHORT[weekday(plan.starts_on)]} ${formatShort(plan.starts_on)} to ${WEEKDAYS_SHORT[weekday(plan.ends_on)]} ${formatShort(plan.ends_on)}. ${doneTasks} of ${totalTasks} tasks done.`;

  const handleToolPick = (tool: PlanToolId) => {
    setOpenTool(tool);
  };

  return (
    <SkyPage
      section="plan"
      title={pageTitle}
      sub={subText}
      wideActions
      actions={<ToolShelf onPick={handleToolPick} hasLinked={hasLinked} />}
    >
      <div className="grid grid-cols-[minmax(0,1fr)]">
        <WeekLamps wide weeks={weekLamps} selected={week} onSelect={setWeek} />

        {/* Week heading and arrows */}
        <div className="mt-5 mb-3.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 max-[899px]:mt-4 max-[899px]:mb-2.5 max-[899px]:grid max-[899px]:grid-cols-[44px_1fr_44px] max-[899px]:text-center">
          <button
            type="button"
            aria-label="Week before"
            disabled={week <= 1}
            onClick={() => setWeek((w) => Math.max(1, w - 1))}
            className="grid size-11 cursor-pointer place-items-center rounded-[12px] bg-wood-dark text-cream shadow-[0_3px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)] transition-colors hover:bg-wood focus-visible:bg-wood focus-visible:outline-none disabled:cursor-default disabled:opacity-35 [&_svg]:size-5"
          >
            <IconChevronLeft />
          </button>
          <div aria-live="polite" className="min-w-0">
            <Heading
              level={2}
              className="line-clamp-1 text-[28px]! leading-[1.2]! text-on-sky! max-[899px]:line-clamp-2 max-[899px]:text-xl!"
            >
              {`Week ${week}: ${currentWeekTitle}`}
            </Heading>
            <Text variant="muted" className="text-on-sky-2!">
              {`${dayMonth(weekStartDate)} to ${dayMonth(weekEndDate > plan.ends_on ? plan.ends_on : weekEndDate)}`}
            </Text>
          </div>
          <button
            type="button"
            aria-label="Week after"
            disabled={week >= weekCount}
            onClick={() => setWeek((w) => Math.min(weekCount, w + 1))}
            className="grid size-11 cursor-pointer place-items-center rounded-[12px] bg-wood-dark text-cream shadow-[0_3px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)] transition-colors hover:bg-wood focus-visible:bg-wood focus-visible:outline-none disabled:cursor-default disabled:opacity-35 [&_svg]:size-5"
          >
            <IconChevronRight />
          </button>
          {week !== todayWeek && (
            <Button
              size="sm"
              variant="soft"
              onClick={() => setWeek(todayWeek)}
              className="ml-auto max-[899px]:col-span-3 max-[899px]:mx-auto"
            >
              Back to this week
            </Button>
          )}
        </div>

        <WeekSheets
          days={weekSheetDays}
          weekTitle={currentWeekTitle}
          milestones={milestones}
          today={today}
          hour={hour}
          onEdit={(date) => setEditDate(date)}
        />

        <FindInPlan today={today} plan={plan} onEditDay={(date) => setEditDate(date)} />
      </div>

      {/* Dialogs */}
      <EditDayDialog
        open={editDate !== null}
        onClose={() => setEditDate(null)}
        date={editDate}
        clock={{ today, hour }}
      />
      <DatesDialog open={openTool === "dates"} onClose={() => setOpenTool(null)} />
      <LinkQuestions open={openTool === "link"} onClose={() => setOpenTool(null)} clock={{ today, hour }} />
      <UploadPlan
        open={openTool === "upload"}
        onClose={() => setOpenTool(null)}
        clock={{ today, hour }}
        current={plan.name}
      />
      <ChangeDaysDialog open={openTool === "days"} onClose={() => setOpenTool(null)} clock={{ today, hour }} />
      <PlanNameDialog
        open={openTool === "name"}
        onClose={() => setOpenTool(null)}
        name={plan.name}
        description={planDescription}
      />
      <UnlinkQuestions open={openTool === "unlink"} onClose={() => setOpenTool(null)} clock={{ today, hour }} />
    </SkyPage>
  );
}
