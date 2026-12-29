// "Special" = accent treatment for things that deserve attention (a milestone, a perfect score, a new feature).
// Use sparingly: one or two per screen.

import { IconSparkle } from "@/components/icons";
import { cx } from "@/components/utils/cx";

/** Flat accent tile with a sparkle icon. `small` = the size used inside callouts. */
export function SparkleBadge({ small = false, className }: { small?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "inline-grid shrink-0 place-items-center rounded-[9px] bg-accent text-on-accent [&_svg]:size-[17px]",
        small ? "size-[26px]" : "size-[30px]",
        className,
      )}
    >
      <IconSparkle />
    </span>
  );
}

/** Is this item special? `special` may be true (all items), a list of item values, or nothing. */
export function isSpecial<V>(special: boolean | readonly V[] | undefined, value: V): boolean {
  return special === true || (Array.isArray(special) && special.includes(value));
}
