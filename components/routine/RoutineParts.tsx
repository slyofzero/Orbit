"use client";
// Shared pieces of the Routine page: quest tones, the step section heading (round icon with brush underline),
// and the self-check flip card.

import { useState, type ReactNode } from "react";
import { Card, Heading, Rich, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";

/** Each quest's own colour, so its hill bar and timeline slot match (extra quests are amber). */
const TONES = [
  { bar: "bg-brick", text: "text-brick", open: "border-brick!", tint: "bg-brick/12" },
  { bar: "bg-pond", text: "text-pond", open: "border-pond!", tint: "bg-pond/12" },
  { bar: "bg-leaf", text: "text-leaf", open: "border-leaf!", tint: "bg-leaf/12" },
  { bar: "bg-plum", text: "text-plum", open: "border-plum!", tint: "bg-plum/12" },
] as const;
const EXTRA_TONE = { bar: "bg-amber", text: "text-amber", open: "border-amber!", tint: "bg-amber/12" } as const;

export type QuestTone = { bar: string; text: string; open: string; tint: string };

export function questTone(quests: readonly { id: string; extra: boolean }[], id: string): QuestTone {
  const index = quests.findIndex((quest) => quest.id === id);
  if (index < 0) return TONES[0];
  return quests[index].extra ? EXTRA_TONE : TONES[index % TONES.length];
}

const BRUSH_MASK =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 8' preserveAspectRatio='none'%3E%3Cpath d='M1 5Q30 0 62 3T119 2Q90 4 62 6T1 7Z'/%3E%3C/svg%3E\")";

/** Section heading inside an open routine step: a round filled icon beside a brush-underlined title. */
export function StepSection({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section data-land="0" className="mt-10 grid grid-cols-1 gap-4 pt-[30px]">
      <div className="flex items-center gap-3 self-start">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-on-accent max-[1100px]:min-[901px]:size-[34px] [&>svg]:size-5 max-[1100px]:min-[901px]:[&>svg]:size-[18px]"
        >
          {icon}
        </span>
        <Heading
          level={3}
          className="relative mt-[5px] pb-[9px] font-display text-[20px] font-bold leading-snug text-accent min-[1101px]:text-[28px] min-[1101px]:leading-[1.25]"
        >
          {title}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-[-6px] bottom-0 left-0 h-[7px] bg-[#e0763f]"
            style={{
              WebkitMask: `${BRUSH_MASK} 0 0 / 100% 100% no-repeat`,
              mask: `${BRUSH_MASK} 0 0 / 100% 100% no-repeat`,
            }}
          />
        </Heading>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** A self-check card: think of the answer, then click to flip it over. */
export function FlipCard({ q, a }: { q: string; a: string }) {
  const [flipped, setFlipped] = useState(false);
  return (
    <Card
      onClick={() => setFlipped(!flipped)}
      label={flipped ? "Show the question" : "Show the answer"}
      className={cx(
        "flex min-h-[110px] flex-col justify-between gap-2.5 rounded-[9px] p-3.5! text-[#46301a]! shadow-none! transition-colors",
        flipped ? "bg-[#cfe5c8]!" : "bg-[#ffe9b8]!",
      )}
    >
      <div key={String(flipped)} className="animate-flip-in text-base leading-normal font-medium">
        <Rich text={flipped ? a : q} />
      </div>
      <Text as="div" className="text-sm font-medium text-inherit! opacity-75">
        {flipped ? "Turn back" : "Turn over"}
      </Text>
    </Card>
  );
}
