"use client";
// The sorting rack of Left over: a pigeonhole per day, week or month (lib/postOffice.ts), fuller with more envelopes.

import type { CSSProperties } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { envelopesIn, type PostHole } from "@/lib/postOffice";

const PAPER = ["var(--post-paper)", "var(--post-blue)", "var(--today-line)"];

export function PostRack({
  holes,
  open,
  onOpen,
}: {
  holes: PostHole[];
  open?: string;
  onOpen?: (key: string) => void;
}) {
  const most = Math.max(1, ...holes.filter((hole) => hole.key !== "all").map((hole) => hole.left));
  const columns = holes.length > 7 ? Math.ceil(holes.length / 2) : holes.length;
  return (
    <div
      data-move="rack"
      className="post-rack grid gap-[9px] rounded-[10px] p-[13px] max-[700px]:grid-cols-3 min-[701px]:grid-cols-[repeat(var(--post-columns),minmax(0,1fr))]"
      style={{ "--post-columns": Math.max(columns, 3) } as CSSProperties}
    >
      {holes.map((hole) => {
        const on = hole.key === open;
        return (
          <button
            key={hole.key}
            type="button"
            data-move="hole"
            aria-pressed={on}
            aria-label={`${hole.name}, ${hole.left} left`}
            onClick={() => onOpen?.(hole.key)}
            className="post-hole group relative flex h-[132px] cursor-pointer flex-col justify-end overflow-hidden rounded-[4px] focus-visible:outline-none max-[700px]:h-[112px]"
          >
            {Array.from({ length: envelopesIn(hole.left, most) }, (_, i) => (
              <i
                key={i}
                aria-hidden="true"
                className="absolute bottom-[38px] w-[15px] rounded-[2px] transition-[translate] duration-200 group-hover:-translate-y-2 group-focus-visible:-translate-y-2"
                style={{
                  left: `${6 + i * 10.8}%`,
                  height: 50 + ((i * 29) % 26),
                  rotate: `${((i * 37) % 11) - 5}deg`,
                  background: PAPER[i % 3],
                }}
              />
            ))}
            <span
              className={cx(
                "relative z-1 px-1 pt-1.5 pb-1 text-center text-sm leading-[1.25] transition-colors",
                on
                  ? "bg-[#ffc670] text-book-ink [&_b]:text-(--today-trim-2)"
                  : "bg-[#6b4035] text-(--today-line) group-hover:bg-[#7d4c3f] group-focus-visible:bg-[#7d4c3f] [&_b]:text-(--today-trim)",
              )}
            >
              {txt(hole.name)}
              <br />
              <b className="tabular-nums">{hole.left}</b> left
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The rack with nothing in it. */
export function BareRack() {
  return (
    <div
      data-move="rack"
      aria-hidden="true"
      className="post-rack grid grid-cols-6 gap-[9px] rounded-[10px] p-[13px] max-[700px]:grid-cols-3"
    >
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="post-hole h-[132px] rounded-[4px] max-[700px]:h-[112px]" />
      ))}
    </div>
  );
}
