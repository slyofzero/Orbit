"use client";
import type { ReactNode } from "react";
import { IconCheck } from "@/components/icons";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { moonOrbitPoint } from "@/lib/todayScene";

/** The dotted orbit, progress arc, little planet and count over Today's moon.
 *  Does not draw the moon disc itself unless `showDisc` is true (used in the demo). */
export function MoonCount({
  left,
  total,
  caption,
  showDisc = false,
  children,
  className,
}: {
  left: number;
  total: number;
  caption: string;
  showDisc?: boolean;
  children?: ReactNode;
  className?: string;
}) {
  const safeTotal = Math.max(0, total);
  const safeLeft = Math.max(0, Math.min(safeTotal, left));
  const done = Math.max(0, safeTotal - safeLeft);
  const orbit = moonOrbitPoint(done, safeTotal, 47, 50);
  const shownNumber = safeTotal > 0 ? (safeLeft > 0 ? safeLeft : safeTotal) : 0;

  return (
    <section className={cx("grid justify-items-center text-center", className)} aria-label={caption}>
      <div className="relative size-[258px] max-[1150px]:size-[236px] max-[900px]:size-[220px]">
        <svg viewBox="0 0 100 100" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
          <circle
            cx={50}
            cy={50}
            r={47}
            fill="none"
            stroke="var(--today-orbit-line)"
            strokeWidth={0.7}
            strokeDasharray="0.2 2.6"
            strokeLinecap="round"
          />
          {safeTotal > 0 && (
            <>
              <circle
                cx={50}
                cy={50}
                r={47}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeDasharray={`${orbit.dash} ${orbit.circumference}`}
                transform="rotate(-90 50 50)"
              />
              <g transform={`translate(${orbit.planetX} ${orbit.planetY})`}>
                <circle r={3.4} fill="var(--brick)" />
                <ellipse
                  rx={6}
                  ry={1.9}
                  transform="rotate(-22)"
                  fill="none"
                  stroke="var(--today-planet-ring)"
                  strokeWidth={1}
                />
              </g>
            </>
          )}
        </svg>

        <div
          className={cx(
            "absolute inset-[29px] grid place-items-center rounded-full max-[900px]:inset-[26px]",
            showDisc && "bg-glow shadow-[0_0_48px_var(--glow)]",
          )}
        >
          <div className="grid justify-items-center gap-0.5 leading-tight text-book-ink">
            {safeTotal > 0 &&
              (safeLeft === 0 ? (
                <IconCheck className="size-16 max-[900px]:size-12" />
              ) : (
                <strong className="font-display text-[84px] leading-[0.95] font-semibold tabular-nums max-[900px]:text-[68px]">
                  {shownNumber}
                </strong>
              ))}
            <span className="max-w-[140px] font-body text-base leading-tight font-semibold">{txt(caption)}</span>
          </div>
        </div>
      </div>

      {children && <div className="mt-2 grid justify-items-center gap-2">{children}</div>}
    </section>
  );
}
