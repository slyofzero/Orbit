"use client";
// The slim bar that stays at the top of the Routine page once its hills have scrolled away: the step before, the
// open step, the step after.

import { useEffect, useRef, useState } from "react";
import { IconChevronLeft, IconChevronRight } from "@/components/icons";
import { IconButton } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import type { FlatRoutineStep } from "@/lib/routineView";

export function RoutineBar({
  steps,
  at,
  onOpen,
}: {
  steps: FlatRoutineStep[];
  at: number;
  onOpen: (questId: string, stepIndex: number) => void;
}) {
  const mark = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    // the mark sits right under the hills
    const look = () => setShown((mark.current?.getBoundingClientRect().top ?? 999) < (innerWidth < 900 ? 175 : 150));
    look();
    window.addEventListener("scroll", look, { passive: true });
    window.addEventListener("resize", look);
    return () => {
      window.removeEventListener("scroll", look);
      window.removeEventListener("resize", look);
    };
  }, []);

  const hop = (to: FlatRoutineStep | undefined, word: string, icon: React.ReactNode) => (
    <IconButton
      label={`${word} step${to ? `: ${to.title}` : ""}`}
      disabled={!to}
      onClick={() => to && onOpen(to.questId, to.stepIndex)}
      className="size-10! rounded-[11px]! bg-wood-light/25! text-cream! shadow-[inset_0_-2px_0_rgba(0,0,0,0.22)]! transition-colors hover:bg-glow! hover:text-book-ink! focus-visible:bg-glow! focus-visible:text-book-ink! disabled:opacity-30! disabled:hover:bg-wood-light/25! disabled:hover:text-cream!"
    >
      {icon}
    </IconButton>
  );

  const pct = steps.length > 0 ? ((at + 1) / steps.length) * 100 : 0;

  return (
    <>
      <div ref={mark} aria-hidden="true" />
      <div
        inert={!shown}
        className={cx(
          "pointer-events-none sticky top-0 z-[5] -mb-[84px] flex h-[84px] flex-none items-center justify-center px-3 transition-[opacity,transform] duration-200 max-[899px]:-mb-[122px] max-[899px]:h-[122px] max-[899px]:items-end max-[899px]:pb-2",
          shown ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0",
        )}
      >
        <div
          className={cx(
            "relative grid w-full max-w-[540px] grid-cols-[40px_minmax(0,1fr)_40px] items-center gap-2.5 overflow-hidden rounded-[16px] border-2 border-wood-light/45 bg-wood-dark px-2 py-2 text-center shadow-[0_5px_0_color-mix(in_srgb,var(--wood-dark)_65%,black),0_12px_26px_rgba(0,0,0,0.34)]",
            shown ? "pointer-events-auto" : "pointer-events-none",
          )}
        >
          {hop(steps[at - 1], "Previous", <IconChevronLeft />)}
          <div className="flex min-w-0 flex-col items-center justify-center gap-0.5 font-body">
            <div className="flex max-w-full items-center gap-2">
              <span className="shrink-0 rounded-full bg-glow px-2 py-[2px] font-display text-xs leading-none font-bold text-book-ink tabular-nums">
                {`${at + 1} / ${steps.length}`}
              </span>
              <span className="truncate font-display text-[15px] leading-tight font-semibold text-cream">
                {txt(steps[at]?.title)}
              </span>
            </div>
          </div>
          {hop(steps[at + 1], "Next", <IconChevronRight />)}
          {/* Tiny progress track etched along the bottom of the wooden bar */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-black/25">
            <div className="h-full bg-glow transition-[width] duration-300" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>
    </>
  );
}
