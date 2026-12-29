// The drawn covers of the Hub: one drawing per shelf (a new shelf in lib/hubShelves.ts needs one here), in the colour of
// the item's source.

import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import type { HubShelf } from "@/lib/hubShelves";
import { starPath } from "@/lib/rooftop";

export const HUB_TONES = [
  "bg-accent-soft text-accent",
  "bg-blue-soft text-blue",
  "bg-amber-soft text-amber",
  "bg-red-soft text-red",
  "bg-green-soft text-green",
] as const;
export type HubTone = (typeof HUB_TONES)[number];

// Solid backdrop colour per tone, matching the rooftop poster covers.
const COVER_BG: Record<HubTone, string> = {
  "bg-accent-soft text-accent": "var(--brick)",
  "bg-blue-soft text-blue": "var(--pond)",
  "bg-amber-soft text-amber": "var(--leaf-dark)",
  "bg-red-soft text-red": "var(--plum)",
  "bg-green-soft text-green": "var(--indigo)",
};

const PLAN_STARS: readonly (readonly [number, number])[] = [
  [10, 74],
  [38, 48],
  [66, 60],
  [110, 22],
];

const DRAWING: Record<HubShelf | "all" | "programming", ReactNode> = {
  // a trail of stars marking days along a plan
  plan: (
    <>
      <path
        d="M10 74L38 48L66 60L110 22"
        stroke="#fff3dc"
        strokeWidth={2.5}
        strokeDasharray="1 6"
        strokeLinecap="round"
        fill="none"
      />
      {PLAN_STARS.map(([cx, cy], index) => (
        <path key={index} d={starPath(cx, cy, 9)} fill="#ffd27d" />
      ))}
    </>
  ),
  // sheets pegged to a line
  mock: (
    <>
      <path d="M8 20Q60 34 112 20" stroke="#fff3dc" strokeWidth={2} fill="none" />
      <path d="M26 26l24 2-3 42-24-2zM66 28l25-2 3 44-25 2z" fill="#fff3dc" />
      <path d="M31 40l12 1M31 48l12 1M73 42l12-1M73 50l12-1" stroke="currentColor" strokeWidth={3} />
    </>
  ),
  // standing books
  bank: (
    <>
      <path d="M26 82V34h20v48zM46 82V24h16v58zM68 40l17-5 12 44-17 5z" fill="#fff3dc" />
      <path d="M26 44h20M46 36h16" stroke="var(--brick)" strokeWidth={4} />
    </>
  ),
  // laptop with code brackets for programming sets
  programming: (
    <>
      <rect x={24} y={26} width={72} height={46} rx={5} fill="#fff3dc" />
      <path d="M18 80h84" stroke="#fff3dc" strokeWidth={6} strokeLinecap="round" />
      <path
        d="M42 40l-9 9 9 9M78 40l9 9-9 9M64 38l-8 22"
        stroke="currentColor"
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </>
  ),
  // two shelves holding books and a star: every shelf together
  all: (
    <>
      <rect x={18} y={44} width={84} height={4} rx={2} fill="#fff3dc" />
      <rect x={18} y={80} width={84} height={4} rx={2} fill="#fff3dc" />
      <rect x={26} y={18} width={11} height={24} rx={2} fill="#fff3dc" />
      <rect x={40} y={24} width={9} height={18} rx={2} fill="#ffd27d" />
      <path d="M54 20l11-3 7 25-11 3z" fill="#fff3dc" />
      <path d="M26 26h11M56 26l11-3" stroke="currentColor" strokeWidth={2.5} />
      <path d={starPath(86, 26, 9)} fill="#ffd27d" />
      <rect x={26} y={62} width={28} height={9} rx={2} fill="#ffd27d" />
      <rect x={23} y={71} width={34} height={7} rx={2} fill="#fff3dc" />
      <rect x={68} y={53} width={10} height={25} rx={2} fill="#fff3dc" />
      <rect x={81} y={58} width={10} height={20} rx={2} fill="#fff3dc" />
      <path d="M68 62h10M81 66h10" stroke="currentColor" strokeWidth={2.5} />
    </>
  ),
};

export function HubCover({
  shelf,
  tone,
  className,
}: {
  shelf: HubShelf | "all" | "programming";
  tone: HubTone;
  className?: string;
}) {
  const backdrop = COVER_BG[tone] ?? "var(--brick)";
  return (
    <div
      className={cx("grid place-items-center overflow-hidden rounded-md", className)}
      style={{ backgroundColor: backdrop, color: backdrop }}
      aria-hidden
    >
      <svg viewBox="0 0 120 96" className="block h-full w-full" preserveAspectRatio="xMidYMid slice">
        <rect width={120} height={96} fill={backdrop} />
        {DRAWING[shelf]}
      </svg>
    </div>
  );
}
