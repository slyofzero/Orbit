"use client";
// One line for a date's mistakes, under its "Practise these questions" (dashboard agenda and planner): how many of the
// day's questions are still wrong and how many come back on it. It opens the Planner's Mistake log tab, where they are
// listed, rescheduled and practised. Shows nothing when there are none. Rules: docs/PLANS.md §2b.

import { Link } from "@/components/ui";
import { useQuery } from "@/lib/db/client";
import type { IsoDate } from "@/lib/dates";
import { mistakeLine } from "@/lib/mistakes";

export function MistakeLine({ date }: { date: IsoDate }) {
  const { data } = useQuery("mistakes.day", { date });
  const line = data && mistakeLine(data, date);
  if (!line) return null;
  return (
    <div className="mt-3 text-[0.92rem]">
      <Link href="/planner?tab=mistakes">{line}</Link>
    </div>
  );
}
