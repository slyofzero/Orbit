"use client";
import NextLink from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export type NavItem = { href: string; label: string; icon: ReactNode; hint?: boolean };

/**
 * The main menu: a centred dark wooden bar along the bottom of the window at every width.
 * Icon buttons lift 7px and slide their label out on hover or keyboard focus (on touch and
 * under 900px, the open page shows its name). `brand` sits at the top-left of the page and
 * scrolls away; `stage` stands at the bottom right (hidden under 900px); `footer` sits at
 * the bottom left and `aside` at the bottom right, in line with the menu (both in the top-right corner under 900px).
 */
export function NavRail({
  items,
  brand,
  stage,
  footer,
  aside,
  className,
}: {
  items: NavItem[];
  /** `logo` is drawn in place of `title` (which then only names the link) */
  brand?: { title: string; subtitle?: string; href: string; logo?: ReactNode };
  stage?: ReactNode; // e.g. <Companion />
  footer?: ReactNode; // e.g. <RailDock />
  aside?: ReactNode; // e.g. <SceneDock />
  className?: string;
}) {
  const path = usePathname() ?? "";
  return (
    <>
      {brand && (
        <div className="absolute top-3.5 left-[clamp(14px,2.4vw,34px)] z-30">
          <NextLink
            href={brand.href}
            aria-label={brand.logo ? brand.title : undefined}
            className="flex min-h-[44px] items-center gap-2 font-display text-lg leading-none font-semibold tracking-[-0.02em] text-on-sky no-underline transition-opacity duration-150 hover:opacity-80 focus-visible:opacity-80 focus-visible:outline-none"
          >
            {brand.logo ?? txt(brand.title)}
            {brand.subtitle && (
              <small className="block font-body text-sm font-medium text-on-sky-2 max-[899px]:hidden">
                {txt(brand.subtitle)}
              </small>
            )}
          </NextLink>
        </div>
      )}
      {items.length > 0 && (
        <nav
          aria-label="Main"
          className={cx(
            "fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-0.5 rounded-[15px] bg-wood-dark p-1 shadow-[0_5px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)]",
            "max-[899px]:right-0 max-[899px]:bottom-0 max-[899px]:left-0 max-[899px]:translate-x-0 max-[899px]:gap-0 max-[899px]:rounded-b-none max-[899px]:rounded-t-[16px] max-[899px]:px-1.5 max-[899px]:pt-[5px] max-[899px]:pb-[max(5px,env(safe-area-inset-bottom,0px))] max-[899px]:shadow-none",
            className,
          )}
        >
          {items.map((it) => {
            const active = path === it.href || path.startsWith(it.href + "/");
            return (
              <NextLink
                key={it.href}
                href={it.href}
                aria-label={it.label}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "dock-btn relative flex h-[44px] min-w-[48px] shrink-0 items-center justify-center rounded-[11px] px-[11px] font-body text-base font-medium no-underline focus-visible:outline-none",
                  "[&_svg]:size-[25px] [&_svg]:shrink-0 [&_svg]:overflow-visible",
                  "max-[899px]:text-sm",
                  active
                    ? "bg-glow text-book-ink max-[899px]:max-w-[140px] max-[899px]:flex-none max-[899px]:pr-[11px] max-[899px]:pl-[9px]"
                    : it.hint
                      ? "bg-glow/18 text-glow max-[899px]:min-w-0 max-[899px]:flex-1 max-[899px]:px-0"
                      : "text-cream max-[899px]:min-w-0 max-[899px]:flex-1 max-[899px]:px-0",
                )}
              >
                {it.hint && !active && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1.5 right-1.5 size-2 rounded-full bg-glow animate-pulse"
                  />
                )}
                {it.icon}
                <span className="dock-label">
                  <i className="max-[899px]:truncate">{txt(it.label)}</i>
                </span>
              </NextLink>
            );
          })}
        </nav>
      )}
      {stage && (
        <div className="pointer-events-none fixed right-4 bottom-[76px] z-30 hidden h-[160px] w-[132px] flex-col min-[900px]:flex [&>*]:pointer-events-auto">
          {stage}
        </div>
      )}
      {footer && (
        <div className="fixed bottom-[18px] left-[clamp(14px,1.6vw,24px)] z-40 max-[899px]:top-[max(9px,env(safe-area-inset-top,0px))] max-[899px]:right-[100px] max-[899px]:bottom-auto max-[899px]:left-auto">
          {footer}
        </div>
      )}
      {aside && (
        <div className="fixed right-[clamp(14px,1.6vw,24px)] bottom-[18px] z-40 max-[899px]:top-[max(9px,env(safe-area-inset-top,0px))] max-[899px]:right-2 max-[899px]:bottom-auto">
          {aside}
        </div>
      )}
    </>
  );
}
