"use client";
import type { ReactNode } from "react";
import { IconPauseFill, IconPlay } from "@/components/icons";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export type CassetteColour =
  | "accent"
  | "brick"
  | "brick-dark"
  | "pond"
  | "plum"
  | "indigo"
  | "leaf"
  | "leaf-dark"
  | "wood"
  | "wood-light"
  | "wood-dark"
  | "glow"
  | "cat"
  | "chai"
  | "blue"
  | "green"
  | "red"
  | "amber";

const CASSETTE_COLOUR_MAP: Record<string, string> = {
  accent: "var(--accent)",
  brick: "var(--brick)",
  "brick-dark": "var(--brick-dark)",
  pond: "var(--pond)",
  plum: "var(--plum)",
  indigo: "var(--indigo)",
  leaf: "var(--leaf)",
  "leaf-dark": "var(--leaf-dark)",
  wood: "var(--wood)",
  "wood-light": "var(--wood-light)",
  "wood-dark": "var(--wood-dark)",
  glow: "var(--glow)",
  cat: "var(--cat)",
  chai: "var(--chai)",
  blue: "var(--blue)",
  green: "var(--green)",
  red: "var(--red)",
  amber: "var(--amber)",
};

function resolveCassetteColour(colour: string): string {
  return CASSETTE_COLOUR_MAP[colour] ?? "var(--brick)";
}

/** Row button showing a drawn cassette tape, its name and Play / Stop.
 *  While `playing` is true its two reels spin (transform only; paused under reduced-motion and [data-paused]). */
export function Cassette({
  name,
  meta,
  colour = "brick",
  playing = false,
  action,
  onToggle,
  className,
}: {
  name: string;
  meta?: string;
  colour?: CassetteColour | (string & {});
  playing?: boolean;
  action?: ReactNode;
  onToggle: () => void;
  className?: string;
}) {
  const fill = resolveCassetteColour(colour);

  return (
    <div
      className={cx(
        "flex min-h-[52px] w-full items-center gap-2 rounded-[12px] bg-sheet-2 px-3 py-2 text-left font-body transition-colors duration-150 hover:bg-line",
        playing ? "rt-cassette-playing text-accent ring-2 ring-inset ring-accent/55" : "text-ink",
        className,
      )}
    >
      <button
        type="button"
        aria-pressed={playing}
        onClick={onToggle}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 border-0 bg-transparent p-0 text-left focus-visible:outline-none"
      >
        <svg viewBox="0 0 52 34" className="block h-auto w-[52px] shrink-0" aria-hidden="true">
          <rect x={1} y={1} width={50} height={32} rx={4} fill={fill} />
          <rect x={7} y={6} width={38} height={9} rx={2} fill="#fff3dc" />
          <rect x={13} y={18} width={26} height={10} rx={5} fill="#33232a" />
          <g className="rt-cassette-reel">
            <circle cx={18} cy={23} r={3} fill="#fff3dc" />
            <path d="M18 20.5V22M18 24V25.5" stroke="#33232a" strokeWidth={1.1} strokeLinecap="round" />
          </g>
          <g className="rt-cassette-reel">
            <circle cx={34} cy={23} r={3} fill="#fff3dc" />
            <path d="M34 20.5V22M34 24V25.5" stroke="#33232a" strokeWidth={1.1} strokeLinecap="round" />
          </g>
        </svg>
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
          {meta && <span className="truncate text-[12px] leading-snug text-gray tabular-nums">{meta}</span>}
        </span>
      </button>
      <div className="flex shrink-0 items-center gap-1">
        {action}
        <button
          type="button"
          aria-label={playing ? `Pause ${name}` : `Play ${name}`}
          onClick={onToggle}
          className={cx(
            "grid size-7 shrink-0 cursor-pointer place-items-center rounded-[8px] border-0 bg-transparent transition-colors duration-150 hover:bg-sheet focus-visible:outline-none",
            playing ? "text-accent" : "text-gray hover:text-ink",
          )}
        >
          {playing ? <IconPauseFill className="size-3.5" /> : <IconPlay className="size-3.5" />}
        </button>
      </div>
    </div>
  );
}
