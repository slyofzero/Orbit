"use client";
import type { KeyboardEvent, ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { isSpecial } from "@/components/ui/Special";
import { txt } from "@/components/utils/txt";

export type Tab<V extends string> = { value: V; label: ReactNode; count?: number };

/** Pill-shaped tabs. Arrow keys move between them. Render the matching panel yourself below.
 *  `special`: true = every tab, or a list of tab values = just those.
 *  `shape`: `pills` (default) = separate pills · `bar` = one rounded bar with a filled pill on the open tab
 *  (v1's Topics / Programming / Mocks switcher) · `underline` = plain words on a line, the open one underlined in
 *  the accent colour (v1's Manage pack sections) · `side` = a column of rows for a sidebar, the open one on a soft
 *  fill (Settings; put an icon in the label); up / down arrows move, and on narrow screens it wraps into a row. `special` is ignored in
 *  a bar, in underline and in side. */
export function Tabs<V extends string>({
  label,
  tabs,
  value,
  onChange,
  special,
  shape = "pills",
}: {
  label: string;
  tabs: Tab<V>[];
  value: V;
  onChange: (v: V) => void;
  special?: boolean | readonly V[];
  shape?: "pills" | "bar" | "underline" | "side";
}) {
  const bar = shape === "bar";
  const line = shape === "underline";
  const side = shape === "side";
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = tabs.findIndex((t) => t.value === value);
    onChange(tabs[(i + step + tabs.length) % tabs.length].value);
  };
  return (
    <div
      className={cx(
        side
          ? "flex flex-col gap-1 max-[560px]:flex-row max-[560px]:flex-wrap"
          : bar
            ? "glass-tab inline-flex gap-1 rounded-full border border-line p-1"
            : line
              ? "flex flex-wrap gap-1.5 border-b-[1.5px] border-line"
              : "flex flex-wrap gap-1.5",
      )}
      aria-orientation={side ? "vertical" : undefined}
      role="tablist"
      aria-label={label}
      onKeyDown={onKey}
    >
      {tabs.map((t) => {
        const on = t.value === value;
        const sp = !bar && !line && !side && isSpecial(special, t.value);
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.value)}
            className={cx(
              "inline-flex cursor-pointer items-center gap-2 font-body",
              side
                ? cx(
                    "gap-3 rounded-lg px-3 py-2 text-left text-[0.95rem] font-semibold [&_svg]:size-[18px] [&_svg]:shrink-0",
                    on ? "bg-line/70 text-ink" : "text-ink-2 hover:bg-line/35 hover:text-ink",
                  )
                : line
                  ? "-mb-[1.5px] border-b-[3px] px-3.5 py-[9px] font-semibold"
                  : "rounded-full font-bold",
              !side &&
                (bar ? "px-[18px] py-[7px] text-[0.92rem]" : !line && "border-[1.5px] px-4 py-[7px] text-[0.9rem]"),
              side
                ? ""
                : line
                  ? on
                    ? "border-accent text-accent"
                    : "border-transparent text-gray hover:text-ink"
                  : on
                    ? sp
                      ? "special-fill animate-flow"
                      : bar
                        ? "bg-accent text-on-accent"
                        : "border-accent bg-accent text-on-accent"
                    : sp
                      ? "special-border animate-flow-border text-ink"
                      : bar
                        ? "text-ink-2 hover:text-ink hover:bg-sheet-2/40"
                        : "glass-tile border border-line text-ink hover:border-ink",
            )}
          >
            {txt(t.label)}
            {t.count !== undefined && (
              <span
                className={cx(
                  "rounded-full px-[7px] py-px text-xs",
                  line || side
                    ? on
                      ? "bg-accent-soft text-accent"
                      : "bg-sheet-2 text-gray"
                    : on
                      ? sp
                        ? "bg-white/22 text-white"
                        : "bg-on-accent/20 text-on-accent"
                      : bar
                        ? "bg-sheet text-gray"
                        : "bg-sheet-2 text-gray",
                )}
              >
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
