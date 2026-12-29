"use client";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

/** Page turner along the bottom of an open book page: "Previous", "Page 1 of 2", "More topics". */
export function PageTurner({
  page,
  total,
  onPrev,
  onNext,
  prevLabel = "Previous",
  nextLabel = "More topics",
  statusLabel,
  className,
}: {
  page: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
  prevLabel?: string;
  nextLabel?: string;
  statusLabel?: string;
  className?: string;
}) {
  if (total <= 1) return null;
  const hasPrev = page > 1;
  const hasNext = page < total;
  const status = statusLabel ?? `Page ${page} of ${total}`;

  return (
    <div className={cx("flex min-h-[44px] flex-none items-center justify-between gap-2 text-sm text-gray", className)}>
      <button
        type="button"
        onClick={onPrev}
        disabled={!hasPrev}
        className={cx(
          "min-h-[44px] cursor-pointer px-1 font-semibold text-accent hover:underline hover:underline-offset-4 focus-visible:underline focus-visible:underline-offset-4 focus-visible:outline-none",
          !hasPrev && "pointer-events-none invisible",
        )}
      >
        {txt(prevLabel)}
      </button>
      <span aria-live="polite" className="text-center font-medium text-gray">
        {txt(status)}
      </span>
      <button
        type="button"
        onClick={onNext}
        disabled={!hasNext}
        className={cx(
          "min-h-[44px] cursor-pointer px-1 font-semibold text-accent hover:underline hover:underline-offset-4 focus-visible:underline focus-visible:underline-offset-4 focus-visible:outline-none",
          !hasNext && "pointer-events-none invisible",
        )}
      >
        {txt(nextLabel)}
      </button>
    </div>
  );
}
