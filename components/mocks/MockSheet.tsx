"use client";
// A full mock's sheet on the rope: its kite over the town at the height of the score, or waiting on the roof before
// the test is taken.

import type { CSSProperties } from "react";
import { MockPicture } from "@/components/mocks/MockPicture";
import { Peg } from "@/components/rooftop/RopeRow";
import { Button, Heading, Text } from "@/components/ui";

export type MockSheetState = "next" | "done" | "later";

function hashIndex(text: string): number {
  let sum = 0;
  for (let i = 0; i < text.length; i++) sum = (sum + text.charCodeAt(i) * (i + 1)) % 1000;
  return sum % 5;
}

export function MockSheet({
  name,
  score,
  outOf = 100,
  when,
  state,
  onOpen,
  tilt = -0.8,
  detail,
  paletteIndex,
}: {
  name: string;
  score?: number;
  outOf?: number;
  when?: string;
  state: MockSheetState;
  onOpen: () => void;
  tilt?: number;
  detail?: string;
  paletteIndex?: number;
}) {
  const scored = state === "done" && score !== undefined && Number.isFinite(score);
  const max = outOf > 0 ? outOf : 100;
  return (
    <article
      style={{ "--tilt": `${tilt}deg` } as CSSProperties}
      className="rope-card relative origin-top rounded-[5px] bg-sheet p-2 text-ink transition-[rotate] duration-[250ms] hover:rotate-0 max-[899px]:grid max-[899px]:grid-cols-[118px_minmax(0,1fr)] max-[899px]:gap-x-2 min-[900px]:rotate-(--tilt) min-[900px]:pb-1 motion-reduce:transition-none"
    >
      <Peg />
      <MockPicture
        paletteIndex={paletteIndex ?? hashIndex(name)}
        ratio={scored ? score / max : null}
        className="h-[112px] w-full rounded-[3px] max-[899px]:row-span-2 max-[899px]:h-full max-[899px]:min-h-[112px]"
      />
      <div className="relative px-[7px] pt-[9px]">
        <Heading level={3} className="line-clamp-2 text-xl! leading-[1.2]!">
          {scored && (
            <span
              aria-hidden="true"
              className="float-right h-11"
              style={{ width: `${String(score).length * 15 + 12}px` }}
            />
          )}
          {name}
        </Heading>
        {when && <Text className="text-sm! leading-[1.4]! text-gray!">{when}</Text>}
        {detail && <Text className="text-sm! leading-[1.4]! text-gray!">{detail}</Text>}
        {scored && (
          <div
            aria-label={`${score} of ${max}`}
            className="absolute top-[9px] right-[7px] text-right font-display text-[28px] leading-none font-semibold text-accent"
          >
            {score}
            <span className="block font-body text-sm leading-[1.3] font-medium text-gray">{`of ${max}`}</span>
          </div>
        )}
      </div>
      <Button
        size="sm"
        variant="ghost"
        onClick={onOpen}
        className="min-h-11! justify-self-start px-[7px]! font-semibold! text-accent! hover:bg-transparent! hover:underline"
      >
        {scored ? "Take it again" : "Open"}
      </Button>
    </article>
  );
}
