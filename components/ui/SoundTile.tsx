"use client";
// One sound row of the ambient sound library: a small coloured icon tile (or round play icon when no icon is passed),
// its name and one-line description, and Play / Stop on the right (fixed width so nothing jumps when one starts).

import type { ReactNode } from "react";
import { Spinner } from "@/components/ui/Button";
import { IconPauseFill, IconPlay } from "@/components/icons";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export type SoundTileTone = "indigo" | "pond" | "leaf" | "plum" | "brick" | "wood";

const TILE_TONE: Record<SoundTileTone, string> = {
  indigo: "bg-indigo text-cream",
  pond: "bg-pond text-cream",
  leaf: "bg-leaf text-cream",
  plum: "bg-plum text-cream",
  brick: "bg-brick text-cream",
  wood: "bg-wood text-cream",
};

/** One sound of a library: a click plays it, another stops it.
 *  Solid paper row look (no glass, no glow, no dashed line). `playing` highlights it and keeps its row height steady;
 *  `loading` shows a spinner until it can be heard. */
export function SoundTile({
  name,
  about,
  playing,
  loading = false,
  icon,
  tone = "indigo",
  action,
  onClick,
}: {
  name: string;
  about: string;
  playing: boolean;
  loading?: boolean;
  icon?: ReactNode;
  tone?: SoundTileTone;
  action?: ReactNode;
  onClick: () => void;
}) {
  return (
    <div
      className={cx(
        "group flex min-h-[52px] w-full items-center gap-2 rounded-[12px] bg-sheet-2 px-3 py-2 text-left font-body text-ink transition-colors duration-150 hover:bg-line",
        playing && "ring-2 ring-inset ring-accent/55",
      )}
    >
      <button
        type="button"
        aria-pressed={playing}
        onClick={onClick}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 border-0 bg-transparent p-0 text-left focus-visible:outline-none"
      >
        <span
          className={cx(
            "grid size-9 shrink-0 place-items-center transition-colors duration-150 [&_svg]:size-[18px]",
            icon
              ? cx("rounded-[10px]", playing ? "bg-accent text-on-accent" : TILE_TONE[tone])
              : cx("size-8 rounded-full [&_svg]:size-4", playing ? "bg-accent text-on-accent" : "bg-sheet text-ink"),
          )}
          aria-hidden="true"
        >
          {playing && loading ? <Spinner /> : icon ? icon : playing ? <IconPauseFill /> : <IconPlay />}
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span
            title={name}
            className={cx(
              "truncate text-sm leading-tight",
              playing ? "font-semibold text-accent" : "font-semibold text-ink",
            )}
          >
            {txt(name)}
          </span>
          <span title={about} className="truncate text-sm leading-snug text-gray">
            {txt(about)}
          </span>
        </span>
      </button>
      <div className="flex shrink-0 items-center gap-1">
        {action}
        <button
          type="button"
          aria-label={playing ? `Pause ${name}` : `Play ${name}`}
          onClick={onClick}
          className={cx(
            "grid size-7 shrink-0 cursor-pointer place-items-center rounded-[8px] border-0 bg-transparent transition-colors duration-150 hover:bg-sheet focus-visible:outline-none",
            playing ? "text-accent" : "text-gray hover:text-ink",
          )}
        >
          {playing && loading ? (
            <Spinner />
          ) : playing ? (
            <IconPauseFill className="size-3.5" />
          ) : (
            <IconPlay className="size-3.5" />
          )}
        </button>
      </div>
    </div>
  );
}
