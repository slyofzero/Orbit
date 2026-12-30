"use client";
// Questions linked to a routine step: right / wrong / skipped / to go counts since the day began,
// plus buttons to practise the day's own questions or redo mistakes due.

import { StepSection } from "@/components/routine/RoutineParts";
import { Button, Text } from "@/components/ui";
import { IconArrowRight, IconPencil } from "@/components/icons";
import { cx } from "@/components/utils/cx";
import type { IsoDate } from "@/lib/dates";
import type { RoutineQuestionInfo } from "@/lib/db/queries/routine";
import { stepKey } from "@/lib/routineFile";

/** The day's practice page, opened on a step's group of questions. */
export const routineGroupHref = (date: IsoDate, quest: string, step: number) =>
  `/practice/day?date=${date}&group=${encodeURIComponent(stepKey(quest, step))}`;

/** The day's practice page, opened on the exact questions listed by a routine step (or only its non-linked ones). */
export const routineStepHref = (date: IsoDate, quest: string, step: number, only?: "other") =>
  `/practice/day?date=${date}&routine=${encodeURIComponent(stepKey(quest, step))}${only ? `&only=${only}` : ""}`;

function CountItem({ value, label, tone }: { value: number; label: string; tone: string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span
        className={cx(
          "font-display text-[28px] leading-none font-semibold tabular-nums",
          value === 0 ? "text-(--today-glass)" : tone,
        )}
      >
        {value}
      </span>
      <Text as="span" className="text-base text-(--today-glass)">
        {label}
      </Text>
    </span>
  );
}

export function RoutineQuestions({
  ids,
  questions,
  date,
  quest,
  step,
}: {
  ids: string[];
  questions: Record<string, RoutineQuestionInfo>;
  date: IsoDate;
  quest: string;
  step: number;
}) {
  const list = ids.map((id) => questions[id]).filter((item): item is RoutineQuestionInfo => Boolean(item));
  if (!list.length) return null;

  const count = (result: string) => list.filter((item) => !item.suspended && item.result === result).length;
  const left = list.filter((item) => !item.suspended && !item.result).length;
  const own = list.filter((item) => item.linked).length;
  const other = list.length - own;

  return (
    <StepSection icon={<IconPencil />} title={`${list.length} item${list.length === 1 ? "" : "s"}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-7 gap-y-3">
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <CountItem value={count("correct")} label="right" tone="text-green" />
          <CountItem value={count("incorrect")} label="wrong" tone="text-red" />
          {count("skipped") > 0 && <CountItem value={count("skipped")} label="skipped" tone="text-amber" />}
          <CountItem value={left} label="to go" tone="text-on-sky" />
        </div>
        <div className="flex flex-wrap gap-2">
          {other > 0 && (
            <Button
              variant={own ? "soft" : "primary"}
              size="sm"
              iconAfter={<IconArrowRight />}
              href={routineStepHref(date, quest, step, own ? "other" : undefined)}
            >
              Redo mistakes
            </Button>
          )}
          {own > 0 && (
            <Button
              variant="primary"
              size="sm"
              iconAfter={<IconArrowRight />}
              href={routineGroupHref(date, quest, step)}
            >
              Practise these
            </Button>
          )}
        </div>
      </div>
      <Text className="mt-2.5 text-sm text-(--today-glass)!">
        {other > 0
          ? `${other === list.length ? "These are" : `${other} of these are`} mistakes due: practise ${other === 1 ? "it" : "them"} from **Redo mistakes**. Counts are your answers since the day began.`
          : "Counts are your answers since the day began."}
      </Text>
    </StepSection>
  );
}
