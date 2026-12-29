"use client";
import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export type Segment<V extends string> = { value: V; label: ReactNode; icon?: ReactNode };

/** A small set of mutually exclusive choices shown side by side (e.g. Light / System / Dark). Arrow keys do NOT switch the choice:
 *  they stay with the page (AGENTS.md: a click on a switch must not trap ← / →); Tab reaches every segment.
 *  The picked one is filled leaf green, so it never looks like the main button. `special` is still accepted but looks the same. `size="sm"` for toolbars. */
export function Segmented<V extends string>({
  label,
  segments,
  value,
  onChange,
  size = "md",
}: {
  label: string;
  segments: Segment<V>[];
  value: V;
  onChange: (v: V) => void;
  special?: boolean | readonly V[];
  size?: "sm" | "md";
}) {
  return (
    <div className="inline-flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
      {segments.map((s) => {
        const on = s.value === value;
        return (
          <button
            key={s.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(s.value)}
            className={cx(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] border-2 font-body text-sm font-medium focus-visible:outline-none [&_svg]:size-4",
              size === "sm" ? "min-h-[36px] px-3 py-1" : "min-h-[42px] px-3.5 py-2",
              on
                ? "border-leaf-dark bg-leaf-dark text-cream"
                : "border-line bg-sheet-2 text-ink hover:bg-line focus-visible:bg-line",
            )}
          >
            {s.icon}
            {txt(s.label)}
          </button>
        );
      })}
    </div>
  );
}
