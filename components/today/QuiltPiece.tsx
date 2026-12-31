"use client";
// One patch of quilt floating by the moon: a task (plain cloth, coloured once done) or a quiet piece that opens something.

import type { CSSProperties, ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

const TILT = [-3, 2.4, -1.8, 2.8, -2.2, 1.6];

/** Block prints on the cloth, one after another. */
const PRINTS: ReactNode[] = [
  <g key="flower">
    {Array.from({ length: 8 }, (_, index) => (
      <ellipse key={index} cy={-15} rx={5} ry={10} transform={`rotate(${index * 45})`} />
    ))}
    <circle r={5} />
  </g>,
  <g key="star">
    <path d="M0 -25Q4 -4 25 0Q4 4 0 25Q-4 4 -25 0Q-4 -4 0 -25Z" />
    <circle cx={17} cy={-17} r={3} />
    <circle cx={-17} cy={17} r={3} />
  </g>,
  <path key="mango" d="M-4 26C-26 14-20-16 8-24C2-14 20-8 16 8C14 20 6 26-4 26Z" />,
  <g key="diamond">
    <path d="M0-26L26 0L0 26L-26 0ZM0-14L-14 0L0 14L14 0Z" fillRule="evenodd" />
    <circle r={5} />
  </g>,
  <path
    key="leaves"
    d="M0 26C-9 8-9-8 0-26C9-8 9 8 0 26ZM-5 24C-24 18-27 2-24-12C-12-6-6 8-5 24ZM5 24C24 18 27 2 24-12C12-6 6 8 5 24Z"
  />,
];

export function QuiltPiece({
  index,
  name,
  hint,
  done,
  mark,
  onPress,
  className,
}: {
  index: number; // place in the day: picks the cloth, the print and the tilt
  name: string;
  hint?: string;
  /** Left out: not a task but a button (the full list, adding a task). */
  done?: boolean;
  /** Icon in the corner of a piece that is not a task. */
  mark?: ReactNode;
  onPress: () => void;
  className?: string;
}) {
  const isTask = done !== undefined;
  return (
    <button
      type="button"
      aria-pressed={isTask ? done : undefined}
      title={name}
      onClick={onPress}
      style={
        {
          "--today-tilt": `${TILT[index % TILT.length]}deg`,
          "--today-delay": `${-((index * 1.3) % 5)}s`,
          "--today-cloth": `var(--today-cloth-${(index % 5) + 1})`,
        } as CSSProperties
      }
      className={cx(
        "today-piece group flex min-h-[90px] w-full min-w-0 cursor-pointer rounded-[4px] p-[7px] text-left font-display focus-visible:outline-none",
        className,
      )}
    >
      <span
        className={cx(
          "relative grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] grid-rows-[1fr_auto] gap-x-2 gap-y-0.5 overflow-hidden px-3 pt-2.5 pb-2 outline-3 -outline-offset-1 outline-book-paper transition-colors duration-300",
          "after:pointer-events-none after:absolute after:inset-1 after:border-2 after:border-dashed",
          done
            ? "bg-(--today-cloth) text-white after:border-white/60"
            : "bg-(--today-plain) text-book-ink after:border-(--today-stitch) group-hover:after:border-(--today-cloth) group-focus-visible:after:border-(--today-cloth)",
        )}
      >
        <svg
          viewBox="-30 -30 60 60"
          aria-hidden="true"
          className={cx(
            "absolute top-1/2 right-6 w-[92px] -translate-y-1/2",
            done ? "fill-white opacity-25" : "fill-(--today-stitch) opacity-20",
          )}
        >
          {PRINTS[index % PRINTS.length]}
        </svg>
        <span className="relative z-1 col-span-2 line-clamp-2 self-start text-base leading-[1.2] font-semibold break-words">
          {txt(name)}
        </span>
        <span className="relative z-1 self-end font-body text-sm leading-tight">{hint ? txt(hint) : null}</span>
        <span
          aria-hidden="true"
          className={cx(
            "relative z-1 grid size-[25px] place-items-center self-end rounded-full border-[2.5px] transition-colors",
            done
              ? "border-white bg-white text-(--today-cloth)"
              : "border-(--today-thread) text-(--today-thread) group-hover:bg-black/10 group-focus-visible:bg-black/10",
          )}
        >
          {isTask ? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={3.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              className={cx("size-4", !done && "opacity-0")}
            >
              <path d="M5 12.5L10 17.5L19.5 7" />
            </svg>
          ) : (
            mark
          )}
        </span>
      </span>
    </button>
  );
}
