import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

const KITE_INKS: readonly (readonly [string, string])[] = [
  ["#d4593a", "#f6b64b"],
  ["#3f7f9e", "#fff0d0"],
  ["#77496c", "#f3b26b"],
  ["#3b6a54", "#ffd98a"],
  ["#574a88", "#f0a37c"],
];

/** Torn ticket stub showing one past mock attempt with its kite badge and action buttons. */
export function AttemptStub({
  name,
  date,
  score,
  outOf = 100,
  time,
  status,
  delta,
  paletteIndex = 0,
  children,
  className,
}: {
  name?: string;
  date: string;
  score: number | null;
  outOf?: number;
  time?: string;
  status?: string;
  delta?: number | null;
  paletteIndex?: number;
  children?: ReactNode;
  className?: string;
}) {
  const isScored = score !== null && Number.isFinite(score);
  const safeOutOf = outOf > 0 ? outOf : 100;
  const [kiteMain, kiteTop] = isScored ? KITE_INKS[((paletteIndex % 5) + 5) % 5] : (["#8b8290", "#c9bfc4"] as const);

  const scoreLine = !isScored
    ? status
      ? `${status}, not scored`
      : "Not scored"
    : delta === undefined || delta === null
      ? `${score} of ${safeOutOf}, your first`
      : delta === 0
        ? `${score} of ${safeOutOf}, no change`
        : `${score} of ${safeOutOf}, ${delta > 0 ? "up" : "down"} ${Math.abs(delta)}`;

  return (
    <article
      className={cx(
        "rope-card relative grid min-h-[108px] min-w-0 grid-cols-[78px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-[8px] bg-sheet pr-3 text-ink sm:grid-cols-[86px_minmax(0,1fr)_auto] sm:gap-x-4",
        className,
      )}
    >
      <div className="relative flex h-full items-center justify-center border-r-2 border-dashed border-line py-1">
        <svg viewBox="-54 -56 108 134" className="h-[88px] w-[78px] sm:h-[92px] sm:w-[86px]" aria-hidden="true">
          <path d="M0-52L48 0L0 52L-48 0Z" fill={kiteMain} />
          <path d="M0-52L48 0H-48Z" fill={kiteTop} />
          <path d="M0-52V52M-48 0Q0-34 48 0" fill="none" stroke="#3a261f" strokeOpacity={0.45} strokeWidth={2} />
          <path d="M0 50L-15 74L0 66L15 74Z" fill={kiteTop} />
          {!isScored && <path d="M8-52L-4-26L10-8L-2 14" fill="none" stroke="#3a261f" strokeWidth={3} />}
          {isScored && (
            <>
              <circle r={27} fill="#fff8ea" />
              <text y={9} textAnchor="middle" fill="#3a261f" className="font-display text-[24px] font-semibold">
                {score}
              </text>
            </>
          )}
        </svg>
      </div>

      <div className="min-w-0 py-1 sm:py-2">
        {name && (
          <div className="font-display line-clamp-2 text-xl leading-[1.25] font-semibold text-ink">{txt(name)}</div>
        )}
        <div className="font-body text-sm leading-[1.35] text-gray">{txt(time ? `${date}, ${time}` : date)}</div>
        <div
          className={cx(
            "font-body text-sm leading-[1.35]",
            isScored ? "font-medium text-accent" : "font-normal text-gray",
          )}
        >
          {txt(scoreLine)}
        </div>
      </div>

      {children && <div className="flex flex-wrap items-center justify-end gap-2">{children}</div>}
    </article>
  );
}
