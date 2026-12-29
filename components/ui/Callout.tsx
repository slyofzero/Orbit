import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { SparkleBadge } from "@/components/ui/Special";
import { txt } from "@/components/utils/txt";
import { IconAlert, IconCheck, IconInfo, IconStop } from "@/components/icons";

export type CalloutTone = "info" | "success" | "warn" | "caution" | "special";
type Plain = Exclude<CalloutTone, "special">;

const ICON: Record<Plain, (p: { className?: string }) => ReactNode> = {
  info: IconInfo,
  success: IconCheck,
  warn: IconAlert,
  caution: IconStop,
};
const BADGE: Record<Plain, string> = {
  info: "bg-blue-soft text-blue",
  success: "bg-green-soft text-green",
  warn: "bg-amber-soft text-amber",
  caution: "bg-red-soft text-red",
};

const EDGE: Record<CalloutTone, string> = {
  info: "border-line",
  success: "border-green",
  warn: "border-amber",
  caution: "border-red",
  special: "border-accent",
};

/** A highlighted message with a thin edge in its tone (`info` has a plain one) and an icon tile.
 *  `caution` is for anything destructive or that the user must NOT do; its title always starts with "CAUTION:".
 *  `special` = accent sparkle tile, for good news.
 *  `compact`: one slim line in small type (title and text run on together), to sit among settings rows. */
export function Callout({
  tone = "info",
  title,
  compact = false,
  children,
}: {
  tone?: CalloutTone;
  title?: ReactNode;
  compact?: boolean;
  children?: ReactNode;
}) {
  const special = tone === "special";
  const caution = tone === "caution";
  const heading = (title || caution) && (
    <span className={cx("font-semibold text-ink", caution && "text-red")}>
      {caution ? <>CAUTION: {txt(title)}</> : txt(title)}
      {compact && " "}
    </span>
  );
  const badge = (small: boolean) => {
    if (special) return <SparkleBadge small />;
    const Icon = ICON[tone];
    return (
      <span
        className={cx(
          "grid shrink-0 place-items-center rounded-[9px]",
          small ? "-my-px size-5" : "mt-px size-7",
          BADGE[tone],
        )}
        aria-hidden="true"
      >
        <Icon className={small ? "size-3.5" : "size-4"} />
      </span>
    );
  };

  if (compact)
    return (
      <div
        className={cx(
          "flex items-start gap-2.5 rounded-[11px] border-2 bg-sheet-2 px-3 py-2 text-sm leading-snug",
          EDGE[tone],
        )}
        role={caution ? "alert" : "note"}
      >
        {badge(true)}
        <span className="min-w-0 text-ink-2">
          {heading}
          {children && txt(children)}
        </span>
      </div>
    );
  return (
    <div
      className={cx("flex items-start gap-3 rounded-[11px] border-2 bg-sheet-2 px-4 py-3.5", EDGE[tone])}
      role={caution ? "alert" : "note"}
    >
      {badge(false)}
      <div className="grid min-w-0 gap-1 leading-relaxed">
        {heading}
        {children && <div className="text-ink-2">{txt(children)}</div>}
      </div>
    </div>
  );
}
