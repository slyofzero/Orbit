"use client";
// What Today, Routine and Plan share: the loaded plan and the plan's clock. Without a plan it shows how to load one.
// It moves the page on when the plan's day ends (docs/PLANS.md §3b), also where no day clock is on the page.

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Page } from "@/components/app/Page";
import { Button, EmptyState, Loading } from "@/components/ui";
import { isIsoDate, planClock, type IsoDate } from "@/lib/dates";
import { useQuery } from "@/lib/db/client";
import type { PlannerDay } from "@/lib/planner";

export type PlanView = {
  plan: { name: string; starts_on: IsoDate; ends_on: IsoDate };
  days: PlannerDay[];
  today: IsoDate;
  hour: number;
  onDayOver: () => void; // the plan's day ended: read the clock again
};

/** `empty` replaces the "No plan yet" note. The page brings its own frame (margins). */
export function PlanGate({ children, empty }: { children: (view: PlanView) => ReactNode; empty?: ReactNode }) {
  // the clock is read only in the browser, so the server and the first render agree
  const [now, setNow] = useState<{ today: IsoDate; hour: number } | null>(null);
  useEffect(() => {
    const read = () => setNow((was) => (was?.today === planClock().today ? was : planClock()));
    read();
    const timer = setInterval(read, 30_000);
    return () => clearInterval(timer);
  }, []);
  const { data } = useQuery("planner.days");
  if (data === undefined || !now) return <Loading label="Loading your plan…" />;
  if (data) return children({ ...data, ...now, onDayOver: () => setNow(planClock()) });
  return (
    <Page>
      {empty ?? (
        <EmptyState
          title="No plan yet"
          action={
            <Button variant="primary" href="/?start=plan">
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

/** The open day, kept in the address (?day=2026-12-28; none = today). app/(app)/template.tsx leaves `day` out of its
 *  key, so moving to another day doesn't start the page again. */
export function useOpenDay(today: IsoDate): [IsoDate, (d: IsoDate) => void] {
  const raw = useSearchParams().get("day");
  const pathname = usePathname();
  const pick = (d: IsoDate) => window.history.replaceState(null, "", d === today ? pathname : `${pathname}?day=${d}`);
  return [raw && isIsoDate(raw) ? raw : today, pick];
}
