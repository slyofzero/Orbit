"use client";
import { RatingDot, type Rating } from "@/components/books/RatingDot";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

/** One topic row on the open book's contents page: RatingDot, name, dotted leader on the last line, and count. */
export function TopicLine({
  rating,
  ratingLabel,
  name,
  count,
  current = false,
  dimmed = false,
  onClick,
  className,
}: {
  rating: Rating;
  ratingLabel: string;
  name: string;
  count: string;
  current?: boolean;
  dimmed?: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={current}
      onClick={onClick}
      className={cx(
        "group grid w-full min-h-[46px] cursor-pointer grid-cols-[14px_minmax(0,1fr)_auto] items-end gap-x-2.5 rounded-[3px] px-0.5 py-2 text-left font-body transition-[color,opacity] duration-100 focus-visible:outline-none",
        current ? "text-accent" : "text-ink",
        dimmed && "opacity-55",
        className,
      )}
    >
      <RatingDot rating={rating} label={ratingLabel} className="mb-[3px]" />
      <span className="relative min-w-0 leading-[1.35]">
        <span
          className={cx(
            "relative z-1 bg-sheet pr-1.5 font-display text-base transition-[text-decoration-color] group-hover:underline group-hover:underline-offset-4 group-focus-visible:underline group-focus-visible:underline-offset-4",
            current
              ? "bg-[linear-gradient(transparent_52%,color-mix(in_srgb,var(--book-glow)_55%,transparent)_52%_92%,transparent_92%),linear-gradient(var(--book-paper),var(--book-paper))] font-semibold text-accent"
              : "font-medium",
          )}
        >
          {txt(name)}
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-[0.28em] left-0 border-b-2 border-dotted border-gray/55"
        />
      </span>
      <span
        className={cx(
          "shrink-0 whitespace-nowrap pb-px text-sm leading-[1.35]",
          current ? "font-medium text-accent" : "text-gray",
        )}
      >
        {txt(count)}
      </span>
    </button>
  );
}
