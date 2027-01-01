"use client";
// The pieces of the mending table (Mistakes): a big torn patch, a small square for one further down, and a folded cloth
// for a pile. Looks: styles/animations/mending.css.

import type { CSSProperties } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { formatShort } from "@/lib/dates";
import { previewText } from "@/lib/manage";
import type { Patch, Pile } from "@/lib/mistakes";

/** Cloth colours; white text reads on all of them. */
export const CLOTHS = [
  "var(--today-cloth-1)",
  "var(--today-cloth-2)",
  "var(--today-cloth-3)",
  "var(--today-cloth-4)",
  "var(--indigo)",
  "var(--today-cloth-5)",
  "#2a6b69",
  "#58682e",
];

const PRINTS = [
  <g key="flower">
    {Array.from({ length: 8 }, (_, i) => (
      <ellipse key={i} cy={-17} rx={6} ry={11} transform={`rotate(${i * 45})`} />
    ))}
    <circle r={5} />
  </g>,
  <path key="star" d="M0-28Q4-4 28 0Q4 4 0 28Q-4 4-28 0Q-4-4 0-28Z" />,
  <path key="mango" d="M-4 26C-26 14-20-16 8-24C2-14 20-8 16 8C14 20 6 26-4 26Z" />,
  <path key="diamond" d="M0-26L26 0L0 26L-26 0ZM0-14L-14 0L0 14L14 0Z" fillRule="evenodd" />,
];

