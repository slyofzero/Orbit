// A small paper lantern date block: a big day number over a small weekday, with wood caps on top and bottom.
// `highlight` = the focus day (yellow tile); `strike` = a past day, crossed out.

import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export function DateTile({
  big,
  small,
  size = "md",
  highlight = false,
  strike = false,
  className,
}: {
  /** e.g. "21" */
  big: ReactNode;
  /** e.g. "Sat" */
  small?: ReactNode;
  size?: "sm" | "md";
  highlight?: boolean;
  strike?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "relative inline-flex shrink-0 flex-col items-center overflow-hidden rounded-[11px] leading-none before:absolute before:inset-x-2 before:top-0 before:h-[4px] before:rounded-b-[2px] before:bg-wood after:absolute after:inset-x-2 after:bottom-0 after:h-[4px] after:rounded-t-[2px] after:bg-wood",
        size === "sm" ? "min-w-[42px] px-1 py-2" : "min-w-[52px] px-1.5 py-2.5",
        highlight ? "bg-hi text-hero" : "bg-sheet-2 text-ink",
        className,
      )}
    >
      <b
        className={cx(
          "font-display font-semibold tabular-nums",
          size === "sm" ? "text-lg" : "text-xl",
          strike && "line-through decoration-[1.5px]",
        )}
      >
        {txt(big)}
      </b>
      {small && (
        <small className={cx("mt-[3px] text-sm font-medium", highlight ? "text-hero" : "text-gray")}>
          {txt(small)}
        </small>
      )}
    </span>
  );
}
