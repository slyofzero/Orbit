import NextLink from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export type ButtonVariant = "primary" | "secondary" | "soft" | "subtle" | "ghost" | "danger" | "special";
export type ButtonShape = "pill" | "box";
export type ButtonSize = "sm" | "md" | "lg";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant; // primary = the one main action on a screen; special = the same look
  size?: ButtonSize;
  shape?: ButtonShape; // pill = raised, a solid lower edge that goes down when pressed (default) · box = flat and small (Settings)
  icon?: ReactNode; // shown before the label
  iconAfter?: ReactNode; // shown after the label
  loading?: boolean; // shows a spinner and blocks clicks
  block?: boolean; // full width
  href?: string; // makes it a link to another page that looks like this button
};

export const BUTTON_BASE =
  "inline-flex cursor-pointer items-center justify-center gap-2 font-body leading-none whitespace-nowrap no-underline transition-[transform,box-shadow] duration-100 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45 [&_svg]:size-[1.1em] [&_svg]:shrink-0";
export const BUTTON_SHAPE: Record<ButtonShape, string> = { pill: "rounded-[11px]", box: "rounded-[9px]" };
/** Size for shape="box": the flat sm look at every size. */
export const BUTTON_SIZE_BOX: Record<ButtonSize, string> = {
  sm: "min-h-[36px] px-3 py-1 text-sm font-medium",
  md: "min-h-[36px] px-3 py-1 text-sm font-medium",
  lg: "min-h-[36px] px-3 py-1 text-sm font-medium",
};
export const BUTTON_SIZE: Record<ButtonSize, string> = {
  sm: "min-h-[36px] px-3 py-1 text-sm font-medium",
  md: "min-h-[42px] px-5 py-2.5 text-base font-semibold",
  lg: "min-h-[46px] px-5 py-2.5 text-base font-semibold",
};
const RAISED_ACCENT =
  "bg-accent text-on-accent shadow-[0_4px_0_var(--accent-dark)] not-disabled:hover:translate-y-px not-disabled:hover:shadow-[0_3px_0_var(--accent-dark)] not-disabled:focus-visible:translate-y-px not-disabled:focus-visible:shadow-[0_3px_0_var(--accent-dark)] not-disabled:active:translate-y-1 not-disabled:active:shadow-none";
const RAISED_QUIET =
  "bg-sheet-2 text-ink shadow-[0_4px_0_var(--lip)] not-disabled:hover:translate-y-px not-disabled:hover:shadow-[0_3px_0_var(--lip)] not-disabled:focus-visible:translate-y-px not-disabled:focus-visible:shadow-[0_3px_0_var(--lip)] not-disabled:active:translate-y-1 not-disabled:active:shadow-none";
const RAISED_DANGER =
  "bg-red text-sheet shadow-[0_4px_0_color-mix(in_srgb,var(--red)_60%,black)] not-disabled:hover:translate-y-px not-disabled:hover:shadow-[0_3px_0_color-mix(in_srgb,var(--red)_60%,black)] not-disabled:focus-visible:translate-y-px not-disabled:focus-visible:shadow-[0_3px_0_color-mix(in_srgb,var(--red)_60%,black)] not-disabled:active:translate-y-1 not-disabled:active:shadow-none";
export const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary: RAISED_ACCENT,
  secondary: RAISED_QUIET,
  soft: RAISED_QUIET,
  subtle: RAISED_QUIET,
  ghost: "bg-transparent text-ink not-disabled:hover:bg-sheet-2 not-disabled:focus-visible:bg-sheet-2",
  danger: RAISED_DANGER,
  special: RAISED_ACCENT,
};
/** The same variants without the raised edge: size sm, and shape="box". */
export const BUTTON_VARIANT_FLAT: Record<ButtonVariant, string> = {
  primary: "bg-accent text-on-accent not-disabled:hover:brightness-90 not-disabled:focus-visible:brightness-90",
  secondary: "bg-sheet-2 text-ink not-disabled:hover:bg-line not-disabled:focus-visible:bg-line",
  soft: "bg-sheet-2 text-ink not-disabled:hover:bg-line not-disabled:focus-visible:bg-line",
  subtle: "bg-sheet-2 text-ink not-disabled:hover:bg-line not-disabled:focus-visible:bg-line",
  ghost: "bg-transparent text-ink not-disabled:hover:bg-sheet-2 not-disabled:focus-visible:bg-sheet-2",
  danger: "bg-red text-sheet not-disabled:hover:brightness-90 not-disabled:focus-visible:brightness-90",
  special: "bg-accent text-on-accent not-disabled:hover:brightness-90 not-disabled:focus-visible:brightness-90",
};

export function Button({
  variant = "secondary",
  size = "md",
  shape = "pill",
  icon,
  iconAfter,
  loading = false,
  block = false,
  className,
  children,
  disabled,
  type = "button",
  href,
  ...rest
}: ButtonProps) {
  const flat = shape === "box" || size === "sm";
  const classes = cx(
    BUTTON_BASE,
    flat ? BUTTON_SHAPE.box : BUTTON_SHAPE.pill,
    (shape === "box" ? BUTTON_SIZE_BOX : BUTTON_SIZE)[size],
    (flat ? BUTTON_VARIANT_FLAT : BUTTON_VARIANT)[variant],
    block && "w-full",
    className,
  );
  if (href)
    return (
      <NextLink href={href} className={classes}>
        {icon}
        {txt(children)}
        {iconAfter}
      </NextLink>
    );
  return (
    <button {...rest} type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={classes}>
      {loading ? <Spinner /> : icon}
      {txt(children)}
      {iconAfter}
    </button>
  );
}

/** The icon-only button's look (also used by CopyButton). Colour classes are left out when `colours` is false. */
export function iconButtonClass(
  size: "sm" | "md" = "md",
  variant: "outline" | "ghost" = "outline",
  colours = true,
): string {
  return cx(
    "inline-grid cursor-pointer place-items-center rounded-[9px] transition-[background-color] duration-100 focus-visible:outline-none disabled:cursor-not-allowed",
    size === "sm" ? "size-[30px] [&_svg]:size-4" : "size-[38px] [&_svg]:size-[18px]",
    colours && "text-ink",
    colours &&
      (variant === "ghost"
        ? "bg-transparent enabled:hover:bg-sheet-2 enabled:focus-visible:bg-sheet-2 disabled:opacity-35"
        : "bg-sheet-2 enabled:hover:bg-line enabled:focus-visible:bg-line disabled:opacity-45"),
  );
}

/** Round button with only an icon. `label` is required: it is read out by screen readers and shown on hover
 *  (pass `title={undefined}` when a Tooltip around it says more, so the browser's own tip doesn't show as well).
 *  outline = bordered circle (default) · ghost = no border until hovered (toolbars, inside other components). */
export function IconButton({
  label,
  children,
  className,
  type = "button",
  size = "md",
  variant = "outline",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  children: ReactNode;
  size?: "sm" | "md";
  variant?: "outline" | "ghost";
}) {
  return (
    <button
      title={label}
      {...rest}
      type={type}
      aria-label={label}
      className={cx(iconButtonClass(size, variant), className)}
    >
      {children}
    </button>
  );
}

/** Loading indicator. `special` = gradient ring. */
export function Spinner({ label, special = false }: { label?: string; special?: boolean }) {
  return (
    <span
      className={cx(
        "inline-block rounded-full",
        special
          ? "special-ring size-[1.4em] animate-spin-slow"
          : "size-[1em] animate-spin border-2 border-current border-r-transparent",
      )}
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}
