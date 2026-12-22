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
// The same frosted card as the rest of the app (glass-card), faintly tinted with the tone, with a coloured edge
// on the left. Colours are theme tokens, so it follows light and dark.
const CARD: Record<Plain, string> = {
  info: "[--tone:var(--blue)]",
  success: "[--tone:var(--green)]",
  warn: "[--tone:var(--amber)]",
  caution: "[--tone:var(--red)]",
};
const BADGE: Record<Plain, string> = {
  info: "bg-blue-soft text-blue",
  success: "bg-green-soft text-green",
  warn: "bg-amber-soft text-amber",
  caution: "bg-red-soft text-red",
};
const PLAIN =
  "border border-line glass-blur shadow-[inset_3px_0_0_var(--tone)] " +
  "bg-[color-mix(in_srgb,var(--tone)_7%,color-mix(in_srgb,var(--sheet)_62%,transparent))]";
const SPECIAL =
  "special-border animate-flow-border border-2 [--sp-inner:color-mix(in_srgb,var(--special-b)_7%,var(--sheet))]";

/** A highlighted message. `caution` is for anything destructive or that the user must NOT do;
 *  its title always starts with "CAUTION:". `special` = animated gradient border + sparkle, for good news.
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
  const box = special ? SPECIAL : cx(PLAIN, CARD[tone]);
  const heading = (title || caution) && (
    <span className={cx("font-bold text-ink", caution && "text-red")}>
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
          "grid shrink-0 place-items-center rounded-md",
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
        className={cx("flex items-start gap-2.5 rounded-md px-3 py-2 text-[0.82rem] leading-snug", box)}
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
    <div className={cx("flex items-start gap-3 rounded-lg px-4 py-3.5", box)} role={caution ? "alert" : "note"}>
      {badge(false)}
      <div className="grid min-w-0 gap-1 leading-relaxed">
        {heading}
        {children && <div className="text-ink-2">{txt(children)}</div>}
      </div>
    </div>
  );
}
