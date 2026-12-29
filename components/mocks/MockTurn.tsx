"use client";
// "1 to 10 of 24" between two arrows, under the rope of mock tests. Nothing when they all fit.

import { IconChevronLeft, IconChevronRight } from "@/components/icons";
import { Text } from "@/components/ui";

const ARROW =
  "grid size-11 shrink-0 cursor-pointer place-items-center rounded-[12px] bg-wood-dark text-cream shadow-[0_3px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)] transition-colors hover:bg-wood focus-visible:bg-wood focus-visible:outline-none disabled:cursor-default disabled:opacity-35 [&_svg]:size-5";

export function MockTurn({
  page,
  pages,
  from,
  to,
  total,
  onPage,
}: {
  page: number;
  pages: number;
  from: number;
  to: number;
  total: number;
  onPage: (page: number) => void;
}) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-3.5 text-on-sky">
      <button
        type="button"
        aria-label="Mocks before these"
        disabled={page <= 0}
        onClick={() => onPage(page - 1)}
        className={ARROW}
      >
        <IconChevronLeft />
      </button>
      <Text aria-live="polite" className="text-on-sky!">
        {`**${from} to ${to}** of ${total}`}
      </Text>
      <button
        type="button"
        aria-label="Mocks after these"
        disabled={page >= pages - 1}
        onClick={() => onPage(page + 1)}
        className={ARROW}
      >
        <IconChevronRight />
      </button>
    </div>
  );
}
