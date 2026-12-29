"use client";
import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export type PickTile<V extends string> = {
  value: V;
  title: string;
  about?: string;
  icon: ReactNode;
  /** something in it is playing now: small moving bars */
  live?: boolean;
};

/** Picks which section of a library shows below: one tile each, side by side, with a picture and a line about it. For
 *  more or longer choices than Segmented holds. Arrow keys stay with the page, as there. */
export function PickTiles<V extends string>({
  label,
  tiles,
  value,
  onChange,
}: {
  label: string;
  tiles: readonly PickTile<V>[];
  value: V;
  onChange: (v: V) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-[repeat(auto-fit,minmax(6.6rem,1fr))] gap-2">
      {tiles.map((t) => {
        const on = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(t.value)}
            className={cx(
              "relative grid min-h-[36px] cursor-pointer content-start justify-items-start gap-0.5 rounded-[11px] border-2 px-3 py-2.5 text-left transition-colors duration-150 focus-visible:outline-none",
              on
                ? "border-leaf-dark bg-leaf-dark text-cream"
                : "border-line bg-sheet-2 text-ink hover:bg-line focus-visible:bg-line",
            )}
          >
            <span className={cx("mb-1 [&_svg]:size-5", on ? "text-cream" : "text-gray")}>{t.icon}</span>
            <span className={cx("text-sm leading-tight font-semibold break-words", on ? "text-cream" : "text-ink")}>
              {txt(t.title)}
            </span>
            {t.about && (
              <span className={cx("text-sm leading-snug break-words", on ? "text-cream/85" : "text-gray")}>
                {txt(t.about)}
              </span>
            )}
            {t.live && (
              <span className="absolute top-3 right-3">
                <span className={cx("sound-bars", on && "[&_i]:bg-cream!")} aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="sr-only">Playing now</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
