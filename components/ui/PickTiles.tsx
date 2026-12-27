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
              "relative grid cursor-pointer content-start justify-items-start gap-0.5 rounded-xl border-[1.5px] px-3 py-2.5 text-left transition-colors duration-150",
              on ? "border-accent bg-accent-soft/75" : "border-line bg-sheet/70 hover:border-gray hover:bg-sheet-2/60",
            )}
          >
            <span className={cx("mb-1 [&_svg]:size-5", on ? "text-accent" : "text-gray")}>{t.icon}</span>
            <span className="text-[0.88rem] leading-tight font-bold text-ink">{txt(t.title)}</span>
            {t.about && <span className="text-[0.78rem] leading-snug text-gray">{txt(t.about)}</span>}
            {t.live && (
              <span className="absolute top-3 right-3">
                <span className="sound-bars" aria-hidden="true">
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
