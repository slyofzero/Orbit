"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconChevronLeft, IconChevronRight } from "@/components/icons";
import { IconButton } from "@/components/ui/Button";
import { Heading } from "@/components/ui/Heading";
import { cx } from "@/components/utils/cx";

const ARROW =
  "absolute top-1/2 z-10 -translate-y-1/2 bg-sheet! shadow-[0_3px_0_var(--lip)] disabled:hidden max-[760px]:hidden";

/** A titled shelf: its items sit in one row that scrolls sideways (trackpad, touch, Shift+wheel), with a round arrow on
 *  each side that has more. `action` sits at the right of the title ("See all"). Give the items a fixed width. */
export function ScrollRow({
  title,
  action,
  className,
  children,
}: {
  title: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const update = () =>
      setEdge({ start: el.scrollLeft <= 1, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 });
    update();
    const watch = new ResizeObserver(update);
    watch.observe(el);
    el.addEventListener("scroll", update, { passive: true });
    return () => {
      watch.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, [children]);
  const page = (dir: 1 | -1) =>
    row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <section className={cx("grid min-w-0 gap-2", className)}>
      <div className="flex items-center justify-between gap-3">
        <Heading level={2}>{title}</Heading>
        {action}
      </div>
      <div className="relative min-w-0">
        <IconButton
          label={`${title}: back`}
          className={cx(ARROW, "-left-3")}
          disabled={edge.start}
          onClick={() => page(-1)}
        >
          <IconChevronLeft />
        </IconButton>
        {/* the padding leaves room for a card that lifts on hover */}
        <div
          ref={row}
          className="-mx-1 flex snap-x snap-proximity scroll-px-1 gap-3.5 overflow-x-auto px-1 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:shrink-0 [&>*]:snap-start"
        >
          {children}
        </div>
        <IconButton
          label={`${title}: more`}
          className={cx(ARROW, "-right-3")}
          disabled={edge.end}
          onClick={() => page(1)}
        >
          <IconChevronRight />
        </IconButton>
      </div>
    </section>
  );
}
