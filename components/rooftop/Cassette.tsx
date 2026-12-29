"use client";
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
  colour = "brick",
  playing = false,
  onToggle,
  className,
}: {
  name: string;
  colour?: CassetteColour | (string & {});
  playing?: boolean;
  onToggle: () => void;
  className?: string;
}) {
  const fill = resolveCassetteColour(colour);

  return (
    <button
      type="button"
      aria-pressed={playing}
      onClick={onToggle}
      className={cx(
        "grid min-h-[50px] w-full cursor-pointer grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-3 rounded-[12px] px-3 py-[7px] text-left font-body transition-colors duration-150 focus-visible:outline-none",
        playing
          ? "rt-cassette-playing bg-sheet-2 text-accent hover:bg-line focus-visible:bg-line"
          : "bg-sheet-2 text-ink hover:bg-line focus-visible:bg-line",
        className,
      )}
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
      <span
        title={name}
        className={cx(
          "min-w-0 truncate text-base leading-snug",
          playing ? "font-semibold text-accent" : "font-medium text-ink",
        )}
      >
        {txt(name)}
      </span>
      <span className="shrink-0 text-sm whitespace-nowrap text-gray">{playing ? "Stop" : "Play"}</span>
    </button>
  );
}
