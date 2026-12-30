"use client";
// Right-hand navigation panel on the running question screen (above the card on phones, folded by default):
// `< 13 of 60 / 13 answered in all >` stepper with wooden 44px buttons and the painted QuestionHouse of numbered windows.

import { useState } from "react";
import { QuestionHouse } from "@/components/question/QuestionHouse";
import { Button, IconButton } from "@/components/ui";
import { IconChevronLeft, IconChevronRight } from "@/components/icons";
import { txt } from "@/components/utils/txt";
import type { HouseGroup, HouseQuestionState } from "@/lib/questionHouse";

const ARROW_CLASS =
  "size-11! shrink-0 rounded-[12px]! bg-wood-dark! text-cream! shadow-[0_4px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)]! hover:bg-wood! focus-visible:bg-wood! disabled:opacity-35!";

export function SessionHouseNav({
  index,
  total,
  answeredCount,
  hasGroups,
  reviewedNote,
  groups,
  states,
  onJump,
}: {
  index: number;
  total: number;
  answeredCount: number;
  hasGroups: boolean;
  reviewedNote?: string;
  groups: readonly HouseGroup[];
  states: readonly HouseQuestionState[];
  onJump: (index: number) => void;
}) {
  const [phoneOpen, setPhoneOpen] = useState(false);
  const last = index >= total - 1;

  return (
    <aside className="grid w-full gap-3 min-[980px]:max-w-[300px]">
      <div className="flex items-center justify-between gap-2 text-on-sky">
        <IconButton
          label="Question before"
          disabled={index === 0}
          onClick={() => onJump(index - 1)}
          className={ARROW_CLASS}
        >
          <IconChevronLeft />
        </IconButton>
        <div className="min-w-0 text-center" aria-live="polite">
          <span className="block font-display text-xl leading-tight font-semibold text-on-sky tabular-nums">
            {txt(`${index + 1} of ${total}`)}
          </span>
          <span className="block text-sm leading-tight text-on-sky-2 tabular-nums">
            {txt(hasGroups ? `${answeredCount} answered in all` : `${answeredCount} of ${total} answered`)}
          </span>
          {reviewedNote && (
            <span className="block text-xs leading-tight text-green tabular-nums">{txt(reviewedNote)}</span>
          )}
        </div>
        <IconButton label="Question after" disabled={last} onClick={() => onJump(index + 1)} className={ARROW_CLASS}>
          <IconChevronRight />
        </IconButton>
      </div>

      {/* On phones, the house stays folded above the card until toggled */}
      <div className="min-[980px]:hidden">
        <Button
          variant="soft"
          size="sm"
          onClick={() => setPhoneOpen((open) => !open)}
          className="w-full justify-center"
        >
          {phoneOpen ? "Hide questions" : "Show questions"}
        </Button>
      </div>

      <div className={phoneOpen ? "block" : "hidden min-[980px]:block"}>
        <QuestionHouse
          groups={groups}
          states={states}
          current={index}
          onOpen={onJump}
          className="[&_ul]:text-on-sky-2"
        />
      </div>
    </aside>
  );
}