/** A tear (wrong) or a chalk line not sewn yet (skipped). Pointing at the patch sews it. */
function Rip({ skipped }: { skipped: boolean }) {
  const thread = {
    pathLength: 1,
    fill: "none",
    stroke: "#ffc670",
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
  return (
    <svg
      viewBox="0 0 260 52"
      aria-hidden="true"
      className="relative z-1 mt-auto h-[52px] w-full max-w-[260px] flex-none"
    >
      {skipped ? (
        <>
          <path
            d="M20 40C50 8 90 8 120 26S200 46 240 14"
            fill="none"
            stroke="var(--today-line)"
            strokeWidth={4}
            strokeDasharray="10 8"
            strokeLinecap="round"
            opacity={0.85}
          />
          <path className="mend-thread" d="M20 40C50 8 90 8 120 26S200 46 240 14" strokeWidth={5} {...thread} />
        </>
      ) : (
        <>
          <g className="mend-tear">
            <path
              d="M8 28L34 18L50 23L78 8L104 17L132 6L158 16L186 9L214 20L250 26L220 33L196 42L166 36L140 47L108 38L82 45L54 35L32 36Z"
              fill="#1d1420"
            />
            <path
              d="M34 18L38 27M78 8L80 20M132 6L130 18M186 9L190 20M196 42L192 32M140 47L142 36M82 45L80 34"
              stroke="var(--today-line)"
              strokeWidth={2}
              opacity={0.8}
            />
          </g>
          <path
            className="mend-thread"
            d="M14 18L30 38L46 16L62 40L78 16L94 40L110 16L126 40L142 16L158 40L174 16L190 40L206 16L222 38L240 20"
            strokeWidth={4.5}
            {...thread}
          />
        </>
      )}
    </svg>
  );
}

const said = (patch: Patch) => `${patch.skipped ? "Skipped" : "Wrong"}: ${previewText(patch.stem, 140)}`;

/** One mistake in the frame; a press opens it in practice. */
export function QuiltPatch({
  patch,
  index,
  span,
  colour,
  onOpen,
}: {
  patch: Patch;
  index: number;
  /** Columns of six. */
  span: number;
  colour: string;
  onOpen: () => void;
}) {
  const text = previewText(patch.stem, 140);
  return (
    <button
      type="button"
      data-move="patch"
      onClick={onOpen}
      title={`Practise ${patch.id}`}
      style={{ "--mend-cloth": colour, "--mend-span": span } as CSSProperties}
      className="mend-patch relative flex min-h-[164px] min-w-0 cursor-pointer flex-col gap-[3px] overflow-hidden px-6 pt-5 pb-[18px] text-left focus-visible:outline-none min-[701px]:[grid-column:span_var(--mend-span)]"
    >
      <svg
        viewBox="-30 -30 60 60"
        aria-hidden="true"
        className="absolute top-4 right-4 w-[110px] fill-white opacity-[0.13]"
      >
        {PRINTS[index % PRINTS.length]}
      </svg>
      <span className="sr-only">{patch.skipped ? "Skipped: " : "Wrong: "}</span>
      <span
        className={cx(
          "relative z-1 line-clamp-4 font-display leading-[1.25] font-semibold break-words",
          text.length > 70 ? "text-base" : "text-[19px]",
        )}
      >
        {txt(text)}
      </span>
      <span className="relative z-1 pb-1.5 text-sm text-(--today-line)">
        {txt([patch.topic ?? patch.subject, formatShort(patch.from)].filter(Boolean).join(", "))}
      </span>
      <Rip skipped={patch.skipped} />
    </button>
  );
}

/** One mistake that is not in the frame; a press brings it up. */
export function QuiltSquare({ patch, colour, onPress }: { patch: Patch; colour: string; onPress: () => void }) {
  return (
    <button
      type="button"
      onClick={onPress}
      title={previewText(patch.stem, 140)}
      aria-label={said(patch)}
      style={{ "--mend-cloth": colour } as CSSProperties}
      className="mend-square grid size-10 cursor-pointer place-items-center transition-[scale] duration-100 hover:z-2 hover:scale-[1.16] focus-visible:z-2 focus-visible:scale-[1.16] focus-visible:outline-none"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="w-[27px]">
        {patch.skipped ? (
          <path
            d="M4 17C9 5 15 20 20 7"
            fill="none"
            stroke="var(--today-line)"
            strokeWidth={2.6}
            strokeDasharray="3 3"
            strokeLinecap="round"
          />
        ) : (
          <path d="M3 21L8 12L9 14L13 7L14 10L21 3L16 13L15 11L11 18L10 15Z" fill="#1d1420" />
        )}
      </svg>
    </button>
  );
}

const SHIFT = [0, 10, 4, 14, 6, 2];

/** A pile as one folded cloth: thicker with more patches in it. */
export function QuiltFold({
  pile,
  index,
  most,
  open,
  onOpen,
}: {
  pile: Pile;
  index: number;
  /** Patches in the biggest pile. */
  most: number;
  open: boolean;
  onOpen: () => void;
}) {
  const n = pile.patches.length;
  return (
    <button
      type="button"
      aria-pressed={open}
      onClick={onOpen}
      style={
        {
          "--mend-cloth": CLOTHS[index % CLOTHS.length],
          "--mend-shift": `${SHIFT[index % SHIFT.length]}px`,
          "--mend-height": `${Math.round(62 + 54 * Math.sqrt(n / Math.max(1, most)))}px`,
        } as CSSProperties
      }
      className={cx(
        "mend-fold grid cursor-pointer grid-cols-[1fr_auto] items-center gap-2.5 py-2.5 pr-4 pl-6 text-left transition-[translate] duration-200 focus-visible:outline-none max-[960px]:min-h-[76px] max-[960px]:w-[200px] max-[960px]:flex-none min-[961px]:ml-(--mend-shift) min-[961px]:min-h-(--mend-height)",
        open
          ? "border-[#ffc670]! min-[961px]:-translate-x-4"
          : "min-[961px]:hover:-translate-x-2 min-[961px]:focus-visible:-translate-x-2",
      )}
    >
      <span>
        <b className="block font-display font-semibold">{pile.name}</b>
        <span className="block text-sm">{`${n} ${n === 1 ? "patch" : "patches"}`}</span>
      </span>
      {pile.late > 0 && (
        <span className="rotate-2 rounded-[2px] bg-[#fdf3dc] px-2.5 pt-1 pb-0.5 text-sm font-semibold text-(--today-trim-2)">
          {`${pile.late} late`}
        </span>
      )}
    </button>
  );
}
