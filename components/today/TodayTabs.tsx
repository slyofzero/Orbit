"use client";
// The sky tabs row shared across Today's Day, Left over and Mistakes views.
// Picking "Routine" navigates to /routine while preserving ?day= when viewing another day.

import { useRouter } from "next/navigation";
import { Tabs } from "@/components/ui";
import type { IsoDate } from "@/lib/dates";

export type TodayView = "day" | "left-over" | "mistakes";
type TabValue = TodayView | "routine";

export function TodayTabs({
  view,
  onChange,
  pending,
  due,
  picked,
  today,
}: {
  view: TodayView;
  onChange: (next: TodayView) => void;
  pending: number;
  due: number;
  picked: IsoDate;
  today: IsoDate;
}) {
  const router = useRouter();

  const handleChange = (next: TabValue) => {
    if (next === "routine") {
      router.push(picked !== today ? `/routine?day=${picked}` : "/routine");
      return;
    }
    onChange(next);
  };

  return (
    <Tabs<TabValue>
      shape="sky"
      label="Today"
      value={view}
      onChange={handleChange}
      tabs={[
        { value: "day", label: "Day" },
        { value: "routine", label: "Routine" },
        { value: "left-over", label: "Left over", ...(pending > 0 ? { count: pending, waiting: true } : {}) },
        { value: "mistakes", label: "Mistakes", ...(due > 0 ? { count: due, waiting: true } : {}) },
      ]}
    />
  );
}
