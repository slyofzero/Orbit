"use client";
import type { ReactNode } from "react";
import { SkyTabs } from "@/components/ui/SkyTabs";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

/** `icon` and `colour` are only for `shape="folder"`: the picture in the tab, and the colour of its tile and, while it is
 *  open, of the header behind the row. */
export type Tab<V extends string> = {
  value: V;
  label: ReactNode;
  count?: number;
  /** `shape="sky"`: the count is work that is waiting, so its badge is solid red. */
  waiting?: boolean;
  icon?: ReactNode;
  colour?: TabColour;
};
export type TabColour = "leaf" | "brick" | "pond" | "indigo" | "plum" | "wood";

const COLOUR: Record<TabColour, string> = {
  leaf: "bg-leaf-dark",
  brick: "bg-brick-dark",
  pond: "bg-pond",
  indigo: "bg-indigo",
  plum: "bg-plum",
  wood: "bg-wood",
};

/** Tabs: plain words on a line, the open one underlined in the accent colour; the row scrolls sideways when it doesn't fit.
 *  Arrow keys do NOT switch tabs (they stay with the page, e.g. ← / → between days); Tab reaches each. Render the
 *  matching panel yourself below. `shape="side"` = a column of rows for a sidebar, the open one on a soft fill (Settings;
 *  put an icon in the label); on narrow screens it wraps into a row. `shape="folder"` = paper tabs standing on a coloured
 *  header, for the top of a page or a big pop-up; the open tab colours the header. `shape="sky"` = words straight on the
 *  sky with a line that slides to the open one, for the top of a page. The other shapes, and `special`, are
 *  still accepted but all look the same. */
export function Tabs<V extends string>({
  label,
  tabs,
  value,
  onChange,
  shape = "pills",
}: {
  label: string;
  tabs: Tab<V>[];
  value: V;
  onChange: (v: V) => void;
  special?: boolean | readonly V[];
  shape?: "pills" | "bar" | "underline" | "side" | "folder" | "sky";
}) {
  if (shape === "folder") return <FolderTabs label={label} tabs={tabs} value={value} onChange={onChange} />;
  if (shape === "sky") return <SkyTabs label={label} tabs={tabs} value={value} onChange={onChange} />;
  const side = shape === "side";
  return (
    <div
      className={cx(
        side
          ? "flex flex-col gap-1 max-[560px]:flex-row max-[560px]:flex-wrap"
          : "flex max-w-full min-w-0 gap-1 overflow-x-auto border-b-2 border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
      )}
      aria-orientation={side ? "vertical" : undefined}
      role="tablist"
      aria-label={label}
    >
      {tabs.map((t) => {
        const on = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.value)}
            className={cx(
              "inline-flex cursor-pointer items-center gap-2 font-body focus-visible:outline-none",
              side
                ? cx(
                    "min-h-[42px] gap-3 rounded-[9px] px-3 py-2 text-left text-base [&_svg]:size-[18px] [&_svg]:shrink-0",
                    on
                      ? "bg-sheet-2 font-semibold text-ink"
                      : "font-medium text-ink-2 hover:bg-sheet-2 hover:text-ink focus-visible:bg-sheet-2 focus-visible:text-ink",
                  )
                : cx(
                    "min-h-[42px] rounded-t-[8px] px-4 py-2 text-sm whitespace-nowrap hover:bg-sheet-2 focus-visible:bg-sheet-2",
                    on
                      ? "font-semibold text-ink shadow-[inset_0_-4px_0_var(--accent)]"
                      : "font-medium text-ink-2 hover:text-ink focus-visible:text-ink",
                  ),
            )}
          >
            {txt(t.label)}
            {t.count !== undefined && (
              <span
                className={cx(
                  "rounded-[7px] px-[7px] py-px text-sm font-medium",
                  on ? "bg-accent text-on-accent" : "bg-sheet-2 text-gray",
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

function FolderTabs<V extends string>({
  label,
  tabs,
  value,
  onChange,
}: {
  label: string;
  tabs: Tab<V>[];
  value: V;
  onChange: (v: V) => void;
}) {
  const open = tabs.find((t) => t.value === value);
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cx(
        "flex gap-1.5 overflow-x-auto px-7 pt-1 transition-colors duration-300 [scrollbar-width:none] max-[900px]:px-2.5 max-[600px]:gap-1 [&::-webkit-scrollbar]:hidden",
        COLOUR[open?.colour ?? "leaf"],
      )}
    >
      {tabs.map((t) => {
        const on = t.value === value;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.value)}
            className={cx(
              "relative inline-flex min-h-[46px] flex-none cursor-pointer items-center gap-2 rounded-t-[11px] py-[5px] font-body text-base whitespace-nowrap focus-visible:outline-none max-[600px]:min-w-[52px] max-[600px]:flex-[1_0_auto] max-[600px]:flex-col max-[600px]:justify-center max-[600px]:gap-0.5 max-[600px]:px-1.5 max-[600px]:text-sm",
              t.icon ? "pr-4 pl-2" : "px-4",
              on
                ? "bg-sheet font-semibold text-ink"
                : "bg-white/15 font-medium text-cream hover:bg-white/25 focus-visible:bg-white/25",
            )}
          >
            {t.icon && (
              <span
                aria-hidden="true"
                className={cx(
                  "grid size-8 shrink-0 place-items-center rounded-[9px] text-cream [&_svg]:size-5",
                  COLOUR[t.colour ?? "leaf"],
                )}
              >
                {t.icon}
              </span>
            )}
            {txt(t.label)}
            {t.count !== undefined && (
              <span
                className={cx(
                  "grid h-[22px] min-w-[22px] place-items-center rounded-[11px] px-1.5 text-sm leading-none font-semibold tabular-nums",
                  !!t.icon && "max-[600px]:absolute max-[600px]:top-1 max-[600px]:left-[calc(50%+6px)]",
                  on ? "bg-accent text-on-accent" : "bg-white/20 text-cream",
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
