"use client";
// A rope from one edge of the window to the other, sagging once, with a row of things hanging from it. Each thing
// starts as far down as the rope is there. Under 900px the row is one column and every item has its own short rope.

import { Children, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { cx } from "@/components/utils/cx";

const PHONE = 900;

/** The window's width, kept up to date. */
export function useWindowWidth(): number {
  const [width, setWidth] = useState(() => (typeof window === "undefined" ? 1440 : window.innerWidth));
  useEffect(() => {
    const read = () => setWidth(window.innerWidth);
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return width;
}

/** How far down the rope is at column `index` of `count` on a SkyPage (1180px wide at most). */
export function ropeDrop(index: number, count: number, windowWidth: number, dip = 40): number {
  const gutter = Math.max(24, Math.min(120, windowWidth * 0.07));
  const row = Math.min(1180, windowWidth - 2 * gutter);
  const x = ((index + 0.5) / count - 0.5) * row;
  const u = (x + windowWidth / 2 + 130) / (windowWidth + 260);
  return Math.round(4 * u * (1 - u) * dip * 10) / 10;
}

export function RopeRow({
  columns,
  gap = 20,
  children,
  className,
}: {
  columns: number;
  gap?: number;
  children: ReactNode;
  className?: string;
}) {
  const width = useWindowWidth();
  const phone = width < PHONE;
  return (
    <ol
      className={cx(
        "relative m-0 grid list-none items-start p-0 pt-4 min-[900px]:pt-[13px]",
        phone ? "grid-cols-[minmax(0,1fr)]" : "",
        className,
      )}
      style={
        phone
          ? { gap: 34 }
          : ({ gap, gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } satisfies CSSProperties)
      }
    >
      {!phone && (
        <svg
          viewBox="0 0 1000 40"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-1/2 z-[1] -ml-[calc(50vw+130px)] h-10 w-[calc(100vw+260px)] overflow-visible"
        >
          <path
            d="M0 0Q500 80 1000 0"
            fill="none"
            stroke="var(--rope)"
            strokeWidth="3"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
      {Children.toArray(children).map((child, index) => (
        <li
          key={index}
          className="relative min-w-0"
          style={phone ? undefined : { marginTop: ropeDrop(index % columns, columns, width) }}
        >
          {phone && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-4 -right-[60vw] -left-[60vw] z-[1] h-4 rounded-[0_0_50%_50%/0_0_100%_100%] border-b-[3px] border-(--rope)"
            />
          )}
          {child}
        </li>
      ))}
    </ol>
  );
}

/** The red clothes peg over the top middle of a hanging card (the card must be `relative`). */
export function Peg() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute -top-[13px] left-1/2 z-[2] -ml-1.5 h-[30px] w-3 rounded-[3px] bg-brick bg-[linear-gradient(transparent_9px,rgba(0,0,0,0.2)_9px_12px,transparent_12px)]"
    />
  );
}
