import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export type PillTone =
  | "neutral"
  | "accent"
  | "green"
  | "red"
  | "amber"
  | "blue"
  | "ink"
  | "hi" // highlighter yellow (v1's taper days)
  | "red-solid" // filled red (v1's exam days)
  | "accent-solid" // filled accent (v1's mock days)
  | "special";

const TONE: Record<PillTone, string> = {
  neutral: "bg-sheet-2 text-ink-2",
  accent: "bg-accent-soft text-accent",
  green: "bg-green-soft text-green",
  red: "bg-red-soft text-red",
  amber: "bg-amber-soft text-amber",
  blue: "bg-blue-soft text-blue",
  ink: "bg-ink text-sheet",
  hi: "bg-hi-soft text-amber",
  "red-solid": "bg-red text-white",
  "accent-solid": "bg-accent text-on-accent",
  special: "bg-accent-soft text-accent",
};

/** Small rounded label: status, difficulty, counts, tags. `special` = animated gradient. */
export function Pill({ tone = "neutral", children }: { tone?: PillTone; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-[5px] rounded-[7px] px-[9px] py-px text-sm leading-[1.3] font-medium whitespace-nowrap",
        TONE[tone],
      )}
    >
      {txt(children)}
    </span>
  );
}

/** A keyboard key, e.g. <Kbd>Esc</Kbd>. */
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded-[6px] bg-sheet-2 px-1.5 py-0.5 font-mono text-sm font-medium shadow-[0_2px_0_var(--line)]">
      {children}
    </kbd>
  );
}
