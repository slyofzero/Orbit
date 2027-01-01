"use client";
// The "Edit plan" menu of Today: its actions for the picked day and the pop-ups they open.
// Every tab of the page shows the same menu, so both live here.

import { useMemo, useState, type ReactNode } from "react";
import { useUnlinkDay } from "@/components/planner/useUnlinkDay";
import { AddQuestions, LinkQuestions, UploadPlan } from "@/components/planner/PlanActions";
import { buildPlanActions } from "@/components/today/EditPlanMenu";
import { dayLock } from "@/lib/dashboard";
import type { IsoDate } from "@/lib/dates";

export function usePlanMenu({
  date,
  dayId,
  hasItems,
  today,
  hour,
  planName,
  onSeeTasks,
  onSeeItems,
}: {
  date: IsoDate;
  dayId?: string;
  hasItems: boolean;
  today: IsoDate;
  hour: number;
  planName: string;
  onSeeTasks?: () => void;
  onSeeItems?: () => void;
}): { actions: ReturnType<typeof buildPlanActions>; openLink: () => void; dialogs: ReactNode } {
  const [open, setOpen] = useState<"link" | "upload" | "add" | null>(null);
  const unlinkDay = useUnlinkDay(today, hour);
  const clock = useMemo(() => ({ today, hour }), [today, hour]);
  const isLocked = dayLock(date, today, hour) === "locked";
  const close = () => setOpen(null);

  const actions = buildPlanActions({
    hasQuestions: hasItems,
    isLocked,
    onLinkQuestions: () => setOpen("link"),
    onUploadPlan: () => setOpen("upload"),
    onAddMore: () => setOpen("add"),
    onUnlinkDay: dayId ? () => void unlinkDay(dayId) : undefined,
    onSeeTasks,
    onSeeItems,
  });

  return {
    actions,
    openLink: () => setOpen("link"),
    dialogs: (
      <>
        <LinkQuestions open={open === "link"} onClose={close} clock={clock} />
        <UploadPlan open={open === "upload"} onClose={close} clock={clock} current={planName} />
        {isLocked && <AddQuestions open={open === "add"} onClose={close} clock={clock} date={date} />}
      </>
    ),
  };
}

/** The menu's corner of the page: level with the logo, at the right edge. */
export const PLAN_MENU_SPOT =
  "relative top-[-18px] left-[calc(clamp(16px,3.5vw,100px)-clamp(14px,1.6vw,24px))] z-20 flex h-0 items-start justify-end gap-2 max-[900px]:hidden";
