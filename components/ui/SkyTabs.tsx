"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import type { Tab } from "@/components/ui/Tabs";

/** `Tabs shape="sky"`: plain words straight on the sky, with one accent line that slides to the open one. */
export function SkyTabs<V extends string>({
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
  const row = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState<{ x: number; width: number } | null>(null);

  // measured again when a label, a count or the fonts change its width
  useLayoutEffect(() => {
    const measure = () => {
      const open = row.current?.querySelector<HTMLElement>("[aria-selected=true]");
      if (open) setLine({ x: open.offsetLeft, width: open.offsetWidth });
    };
    measure();
    const watch = new ResizeObserver(measure);
    for (const tab of row.current?.querySelectorAll("[role=tab]") ?? []) watch.observe(tab);
    return () => watch.disconnect();
  }, [value, tabs.length]);

  return (
    <div
      ref={row}
      role="tablist"
      aria-label={label}
      className="relative flex gap-x-[26px] overflow-x-auto [scrollbar-width:none] max-[899px]:gap-x-5 max-[480px]:gap-x-[13px] [&::-webkit-scrollbar]:hidden"
    >
      {tabs.map((tab) => {
        const open = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={open}
            onClick={() => onChange(tab.value)}
            className={cx(
              "inline-flex min-h-11 flex-none cursor-pointer items-center gap-2 py-1 font-body text-base font-medium whitespace-nowrap transition-colors duration-200 focus-visible:outline-none max-[480px]:gap-[5px]",
              open ? "text-on-sky" : "text-on-sky-2 hover:text-on-sky focus-visible:text-on-sky",
            )}
          >
            {txt(tab.label)}
            {tab.count !== undefined && (
              <span
                className={cx(
                  "grid h-6 min-w-6 place-items-center rounded-xl px-[7px] text-sm leading-none font-semibold tabular-nums max-[480px]:h-5 max-[480px]:min-w-5 max-[480px]:px-[5px]",
                  tab.waiting ? "bg-brick-dark text-cream" : "bg-accent/18 text-accent",
                )}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
      {line && (
        <span
          aria-hidden="true"
          className="absolute bottom-0.5 left-0 h-[3px] origin-left rounded-full bg-accent transition-[transform,width] duration-400 ease-[cubic-bezier(.65,0,.35,1)] motion-reduce:transition-none"
          style={{ width: line.width, transform: `translateX(${line.x}px)` }}
        />
      )}
    </div>
  );
}
