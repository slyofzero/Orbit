"use client";
// The street of stalls on the Hub. The front page has one stall per kind with a few shelves each; a kind has one stall per
// source; a search puts everything it found on one stall.

import { useLayoutEffect, useRef, useState } from "react";
import { HubStall, StallGood } from "@/components/hub/HubStall";
import type { HubEntry } from "@/lib/hub";
import { HUB_STALLS, stallOf, type HubStallKey } from "@/lib/hubShelves";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

const KEYS = Object.keys(HUB_STALLS) as HubStallKey[];
const HALF: readonly HubStallKey[] = ["plan", "programming"];
const MANY_STALLS = 8;
const OTHER = "Other";

/** How many goods fit beside each other on a stall, as its CSS grid places them. */
function useColumns() {
  const street = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1180);
  useLayoutEffect(() => {
    const el = street.current;
    if (!el) return;
    const read = () => setWidth(el.offsetWidth);
    read();
    const watcher = new ResizeObserver(read);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, []);
  const columns = (half: boolean) => {
    if (typeof window !== "undefined" && window.innerWidth <= 700) return 2;
    const room = half && window.innerWidth > 960 ? (width - 30) / 2 : width;
    return Math.max(2, Math.floor((room - 20) / (half ? 150 : 168)));
  };
  return { street, columns };
}

export function HubStreet({
  items,
  kind,
  searching,
  lookOf,
  have,
  busy,
  onKind,
  onOpen,
  onAdd,
}: {
  items: HubEntry[];
  kind: HubStallKey | "all";
  searching: boolean;
  lookOf: (entry: HubEntry) => number;
  have: (entry: HubEntry) => boolean;
  /** The file being added. */
  busy: string | null;
  onKind: (kind: HubStallKey) => void;
  onOpen: (entry: HubEntry) => void;
  onAdd: (entry: HubEntry) => void;
}) {
  const { street, columns } = useColumns();
  const [more, setMore] = useState<ReadonlySet<string>>(new Set());
  const [stall, setStall] = useState("");
  const row = columns(false);

  const goods = (list: HubEntry[]) =>
    list.map((entry) => (
      <StallGood
        key={entry.file}
        entry={entry}
        look={lookOf(entry)}
        have={have(entry)}
        loading={busy === entry.file}
        disabled={busy !== null}
        onOpen={() => onOpen(entry)}
        onAdd={() => onAdd(entry)}
      />
    ));

  /** A stall that opens up in place. */
  const opening = (key: string, title: string, stallKind: HubStallKey, list: HubEntry[], cap: number, cat: boolean) => {
    const shown = more.has(key) ? list : list.slice(0, cap);
    const hidden = list.length - shown.length;
    return (
      <HubStall
        key={key}
        title={title}
        kind={stallKind}
        cat={cat}
        counter={
          hidden > 0
            ? { label: `Show ${hidden} more`, onClick: () => setMore((was) => new Set([...was, key])) }
            : undefined
        }
      >
        {goods(shown)}
      </HubStall>
    );
  };

  let stalls: React.ReactNode;
  let sources: { name: string; count: number }[] = [];
  let open = "";
  if (searching) {
    stalls = opening("found", `${items.length} found`, kind === "all" ? "bank" : kind, items, row * 3, true);
  } else if (kind === "all") {
    const shown = KEYS.map((key) => ({ key, list: items.filter((entry) => stallOf(entry) === key) })).filter(
      ({ list }) => list.length > 0,
    );
    // two narrow stalls stand beside each other; one alone takes the whole street
    const pair = shown.filter(({ key }) => HALF.includes(key)).length === HALF.length;
    stalls = shown.map(({ key, list }, index) => {
      const half = pair && HALF.includes(key);
      const cap = columns(half) * (key === "bank" ? 2 : 1);
      // what you don't have yet comes first
      const sorted = [...list].sort((a, b) => Number(have(a)) - Number(have(b)));
      return (
        <HubStall
          key={key}
          title={HUB_STALLS[key]}
          kind={key}
          half={half}
          cat={index === 0}
          counter={
            list.length > cap
              ? { label: `See all ${list.length} ${HUB_STALLS[key].toLowerCase()}`, onClick: () => onKind(key) }
              : undefined
          }
        >
          {goods(sorted.slice(0, cap))}
        </HubStall>
      );
    });
  } else {
    const groups = new Map<string, HubEntry[]>();
    for (const entry of items) {
      const name = entry.group ?? OTHER;
      groups.set(name, [...(groups.get(name) ?? []), entry]);
    }
    sources = [...groups].map(([name, list]) => ({ name, count: list.length }));
    open = groups.has(stall) ? stall : "";
    const cap = open || groups.size === 1 ? Infinity : row * (groups.size > MANY_STALLS ? 1 : 2);
    stalls = [...groups]
      .filter(([name]) => !open || name === open)
      .map(([name, list], index) => opening(`${kind}:${name}`, name, kind, list, cap, index === 0));
  }

  return (
    <div ref={street} className="min-w-0">
      {sources.length > 1 && (
        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Stalls">
          {[{ name: "", count: items.length }, ...sources].map(({ name, count }) => (
            <button
              key={name}
              type="button"
              aria-pressed={open === name}
              onClick={() => setStall(name)}
              className={cx(
                "min-h-11 cursor-pointer rounded-[9px] px-[15px] py-1.5 font-medium shadow-[0_3px_0_#0003] transition-[translate] hover:-translate-y-0.5 focus-visible:-translate-y-0.5 focus-visible:outline-none",
                open === name ? "bg-[#ffc670] text-book-ink" : "bg-sheet text-ink",
              )}
            >
              {txt(name || "All stalls")} <span className={open === name ? "" : "text-gray"}>{count}</span>
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-12 gap-x-[30px] gap-y-14 pt-[88px] max-[700px]:gap-x-0">{stalls}</div>
    </div>
  );
}
