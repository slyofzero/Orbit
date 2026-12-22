// The drawn covers of the Hub: one drawing per shelf (a new shelf in lib/hubShelves.ts needs one here), in the colour of
// the item's source.

import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import type { HubShelf } from "@/lib/hubShelves";

export const HUB_TONES = [
  "bg-accent-soft text-accent",
  "bg-blue-soft text-blue",
  "bg-amber-soft text-amber",
  "bg-red-soft text-red",
  "bg-green-soft text-green",
] as const;
export type HubTone = (typeof HUB_TONES)[number];

const DRAWING: Record<HubShelf | "all", ReactNode> = {
  // a calendar
  plan: (
    <>
      <rect x="22" y="8" width="76" height="64" rx="7" opacity="0.16" />
      <path d="M29 8h62a7 7 0 017 7v6H22v-6a7 7 0 017-7z" opacity="0.6" />
      {Array.from({ length: 15 }, (_, i) => (
        <rect
          key={i}
          x={30 + (i % 5) * 12.6}
          y={29 + Math.floor(i / 5) * 13}
          width="9"
          height="9"
          rx="2.5"
          opacity={i < 7 ? 0.85 : 0.32}
        />
      ))}
    </>
  ),
  // an answer sheet
  mock: (
    <>
      <rect x="32" y="5" width="56" height="70" rx="6" opacity="0.16" />
      <rect x="39" y="12" width="26" height="5" rx="2.5" opacity="0.6" />
      {Array.from({ length: 16 }, (_, i) => {
        const row = Math.floor(i / 4);
        return (
          <circle
            key={i}
            cx={45 + (i % 4) * 11}
            cy={27 + row * 12}
            r="3.8"
            opacity={i % 4 === [1, 3, 0, 2][row] ? 0.9 : 0.28}
          />
        );
      })}
    </>
  ),
  // a stack of question cards
  bank: (
    <>
      <rect x="36" y="14" width="58" height="42" rx="6" opacity="0.18" transform="rotate(9 65 35)" />
      <rect x="32" y="16" width="58" height="42" rx="6" opacity="0.28" transform="rotate(3 61 37)" />
      <rect x="26" y="22" width="58" height="42" rx="6" opacity="0.75" />
      <g className="fill-sheet">
        <rect x="33" y="30" width="34" height="4.5" rx="2.2" />
        <rect x="33" y="40" width="44" height="3.5" rx="1.7" opacity="0.7" />
        <rect x="33" y="48" width="25" height="3.5" rx="1.7" opacity="0.7" />
      </g>
    </>
  ),
  // two shelves with books: every shelf
  all: (
    <>
      <rect x="20" y="35" width="80" height="4" rx="2" opacity="0.85" />
      <rect x="20" y="71" width="80" height="4" rx="2" opacity="0.85" />
      <rect x="27" y="11" width="9" height="24" rx="2" opacity="0.7" />
      <rect x="38" y="16" width="8" height="19" rx="2" opacity="0.35" />
      <rect x="48" y="8" width="10" height="27" rx="2" opacity="0.5" />
      <rect x="64" y="12" width="8" height="23" rx="2" opacity="0.7" transform="rotate(12 68 35)" />
      <rect x="30" y="51" width="24" height="9" rx="2" opacity="0.35" />
      <rect x="27" y="62" width="30" height="9" rx="2" opacity="0.6" />
      <rect x="66" y="46" width="9" height="25" rx="2" opacity="0.5" />
      <rect x="77" y="51" width="8" height="20" rx="2" opacity="0.75" />
      <rect x="87" y="48" width="8" height="23" rx="2" opacity="0.35" />
    </>
  ),
};

export function HubCover({ shelf, tone, className }: { shelf: HubShelf | "all"; tone: HubTone; className?: string }) {
  return (
    <div className={cx("grid place-items-center overflow-hidden rounded-md", tone, className)} aria-hidden>
      <svg viewBox="0 0 120 80" className="h-[78%]" fill="currentColor">
        {DRAWING[shelf]}
      </svg>
    </div>
  );
}
