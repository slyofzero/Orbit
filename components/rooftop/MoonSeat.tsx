"use client";
import { useCallback, useLayoutEffect, useRef, type ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { stage } from "@/lib/rooftopStage";

/** A round marker that attracts the rooftop moon/sun behind it while mounted. */
export function MoonSeat({ className, children }: { className?: string; children?: ReactNode }) {
  const seatRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = seatRef.current;
    if (!element) return;
    stage.setSeat(element);
    return () => stage.setSeat(null, element);
  }, []);

  return (
    <div ref={seatRef} className={cx("aspect-square rounded-full", className)}>
      {children}
    </div>
  );
}

/** Ref callback marking the content element whose bottom controls the Today rooftop wall scroll. */
export function useGround() {
  return useCallback((element: HTMLElement | null) => {
    stage.setGround(element);
  }, []);
}
