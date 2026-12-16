"use client";
// Small pieces of the Planner's Routine view (components/routine/RoutineView.tsx): each quest's colour, and a self-check card
// that flips to its answer. Kept here while only the routine uses them; move FlipCard to components/ui (with a demo on
// /dev/components) once another screen needs it.

import { useState } from "react";
import { Card, Rich, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";

/** Each quest's own colour, so its tab, its card and its slots on the timeline read as one thing (extra quests are
 *  amber). Literal class names, so Tailwind sees them. */
const TONES = [
  { bar: "bg-accent", text: "text-accent" },
  { bar: "bg-blue", text: "text-blue" },
  { bar: "bg-special-c", text: "text-special-c" },
  { bar: "bg-green", text: "text-green" },
] as const;
const EXTRA_TONE = { bar: "bg-amber", text: "text-amber" } as const;
export type QuestTone = { bar: string; text: string };

export function questTone(quests: readonly { id: string; extra: boolean }[], id: string): QuestTone {
  const i = quests.findIndex((q) => q.id === id);
  if (i < 0) return TONES[0];
  return quests[i].extra ? EXTRA_TONE : TONES[i % TONES.length];
}

/** A self-check: think, then click to see the answer (and click again to go back). */
export function FlipCard({ q, a }: { q: string; a: string }) {
  const [on, setOn] = useState(false);
  return (
    <Card
      onClick={() => setOn(!on)}
      label={on ? "Show the question" : "Show the answer"}
      className={cx(
        "flex min-h-[112px] flex-col justify-between gap-2 rounded-[16px] px-4 py-3",
        on ? "border-green! bg-green-soft!" : "bg-blue-soft/60!",
      )}
    >
      <div key={String(on)} className="animate-flip-in font-bold">
        <Rich text={on ? a : q} />
      </div>
      <Text as="div" variant="caption" className={on ? "text-green" : "text-blue"}>
        {on ? "Answer · click to flip back" : "Click to flip"}
      </Text>
    </Card>
  );
}
