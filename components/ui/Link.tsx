import NextLink from "next/link";
import type { ReactNode } from "react";
import { txt } from "@/components/utils/txt";
import { cx } from "@/components/utils/cx";

export type LinkVariant = "inline" | "nav" | "subtle";

const VARIANT: Record<LinkVariant, string> = {
  inline:
    "text-accent no-underline underline-offset-[3px] hover:underline focus-visible:underline focus-visible:outline-none",
  subtle:
    "text-ink-2 no-underline underline-offset-[3px] hover:text-accent hover:underline focus-visible:text-accent focus-visible:underline focus-visible:outline-none",
  nav: "inline-flex min-h-[36px] items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-sm font-medium no-underline hover:bg-sheet-2 hover:text-ink focus-visible:bg-sheet-2 focus-visible:text-ink focus-visible:outline-none",
};

/** A link. Addresses starting with http(s) or mailto open in a new tab; everything else is an
 *  in-app link (Next.js, no page reload). inline = accent text, underlined on hover and focus ·
 *  nav = small flat button · subtle = quiet, turns accent and underlines on hover and focus.
 *  `active` marks the current menu item. */
export function Link({
  href,
  variant = "inline",
  active = false,
  className,
  children,
}: {
  href: string;
  variant?: LinkVariant;
  active?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const cls = cx(
    "transition-colors duration-150",
    VARIANT[variant],
    variant === "nav" && (active ? "bg-sheet-2 font-semibold text-ink" : "text-ink-2"),
    className,
  );
  if (/^(https?:|mailto:)/i.test(href)) {
    return (
      <a href={href} className={cls} target="_blank" rel="noopener noreferrer">
        {txt(children)}
      </a>
    );
  }
  if (href.startsWith("#"))
    return (
      <a href={href} className={cls}>
        {txt(children)}
      </a>
    );
  return (
    <NextLink href={href} className={cls} aria-current={active ? "page" : undefined}>
      {txt(children)}
    </NextLink>
  );
}
