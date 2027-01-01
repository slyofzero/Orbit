"use client";
// One stall of the Hub's bazaar: a striped awning with its sign, wooden shelves of goods (HubGood) and, when there is
// more than fits, a counter that shows the rest. Looks: styles/animations/bazaar.css.

import type { CSSProperties, ReactNode } from "react";
import { HubGood } from "@/components/hub/HubGood";
import { Cat } from "@/components/rooftop/Cat";
import { Button, Spinner } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { hubCount, type HubEntry } from "@/lib/hub";
import type { HubStallKey } from "@/lib/hubShelves";

const AWNING: Record<HubStallKey, string> = {
  bank: "#c9482f",
  plan: "#2f6a88",
  mock: "#7b4569",
  programming: "#3b6b52",
};

export function HubStall({
  title,
  kind,
  half = false,
  cat = false,
  counter,
  children,
}: {
  title: string;
  kind: HubStallKey;
  /** Half the street wide, on wide screens. */
  half?: boolean;
  /** Orbit's cat sits on the awning. */
  cat?: boolean;
  counter?: { label: string; onClick: () => void };
  children: ReactNode;
}) {
  return (
    <section
      style={{ "--bazaar-awning": AWNING[kind] } as CSSProperties}
      className={cx("relative col-span-12 min-w-0", half && "min-[961px]:col-span-6")}
    >
      <div className="bazaar-awning relative z-2 -mx-3 h-16 max-[700px]:-mx-1.5">
        <i aria-hidden="true" className="absolute inset-0" />
        <h2 className="absolute -top-[22px] left-[26px] z-3 max-w-[calc(100%-130px)] -rotate-[1.2deg] truncate rounded-lg bg-[#6b4035] px-5 pt-[9px] pb-[7px] font-display text-[22px] leading-tight font-semibold text-(--today-line) shadow-[0_4px_0_#0005,inset_0_0_0_2px_#dd9c68] max-[700px]:left-3.5 max-[700px]:text-[20px]">
          {txt(title)}
        </h2>
        {cat && (
          <svg
            viewBox="-50 -122 140 124"
            aria-hidden="true"
            className="absolute right-[54px] bottom-[calc(100%+2px)] w-[84px] max-[700px]:right-4 max-[700px]:w-[66px]"
          >
            <Cat />
          </svg>
        )}
      </div>
      <div
        className={cx(
          "bazaar-goods grid max-[700px]:grid-cols-2",
          half
            ? "min-[701px]:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]"
            : "min-[701px]:grid-cols-[repeat(auto-fill,minmax(168px,1fr))]",
          counter ? "" : "rounded-b-[10px] shadow-[0_8px_0_#0003]",
        )}
      >
        {children}
      </div>
      {counter && (
        <button
          type="button"
          onClick={counter.onClick}
          className="relative block min-h-[50px] w-full cursor-pointer rounded-b-[10px] bg-[#8d5236] text-center font-semibold text-(--today-line) shadow-[0_8px_0_#0003,inset_0_4px_0_#dd9c68] hover:bg-[#a5623f] focus-visible:bg-[#a5623f] focus-visible:outline-none"
        >
          {txt(counter.label)}
        </button>
      )}
    </section>
  );
}

/** One item on a shelf: a press on the good shows its bill (HubDetails). */
export function StallGood({
  entry,
  look,
  have,
  loading,
  disabled,
  onOpen,
  onAdd,
}: {
  entry: HubEntry;
  look: number;
  have: boolean;
  loading: boolean;
  disabled: boolean;
  onOpen: () => void;
  onAdd: () => void;
}) {
  const plan = entry.kind === "plan";
  return (
    <article className="grid min-w-0 grid-rows-[174px_15px_1fr] px-1.5 pb-2.5 text-center text-(--today-line)">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${entry.name}: see details`}
        className="group grid cursor-pointer place-items-end justify-center focus-visible:outline-none"
      >
        <HubGood
          entry={entry}
          look={look}
          className="h-[126px] w-[116px] origin-bottom transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3 group-focus-visible:scale-105 group-focus-visible:-rotate-3"
        />
      </button>
      <div className="row-start-3 flex min-w-0 flex-col items-center pt-[7px]">
        <span
          title={entry.name}
          className="line-clamp-2 max-w-full font-display text-[16px] leading-[1.18] font-semibold break-words"
        >
          {txt(entry.name)}
        </span>
        <span className="text-sm text-[#ecd3bd]">{txt(hubCount(entry))}</span>
        {have ? (
          <span className="mt-auto min-h-8 pt-1 text-sm">{plan ? "Your plan now" : "In your Orbit"}</span>
        ) : (
          <Button
            size="sm"
            disabled={disabled}
            onClick={onAdd}
            aria-label={`${plan ? "Use" : "Add"} ${entry.name}`}
            className="relative mt-auto min-h-8! rounded-[9px]! bg-transparent! px-5! py-0! font-semibold! text-(--today-line)! shadow-[inset_0_0_0_2px_#e9c9a4]! after:absolute after:-inset-1.5 hover:bg-(--today-line)! hover:text-book-ink! focus-visible:bg-(--today-line)! focus-visible:text-book-ink!"
          >
            {loading ? <Spinner /> : plan ? "Use" : "Add"}
          </Button>
        )}
      </div>
    </article>
  );
}
