"use client";
// The open routine step, written on the ground under the hills: when it is, its name and how to do it, then each of
// its parts on a hill of its own, and the lamp to light at the end.

import { useState } from "react";
import { IconChevronRight, IconHelp, IconListNumbered, IconPencil, IconWatch, IconSparkle } from "@/components/icons";
import { ROUTINE_COLUMN } from "@/components/routine/RoutineGround";
import { FlipCard, StepSection } from "@/components/routine/RoutineParts";
import { RoutineQuestions } from "@/components/routine/RoutineQuestions";
import { RoutineWatch } from "@/components/routine/RoutineWatch";
import { SkyButton } from "@/components/today/SkyButton";
import { Button, CopyButton, Heading, Rich, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import type { IsoDate } from "@/lib/dates";
import type { RoutineQuestionInfo } from "@/lib/db/queries/routine";
import type { FlatRoutineStep } from "@/lib/routineView";
import { clockTime, slotsOf, stepKey, type Routine, type RoutineQuest, type RoutineSlot } from "@/lib/routineFile";

export function RoutineStep({
  date,
  routine,
  quest,
  stepIndex,
  done,
  questions,
  next,
  nowSlot,
  onOpen,
  onToggle,
  onEdit,
}: {
  date: IsoDate;
  routine: Routine;
  quest: RoutineQuest;
  stepIndex: number;
  done: ReadonlySet<string>;
  questions: Record<string, RoutineQuestionInfo>;
  next: FlatRoutineStep | null;
  nowSlot: RoutineSlot | null;
  onOpen: (questId: string, stepIndex: number) => void;
  onToggle: () => void;
  onEdit: () => void;
}) {
  const [playing, setPlaying] = useState<number | null>(null);
  const step = quest.steps[stepIndex];
  const isDone = done.has(stepKey(quest.id, stepIndex));
  const isNow = nowSlot?.quest === quest.id && nowSlot.step === stepIndex;
  const times = slotsOf(routine, quest.id, stepIndex)
    .map((slot) => `${clockTime(slot.start)} to ${clockTime(slot.end)}`)
    .join(", ");
  const whenParts = [step.minutes !== null ? `${step.minutes} min` : "", times].filter(Boolean).join(", ");

  return (
    <article data-land-column className={cx(ROUTINE_COLUMN, "relative z-[1] flex-[1_0_auto] pt-[22px]")}>
      <header>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-(--today-glass) tabular-nums">
          {txt(whenParts)}
          {(isDone || isNow) && (
            <span className="rounded-[10px] bg-accent/18 px-2.5 py-[5px] text-sm leading-none font-semibold text-accent">
              {isDone ? "Done" : "Now"}
            </span>
          )}
        </div>
        <Heading level={2} className="mt-1 text-[40px]! leading-[1.18]! text-on-sky! max-[899px]:text-[28px]!">
          {step.title}
        </Heading>
        {step.how && (
          <div className="mt-2 max-w-[58ch] text-[20px] leading-[1.5] text-on-sky max-[899px]:text-base">
            <Rich block text={step.how} />
          </div>
        )}
      </header>

      {/* Step sections in order */}
      {step.links.length > 0 && (
        <StepSection icon={<IconWatch />} title="Watch">
          <div className="grid gap-6">
            {step.links.map((link, index) => (
              <RoutineWatch
                key={`${index}-${link.url}`}
                link={link}
                open={playing === index}
                onOpen={(show) => setPlaying(show ? index : null)}
              />
            ))}
          </div>
        </StepSection>
      )}

      {step.points.length > 0 && (
        <StepSection icon={<IconListNumbered />} title={step.prompt ? "Talking points" : "Key ideas"}>
          <ol className="m-0 grid list-none gap-0 p-0 [&>li]:py-[5px]">
            {step.points.map((point, index) => (
              <li key={index} className="grid grid-cols-[28px_minmax(0,1fr)] gap-3 text-base leading-[1.5] text-on-sky">
                <span className="grid size-[27px] place-items-center rounded-full bg-[#ffc95e] font-body text-sm font-semibold text-[#3a1f16]">
                  {index + 1}
                </span>
                <span className="min-w-0 pt-0.5">
                  <Rich text={point} />
                </span>
              </li>
            ))}
          </ol>
        </StepSection>
      )}

      {step.checks.length > 0 && (
        <StepSection icon={<IconHelp />} title="Check yourself">
          <Text className="mb-3 text-base text-(--today-glass)! ">Think of the answer, then turn the card over.</Text>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,230px),1fr))] gap-3">
            {step.checks.map((check, index) => (
              <FlipCard key={index} q={check.q} a={check.a} />
            ))}
          </div>
        </StepSection>
      )}

      {step.questions.length > 0 && (
        <RoutineQuestions ids={step.questions} questions={questions} date={date} quest={quest.id} step={stepIndex} />
      )}

      {step.prompt && (
        <StepSection icon={<IconSparkle />} title="Ask an AI chat">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Text className="max-w-[50ch] text-base text-on-sky! ">
              A ready prompt about this step. Paste it into any AI chat.
            </Text>
            <CopyButton text={step.prompt} label="Copy the prompt" variant="primary" size="sm" />
          </div>
        </StepSection>
      )}

      <footer data-land="0" className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-2.5 pt-[34px]">
        <Button
          variant={isDone ? "soft" : "primary"}
          onClick={onToggle}
          className="max-[899px]:flex-[1_1_100%] max-[899px]:justify-center"
        >
          {isDone ? "Put this lamp out" : "Done, light the lamp"}
        </Button>
        {next && (
          <Button
            variant="ghost"
            iconAfter={<IconChevronRight className="size-[18px]" />}
            onClick={() => onOpen(next.questId, next.stepIndex)}
            className="min-h-11! rounded-[9px]! px-2.5! font-medium! text-on-sky! hover:bg-on-sky/12! max-[899px]:h-auto! max-[899px]:flex-auto max-[899px]:justify-start! max-[899px]:text-left! max-[899px]:whitespace-normal!"
          >
            {`Next: ${next.title}`}
          </Button>
        )}
        <SkyButton icon={<IconPencil />} onClick={onEdit} className="ml-auto">
          Edit this step
        </SkyButton>
      </footer>
    </article>
  );
}
