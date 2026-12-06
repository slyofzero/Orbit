"use client";
// The Orbit wordmark: "◯rbit", where the O is one of the logo marks (O_MARKS). Which mark is shared by
// every OrbitLogo and the favicon (`logoAtom`, lib/global/logo.ts); LogoClock (root layout) picks a random
// one on load and changes it every 10 to 25 minutes. A change fades and turns into the new mark.
//
// How the O sits: a zero-height slot on the baseline, as wide as the current mark (the width eases from
// one mark to the next, so "rbit" glides instead of jumping). Every mark is stacked in the slot, raised so
// its middle is `asOMiddle` em above the baseline (default 0.36: the middle of the capitals), as in the
// "As the O" card on /dev/logos; only the current one is shown. Before LogoClock picks, none is.
// The marks are drawn in the browser only, not in the server's HTML: none shows there anyway, and their gradient
// ids (useId) can differ from the server's in dev (a Next.js dev-mode race), which logs a hydration error.
import { useLayoutEffect, useRef, useState } from "react";
import { O_MARKS } from "@/components/brand";
import { useLogo } from "@/lib/global";
import { nextLogo } from "@/lib/logoCycle";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export function OrbitLogo({
  font = 20,
  shuffle = false,
  className,
}: {
  /** font size in px; each mark is sized from it */
  font?: number;
  /** a click also changes the O (and the favicon) to another random mark, and restarts the 10 to 25 minutes.
   *  The click still goes through, so a link round the logo still opens. */
  shuffle?: boolean;
  className?: string;
}) {
  const { logo, setLogo } = useLogo();
  const [widths, setWidths] = useState<number[]>([]);
  const [mounted, setMounted] = useState(false);
  const marks = useRef<(HTMLSpanElement | null)[]>([]);

  useLayoutEffect(() => setMounted(true), []);
  useLayoutEffect(() => {
    if (mounted) setWidths(marks.current.map((el) => el?.offsetWidth ?? 0));
  }, [font, mounted]);

  const size = (asO = 1) => Math.round(font * asO);
  const shown = logo ?? 0;
  const width = widths[shown] || size(O_MARKS[shown].asO);

  return (
    <span
      role="img"
      aria-label="Orbit"
      className={cx("inline-block font-display leading-none font-extrabold tracking-[-0.02em]", className)}
      style={{ fontSize: font }}
      onClick={shuffle ? () => setLogo((l) => nextLogo(l ?? 0, O_MARKS.length, Math.random())) : undefined}
    >
      <span
        aria-hidden="true"
        className="relative inline-block h-0 transition-[width] duration-700 ease-in-out"
        style={{ width }}
      >
        {(mounted ? O_MARKS : []).map((mark, i) => {
          const { Mark } = mark;
          const m = size(mark.asO);
          return (
            <span
              key={mark.key}
              ref={(el) => {
                marks.current[i] = el;
              }}
              className={cx(
                "absolute left-1/2 flex transition-[opacity,scale,rotate] duration-700 ease-in-out",
                i === logo ? "scale-100 rotate-0 opacity-100" : "scale-60 -rotate-30 opacity-0",
              )}
              style={{ bottom: Math.round(font * (mark.asOMiddle ?? 0.36) - m / 2), translate: "-50% 0" }}
            >
              <Mark bare size={m} />
            </span>
          );
        })}
      </span>
      <span aria-hidden="true">{txt("rbit")}</span>
    </span>
  );
}
