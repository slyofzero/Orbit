"use client";
// Drawn tools standing on a wooden shelf beside the title on /plan/list: each tool opens its dialog.
// Wraps to a clean grid without the shelf plank on phones.

import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export type PlanToolId = "link" | "upload" | "days" | "name" | "dates" | "unlink";

type ToolDef = {
  id: PlanToolId;
  label: string;
  art: ReactNode;
};

const TOOLS: ToolDef[] = [
  {
    id: "link",
    label: "Link items",
    art: (
      <>
        <path d="M6 16Q18 9 32 16Q46 9 58 16V54Q46 47 32 54Q18 47 6 54Z" fill="#fff0d0" />
        <path d="M32 16V54" stroke="#8d5236" strokeWidth="2" />
        <path d="M40 12h9v24l-4.5-5-4.5 5Z" fill="#c8482c" />
        <path d="M13 25q7-3 13 0M13 33q7-3 13 0" stroke="#3d6b86" strokeWidth="2.5" />
      </>
    ),
  },
  {
    id: "upload",
    label: "Upload a plan",
    art: (
      <>
        <path d="M14 34L18 10H46L50 34" fill="#fff0d0" />
        <path d="M32 32V17M25 23l7-7 7 7" stroke="#c8482c" strokeWidth="3.5" />
        <path d="M5 32H59L55 58H9Z" fill="#b9774a" />
        <path d="M8 41H56M10 50H54" stroke="#8d5236" strokeWidth="2.5" />
      </>
    ),
  },
  {
    id: "days",
    label: "Change days with JSON",
    art: (
      <>
        <path d="M12 8H46V58H12Z" fill="#fff0d0" />
        <path d="M27 20q-6 0-5 6t-4 6q5 0 4 6t5 6M33 20q6 0 5 6t4 6q-5 0-4 6t-5 6" stroke="#574a88" strokeWidth="3" />
        <path d="M52 14l6 3-9 26-6 5 0-8Z" fill="#f6b64b" />
      </>
    ),
  },
  {
    id: "name",
    label: "Name and description",
    art: (
      <>
        <path d="M22 32L16 8l6-3 7 26M34 32V6h6V32M42 32l8-22 6 3-7 21" fill="#f6b64b" />
        <path d="M34 6h6v7h-6Z" fill="#c8482c" />
        <path d="M12 30H52L48 58H16Z" fill="#3d6b86" />
        <path d="M14 40H50" stroke="#fff0d0" strokeWidth="3" />
      </>
    ),
  },
  {
    id: "dates",
    label: "Dates",
    art: (
      <>
        <path d="M10 14H54V58H10Z" fill="#fff0d0" />
        <path d="M10 14H54V27H10Z" fill="#a5432d" />
        <path d="M21 8V19M43 8V19" stroke="#fff0d0" strokeWidth="4" />
        <path d="M32 32l3 6.5 7 .8-5 4.8 1.3 7L32 47.5l-6.3 3.6 1.3-7-5-4.8 7-.8Z" fill="#f6b64b" />
      </>
    ),
  },
  {
    id: "unlink",
    label: "Unlink items",
    art: (
      <>
        <path d="M20 8L38 42M44 8L26 42" stroke="#dfe6ea" strokeWidth="6" />
        <circle cx="20" cy="48" r="8" stroke="#c8482c" strokeWidth="5" />
        <circle cx="44" cy="48" r="8" stroke="#c8482c" strokeWidth="5" />
      </>
    ),
  },
];

export function ToolShelf({
  onPick,
  hasLinked = true,
  className,
}: {
  onPick: (tool: PlanToolId) => void;
  hasLinked?: boolean;
  className?: string;
}) {
  return (
    <section
      aria-label="Change the plan"
      className={cx(
        "relative grid w-full grid-cols-6 items-start px-2 max-[899px]:grid-cols-3 max-[899px]:gap-x-1 max-[899px]:gap-y-3 max-[899px]:px-0",
        className,
      )}
    >
      {/* Wooden shelf plank behind the buttons on desktop */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-[49px] h-[13px] rounded-[4px] bg-wood-light shadow-[0_7px_0_var(--wood-dark)] max-[899px]:hidden"
      />
      {TOOLS.map((tool) => {
        const disabled = tool.id === "unlink" && !hasLinked;
        return (
          <button
            key={tool.id}
            type="button"
            disabled={disabled}
            onClick={() => onPick(tool.id)}
            className="group relative flex min-h-[44px] cursor-pointer flex-col items-center rounded-[8px] px-[3px] focus-visible:outline-none disabled:cursor-default disabled:opacity-45"
          >
            <svg
              viewBox="0 0 64 60"
              aria-hidden="true"
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-[51px] w-[54px] transition-transform duration-200 group-enabled:group-hover:-translate-y-1.5 group-enabled:group-focus-visible:-translate-y-1.5 max-[899px]:h-[43px] max-[899px]:w-[46px]"
            >
              {tool.art}
            </svg>
            <span className="mt-[3px] grid min-h-[42px] w-full place-items-center rounded-[6px] bg-wood-dark px-[7px] py-[5px] text-center text-sm leading-[1.15] font-medium text-cream group-enabled:group-hover:bg-wood group-enabled:group-focus-visible:bg-wood max-[899px]:mt-0 max-[899px]:min-h-0 max-[899px]:bg-transparent max-[899px]:px-0 max-[899px]:pt-1 max-[899px]:text-on-sky max-[899px]:group-enabled:group-hover:bg-transparent">
              {txt(tool.label)}
            </span>
          </button>
        );
      })}
    </section>
  );
}
