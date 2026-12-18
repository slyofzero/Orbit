"use client";
// A date's catch-up work, under its "main event" (dashboard agenda and planner): one small card with two separate rows,
// so it fits the planner's narrow side column and still stands out. Same warm gradient frame as the main event above
// it; the mistakes row takes the gradient's red end, the pending row its orange-amber end.
//   * Mistakes (warm red): questions got wrong before, so the user knows them: the ones that come back on the date and the
//     day's own still wrong (docs/PLANS.md §2b). "Redo" opens only those that come back on it (&mistakes=back: what
//     Edit plan put on the day), or the day's own (&mistakes=1) when none do.
//   * Pending (warm amber): questions left undone on earlier days and put on this date (docs/PLANS.md §2c), maybe not studied
//     yet; a bar of how many are done. "Start" opens them (&pending=1); each counts on its own day.
// Questions only: the Mistake log and Pending tabs are on the "Catch up today" card. &from= sends the sitting's Back to
// this page. Both lists are set per day in Edit plan → Change days with JSON ("mistakes", "pending"). Shows nothing
// when both are empty; a row fades once it is done.

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Button, ProgressBar, Text } from "@/components/ui";
import { IconBook, IconRepeat } from "@/components/icons";
import { cx } from "@/components/utils/cx";
import { useQuery } from "@/lib/db/client";
import type { IsoDate } from "@/lib/dates";
import { mistakeCounts } from "@/lib/mistakes";

/** One row: a coloured icon, the count and what it is, a one-line hint, and its button on the right. */
function Row({
  tone,
  icon,
  count,
  label,
  hint,
  done = false,
  children,
  action,
}: {
  tone: "red" | "amber";
  icon: ReactNode;
  count: number;
  label: string;
  hint: string;
  done?: boolean;
  children?: ReactNode;
  action: ReactNode;
}) {
  return (
    <div
      className={cx(
        "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[12px] border-l-[3px] py-2 pr-2 pl-2.5 transition-[opacity,filter] duration-300",
        tone === "red"
          ? "warm-red border-warm-a bg-[color-mix(in_srgb,var(--warm-a)_10%,transparent)]"
          : "warm-amber border-warm-d bg-[color-mix(in_srgb,var(--warm-d)_10%,transparent)]",
        done && "opacity-50 saturate-[0.35] hover:opacity-85",
      )}
    >
      <span className="special-fill grid size-8 shrink-0 place-items-center rounded-full [&_svg]:size-4">{icon}</span>
      <div className="grid min-w-0 flex-1 gap-1">
        <div className="flex items-baseline gap-1.5">
          <span className="special-text font-display text-[1.35rem] leading-none font-bold tabular-nums">{count}</span>
          <Text as="span" className="font-bold">
            {label}
          </Text>
        </div>
        <Text variant="small" className="leading-snug">
          {hint}
        </Text>
        {children}
      </div>
      <div className="flex shrink-0 flex-wrap gap-1.5">{action}</div>
    </div>
  );
}

export function DayCatchUp({ date }: { date: IsoDate }) {
  const from = usePathname().startsWith("/dashboard") ? "dashboard" : "planner";
  const { data: groups } = useQuery("mistakes.day", { date });
  const { data: pending } = useQuery("catchUp.day", { date });
  const m = groups ? mistakeCounts(groups, date) : { own: 0, back: 0 };
  const p = pending ?? { left: 0, done: 0 };
  const mistakes = m.own + m.back;
  const total = p.left + p.done;
  if (!mistakes && !total) return null;
  const href = (rest: string) => `/practice/day?date=${date}&${rest}&from=${from}`;
  return (
    <div className="warm special-border mt-3.5 grid gap-2 rounded-[16px] border-2 p-2.5 shadow-[0_12px_28px_-18px_var(--warm-b)] [--sp-inner:color-mix(in_srgb,var(--warm-c)_6%,var(--sheet))]">
      <Text as="div" variant="small" className="special-text px-1 font-bold tracking-wide uppercase">
        Catch up on this day
      </Text>
      {mistakes > 0 && (
        <Row
          tone="red"
          icon={<IconRepeat />}
          count={mistakes}
          label={mistakes === 1 ? "mistake" : "mistakes"}
          hint={
            m.back && m.own
              ? `Got wrong before: ${m.back} back today, ${m.own} from this day`
              : "Got wrong before: you've seen these, fix them"
          }
          action={
            <>
              <Button variant="special" size="sm" href={href(m.back ? "mistakes=back" : "mistakes=1")}>
                Redo
              </Button>
              {m.back > 0 && m.own > 0 && (
                <Button variant="ghost" size="sm" href={href("mistakes=1")}>
                  This day's
                </Button>
              )}
            </>
          }
        />
      )}
      {total > 0 && (
        <Row
          tone="amber"
          icon={<IconBook />}
          count={p.left}
          label="pending"
          hint={p.left ? "Left undone on earlier days: may be new to you" : "All caught up"}
          done={!p.left}
          action={
            <Button variant={p.left ? "special" : "soft"} size="sm" href={href("pending=1")}>
              {p.left ? "Start" : "Look again"}
            </Button>
          }
        >
          <ProgressBar
            label={`${p.done} of ${total} done`}
            showLabel={false}
            segments={[{ value: p.done, max: total, tone: "warm" }]}
          />
        </Row>
      )}
    </div>
  );
}
