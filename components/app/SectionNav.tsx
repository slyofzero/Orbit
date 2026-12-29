"use client";
// The wooden bar at the top right of a page: the pages of its section (Practice: Shelf, Mock tests…). It is part of the
// page, so it travels and scrolls with it. On phones it is a full row under the logo, scrolled to the open page.

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export type Section = "practice" | "progress" | "plan";

const PAGES: Record<Section, readonly { href: string; label: string }[]> = {
  practice: [
    { href: "/practice", label: "Shelf" },
    { href: "/practice/mocks", label: "Mock tests" },
    { href: "/practice/programming", label: "Programming" },
    { href: "/practice/bookmarks", label: "Bookmarks" },
    { href: "/practice/pack", label: "Question pack" },
  ],
  progress: [
    { href: "/progress", label: "Plants" },
    { href: "/progress/numbers", label: "Your numbers" },
  ],
  plan: [
    { href: "/plan", label: "Calendar" },
    { href: "/plan/list", label: "List" },
  ],
};

/** `at` = the page to mark when the address isn't one of them (a mock's review belongs to Mock tests). */
export function SectionNav({ section, at }: { section: Section; at?: string }) {
  const path = usePathname();
  const open = at ?? path;
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const here = row.current?.querySelector<HTMLElement>("[aria-current]");
    if (row.current && here) row.current.scrollLeft = here.offsetLeft - 60;
  }, [open]);
  return (
    <nav
      ref={row}
      aria-label="Pages in this section"
      className="relative ml-auto flex w-fit max-w-full gap-1 overflow-x-auto rounded-[13px] bg-wood-dark p-1 shadow-[0_4px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)] [scrollbar-width:none] max-[899px]:w-full [&::-webkit-scrollbar]:hidden"
    >
      {PAGES[section].map(({ href, label }) => (
        <NextLink
          key={href}
          href={href}
          aria-current={href === open ? "page" : undefined}
          className={cx(
            "inline-flex min-h-10 items-center justify-center rounded-[9px] px-3.5 font-body text-sm whitespace-nowrap no-underline focus-visible:outline-none max-[899px]:min-h-11 max-[899px]:flex-[1_0_auto]",
            href === open
              ? "bg-glow font-semibold text-book-ink"
              : "font-medium text-cream hover:bg-wood focus-visible:bg-wood",
          )}
        >
          {txt(label)}
        </NextLink>
      ))}
    </nav>
  );
}
