"use client";
import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

/** The large calm focus timer display (task, oversized tabular countdown, status note and actions).
 *  Only the look: timer state and controls come in through props. */
export function FocusClock({
  task,
  time,
  note,
  actions,
  className,
}: {
  task: ReactNode;
  time: string;
  note?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("grid justify-items-center px-5 text-center text-ink", className)}>
      <div className="min-h-[1.5em] text-lg font-normal leading-snug text-ink">{txt(task)}</div>
      <time className="font-display text-[clamp(72px,22vw,130px)] leading-none font-medium tabular-nums text-ink min-[901px]:text-[clamp(84px,15vw,190px)]">
        {time}
      </time>
      <div className="min-h-[1.5em] text-lg font-normal leading-snug text-gray">{note ? txt(note) : null}</div>
      {actions && <div className="mt-3.5 flex flex-wrap justify-center gap-3">{actions}</div>}
    </div>
  );
}
