import { cx } from "@/components/utils/cx";

export type StatusTone = "green" | "amber" | "red";

const DOT: Record<StatusTone, string> = { green: "bg-green", amber: "bg-amber", red: "bg-red" };

/** A small coloured dot (v1's topic rating: red new to you, amber shaky, green solid). `label` is read aloud
 *  and shown on hover. */
export function StatusDot({ tone, label }: { tone: StatusTone; label: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cx("block size-2.5 shrink-0 rounded-full", DOT[tone])}
    />
  );
}
