import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { Heading } from "@/components/ui/Heading";

/** A warm paper sheet with a solid lower edge; nested inside another card it sits flat on `sheet-2`.
 *  `hero` = the dark panel (at most one per screen), same edge.
 *  `special` = the plain card with a 4px accent band on top.
 *  `onClick` = the whole card is one button: presses down 1px on hover, and Tab / Enter / Space work.
 *  Don't put other buttons inside a clickable card. */
export function Card({
  title,
  subtitle,
  actions,
  hero = false,
  special = false,
  className,
  onClick,
  label,
  children,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  hero?: boolean;
  special?: boolean;
  className?: string;
  /** makes the whole card one button */
  onClick?: () => void;
  /** clickable cards: what the click does, read out by screen readers (e.g. "Open Mock 1") */
  label?: string;
  children?: ReactNode;
}) {
  return (
    <section
      data-card=""
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={onClick ? label : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
              e.preventDefault();
              onClick();
            }
          : undefined
      }
      className={cx(
        "relative rounded-[14px] px-6 py-[22px] max-[560px]:p-4",
        hero
          ? "bg-hero text-on-hero [--gray:color-mix(in_srgb,var(--on-hero)_78%,var(--hero))] shadow-[0_6px_0_var(--wood-dark)]"
          : special
            ? "bg-sheet text-ink shadow-[inset_0_4px_0_var(--accent),0_6px_0_var(--wood-dark)] [[data-card]_&]:bg-sheet-2 [[data-card]_&]:shadow-[inset_0_4px_0_var(--accent)]"
            : "bg-sheet text-ink shadow-[0_6px_0_var(--wood-dark)] [[data-card]_&]:bg-sheet-2 [[data-card]_&]:shadow-none",
        onClick &&
          cx(
            "cursor-pointer transition-[transform,box-shadow] duration-100 hover:translate-y-px focus-visible:translate-y-px focus-visible:outline-none",
            special
              ? "hover:shadow-[inset_0_4px_0_var(--accent),0_5px_0_var(--wood-dark)] focus-visible:shadow-[inset_0_4px_0_var(--accent),0_5px_0_var(--wood-dark)] [[data-card]_&]:hover:shadow-[inset_0_4px_0_var(--accent)] [[data-card]_&]:focus-visible:shadow-[inset_0_4px_0_var(--accent)]"
              : "hover:shadow-[0_5px_0_var(--wood-dark)] focus-visible:shadow-[0_5px_0_var(--wood-dark)] [[data-card]_&]:hover:shadow-none [[data-card]_&]:focus-visible:shadow-none",
          ),
        className,
      )}
    >
      {(title || actions) && (
        <header className="mb-3.5 flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-[1_1_260px]">
            {title && (
              <Heading level={2} className="text-xl">
                {title}
              </Heading>
            )}
            {subtitle && <p className={cx("mt-1", hero ? "text-on-hero/70" : "text-gray")}>{txt(subtitle)}</p>}
          </div>
          {actions}
        </header>
      )}
      {txt(children)}
    </section>
  );
}
