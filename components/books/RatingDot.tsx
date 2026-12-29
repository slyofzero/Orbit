"use client";
import { cx } from "@/components/utils/cx";

export type Rating = "know" | "shaky" | "no_idea";

const RATING_CLASS: Record<Rating, string> = {
  know: "border-book-leaf bg-book-leaf",
  shaky: "border-book-glow bg-[linear-gradient(90deg,var(--book-glow)_50%,transparent_50%)]",
  no_idea: "border-book-red bg-transparent",
};

/** 14px rating dot: know = full green, shaky = half amber, no_idea = empty red circle. */
export function RatingDot({ rating, label, className }: { rating: Rating; label: string; className?: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cx("inline-block size-[14px] shrink-0 rounded-full border-2", RATING_CLASS[rating], className)}
    />
  );
}
