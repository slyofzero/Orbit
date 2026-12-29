"use client";
// The ground below the Routine hills: the page the open step is written on. Every child marked `data-land` starts a
// new hill, drawn behind the words with small village things at the edges (lib/routineLand.ts). Drawn again whenever
// the text changes height or the theme changes.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTheme } from "@/lib/global";
import { landMarkup, meadowMarkup } from "@/lib/routineLand";

/** Side margins and widest line of the Routine page, shared by its header and its ground. */
export const ROUTINE_COLUMN =
  "mx-auto w-full [--gut:clamp(24px,7vw,120px)] max-[899px]:[--gut:18px] max-w-[calc(1180px+2*var(--gut))] px-[var(--gut)]";

/** The page runs down to the very bottom of the window, under the menu. */
export const ROUTINE_PAGE =
  "sky-ink -mb-[calc(88px+env(safe-area-inset-bottom,0px))] flex min-h-[calc(100dvh-36px)] w-full flex-col";

export function RoutineGround({
  quest = 0,
  step = 0,
  stove = true,
  children,
}: {
  quest?: number;
  step?: number;
  stove?: boolean;
  children: ReactNode;
}) {
  const ground = useRef<HTMLDivElement>(null);
  const meadow = useRef<HTMLDivElement>(null);
  const { isDark } = useTheme();
  const [land, setLand] = useState({ width: 0, height: 0, markup: "", meadowHeight: 0, meadow: "" });

  useEffect(() => {
    const el = ground.current;
    if (!el) return;
    const draw = () => {
      const box = el.getBoundingClientRect();
      // the page may be moving or scaled while it travels in: measure in the page's own pixels
      const scale = box.width / (el.offsetWidth || 1) || 1;
      const width = el.clientWidth;
      const height = el.offsetHeight;
      const column = el.querySelector<HTMLElement>("[data-land-column]");
      if (!column || !width || !height) return;
      const gutter = parseFloat(getComputedStyle(column).paddingLeft) + Math.max(0, (width - column.offsetWidth) / 2);
      const tops = [...column.querySelectorAll<HTMLElement>("[data-land]")].map(
        (part) => (part.getBoundingClientRect().top - box.top) / scale - Number(part.dataset.land || 0),
      );
      const meadowHeight = meadow.current?.clientHeight ?? 0;
      setLand({
        width,
        height,
        markup: landMarkup({ width, height, gutter, tops, quest, step, stove, night: isDark }),
        meadowHeight,
        meadow: meadowMarkup(width, meadowHeight),
      });
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(el);
    el.querySelectorAll("[data-land]").forEach((part) => observer.observe(part));
    return () => observer.disconnect();
  }, [quest, step, stove, isDark]);

  return (
    <div ref={ground} className="relative -mt-px flex flex-1 flex-col bg-(--land-earth)">
      {children}
      <svg
        aria-hidden="true"
        width={land.width}
        height={land.height}
        className="pointer-events-none absolute inset-0 overflow-hidden"
        dangerouslySetInnerHTML={{ __html: land.markup }}
      />
      <div
        ref={meadow}
        aria-hidden="true"
        className="pointer-events-none relative z-[1] mt-[34px] h-[138px] flex-none max-[899px]:h-[104px]"
      >
        <svg
          width={land.width}
          height={land.meadowHeight}
          className="block overflow-visible"
          dangerouslySetInnerHTML={{ __html: land.meadow }}
        />
      </div>
    </div>
  );
}
