"use client";
import type { MouseEvent, Ref } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import type { BookColour } from "@/lib/books";

export const BOOK_COLOUR_VAR: Record<BookColour, string> = {
  brick: "var(--brick)",
  pond: "var(--pond)",
  "leaf-dark": "var(--leaf-dark)",
  plum: "var(--plum)",
  indigo: "var(--indigo)",
  wood: "var(--wood)",
};

/** One book spine standing on a shelf. Rises 12px on hover or keyboard focus. */
export function Book({
  name,
  colour,
  height,
  onClick,
  open = false,
  className,
  buttonRef,
}: {
  name: string;
  colour: BookColour;
  height: number;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  open?: boolean;
  className?: string;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  const clampedHeight = Math.max(0.45, Math.min(1, Number.isFinite(height) ? height : 0.8));

  // tall enough for its longest word, which must never break in the middle
  const longest = Math.max(...name.split(/\s+/).map((word) => word.length));

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      tabIndex={open ? -1 : undefined}
      aria-hidden={open || undefined}
      aria-label={name}
      style={{
        backgroundColor: BOOK_COLOUR_VAR[colour],
        height: `calc(${clampedHeight} * var(--bk-max-h, 255px))`,
        minHeight: `min(var(--bk-max-h, 255px), calc(${longest} * var(--bk-letter) + var(--bk-ends)))`,
      }}
      className={cx(
        "[--bk-ends:62px] [--bk-letter:13px] max-[899px]:[--bk-ends:40px] max-[899px]:[--bk-letter:11px]",
        "relative flex flex-[0_1_92px] min-w-0 cursor-pointer items-center justify-center rounded-t-[6px] text-cream",
        "shadow-[inset_9px_0_0_#ffffff26,inset_-7px_0_0_#0000002e]",
        "transition-transform duration-200 ease-out",
        "before:pointer-events-none before:absolute before:inset-x-0 before:top-[22px] before:h-[5px] before:bg-[#ffeccb8c] max-[899px]:before:top-[11px]",
        "after:pointer-events-none after:absolute after:inset-x-0 after:bottom-[22px] after:h-[5px] after:bg-[#ffeccb8c] max-[899px]:after:bottom-[11px]",
        "hover:-translate-y-3 focus-visible:-translate-y-3 focus-visible:outline-none",
        open && "pointer-events-none opacity-0",
        className,
      )}
    >
      <span
        className={cx(
          "rotate-180 overflow-hidden px-1 text-center font-display text-[20px] font-semibold leading-[1.15] break-words [writing-mode:vertical-rl] [text-wrap:balance]",
          "max-h-[calc(100%-58px)] max-w-[calc(2*1.15em+0.75rem)] max-[899px]:max-h-[calc(100%-36px)] max-[899px]:text-base",
        )}
      >
        {txt(name)}
      </span>
    </button>
  );
}
