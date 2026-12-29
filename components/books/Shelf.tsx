"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Book } from "@/components/books/Book";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { bookLook, perBoard, splitBoards } from "@/lib/books";

export type ShelfBook = {
  id: string;
  name: string;
};

/** Horizontal bookshelf that fits as many books per board as its own width allows, with snap paging. */
export function Shelf({
  books,
  onOpen,
  openId = null,
  end,
  label = "Bookshelf",
  className,
}: {
  books: ShelfBook[];
  onOpen: (id: string, spine: HTMLElement) => void; // the pressed spine, for OpenBook's `from`
  openId?: string | null; // the book that is off the shelf; clear it in OpenBook's `onClosed`, not when it starts closing
  end?: ReactNode;
  label?: string;
  className?: string;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(900);
  const [boardIndex, setBoardIndex] = useState(0);

  useEffect(() => {
    const node = rootRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const update = (nextWidth: number) => {
      if (nextWidth > 0) setWidth(nextWidth);
    };
    update(node.getBoundingClientRect().width);
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) update(entry.contentRect.width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const itemsPerBoard = useMemo(() => perBoard(width), [width]);
  const boards = useMemo(() => splitBoards(books, itemsPerBoard), [books, itemsPerBoard]);
  const boardCount = boards.length;
  const maxIndex = Math.max(0, boardCount - 1);
  const activeIndex = Math.min(boardIndex, maxIndex);

  const handleScroll = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const pageWidth = scroller.clientWidth || 1;
    const next = Math.max(0, Math.min(maxIndex, Math.round(scroller.scrollLeft / pageWidth)));
    setBoardIndex(next);
  }, [maxIndex]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    if (boardIndex > maxIndex) {
      setBoardIndex(maxIndex);
      scroller.scrollLeft = maxIndex * (scroller.clientWidth || 1);
    }
  }, [boardIndex, maxIndex]);

  const goToBoard = (delta: number) => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const next = Math.max(0, Math.min(maxIndex, activeIndex + delta));
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.scrollTo({
      left: next * scroller.clientWidth,
      behavior: reduced ? "auto" : "smooth",
    });
    setBoardIndex(next);
  };

  const renderedBoards = boardCount > 0 ? boards : [[]];

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label={label}
      className={cx(
        "w-full min-w-0 [--bk-max-h:min(28dvh,255px)] max-[899px]:[--bk-max-h:clamp(140px,56dvh-192px,330px)]",
        className,
      )}
    >
      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        tabIndex={-1}
        className="flex snap-x snap-mandatory overflow-x-auto pt-[26px] pb-[10px] [clip-path:inset(-60px_2px)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden max-[899px]:pt-[14px] max-[899px]:pb-[9px]"
      >
        {renderedBoards.map((board, boardIdx) => {
          const isLast = boardIdx === renderedBoards.length - 1;
          const offset = boardIdx * itemsPerBoard;
          const showEnd = Boolean(end) && isLast && (board.length === 0 || board.length < itemsPerBoard);
          return (
            <div
              key={boardIdx}
              className="flex min-h-[calc(var(--bk-max-h,255px)*0.6+20px)] flex-[0_0_100%] snap-start snap-always items-end justify-center gap-1.5 rounded-b-[5px] border-b-[20px] border-wood-light px-5 shadow-[0_9px_0_var(--wood-dark)] max-[899px]:gap-1 max-[899px]:px-1.5"
            >
              {board.map((book, idx) => {
                const look = bookLook(offset + idx);
                return (
                  <Book
                    key={book.id}
                    name={book.name}
                    colour={look.colour}
                    height={look.height}
                    open={openId === book.id}
                    onClick={(event) => onOpen(book.id, event.currentTarget)}
                  />
                );
              })}
              {showEnd && <div className="ml-2.5 flex-none">{end}</div>}
            </div>
          );
        })}
      </div>

      {boardCount > 1 && (
        <div className="flex min-h-[44px] items-center justify-center gap-1.5 text-base font-medium text-[#38251f] dark:text-[#fdf0dc]">
          <button
            type="button"
            disabled={activeIndex === 0}
            onClick={() => goToBoard(-1)}
            aria-label="Previous shelf"
            className="grid size-[44px] cursor-pointer place-items-center rounded-[10px] transition-[background-color] hover:bg-wood-dark/15 focus-visible:bg-wood-dark/15 focus-visible:outline-none disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="size-[22px] fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2.6]"
            >
              <path d="M15 5L8 12L15 19" />
            </svg>
          </button>
          <span aria-live="polite" className="min-w-[96px] text-center">
            {txt(`Shelf ${activeIndex + 1} of ${boardCount}`)}
          </span>
          <button
            type="button"
            disabled={activeIndex === maxIndex}
            onClick={() => goToBoard(1)}
            aria-label="Next shelf"
            className="grid size-[44px] cursor-pointer place-items-center rounded-[10px] transition-[background-color] hover:bg-wood-dark/15 focus-visible:bg-wood-dark/15 focus-visible:outline-none disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="size-[22px] fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2.6]"
            >
              <path d="M9 5L16 12L9 19" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
