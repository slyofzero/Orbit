"use client";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { BOOK_COLOUR_VAR } from "@/components/books/Book";
import { TurnSlot } from "@/components/books/turnSlot";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import type { BookColour } from "@/lib/books";

const BOOK_PAPER_TOKENS = {
  "--sheet": "var(--book-paper)",
  "--sheet-2": "var(--book-paper-2)",
  "--ink": "var(--book-ink)",
  "--ink-2": "var(--book-ink-2)",
  "--gray": "var(--book-gray)",
  "--line": "var(--book-line)",
  "--line-2": "color-mix(in srgb, var(--book-line) 70%, var(--book-paper))",
  "--accent": "var(--book-accent)",
  "--accent-dark": "var(--book-accent-dark)",
  "--on-accent": "var(--book-on-accent)",
  "--green": "var(--book-leaf)",
  "--red": "var(--book-red)",
  "--amber": "var(--book-glow)",
  colorScheme: "light",
} as CSSProperties;

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Half of the shadow in the fold between the pages. */
const FOLD =
  "transparent, color-mix(in srgb, var(--book-line) 18%, transparent) 30%, color-mix(in srgb, var(--book-line) 58%, transparent) 72%, color-mix(in srgb, var(--wood-dark) 55%, transparent) 97%, var(--wood-dark)";

type Move = { parts: Animation[]; opening: boolean; waiting: boolean };

/** The one movement of the book, written as SHUTTING it: the front cover folds over (wide screens), then the shut book
 *  flies to its gap on the shelf and the spine takes its place. Opening plays it backwards, so the two always match and
 *  either can turn round halfway. All parts share one length. */
function shutMove(els: {
  book: HTMLElement;
  leaf: HTMLElement | null;
  cover: HTMLElement | null;
  veil: HTMLElement | null;
  spine: HTMLElement | null;
}): Animation[] {
  const { book, leaf, cover, veil, spine } = els;
  const wide = window.matchMedia("(min-width: 900px)").matches;
  const fold = wide ? 500 : 0; // ms the cover takes
  const flyAt = wide ? 440 : 0; // the flight starts just before the cover is down
  const total = flyAt + 500;
  const at = (ms: number) => ms / total;
  const move = (el: HTMLElement | null, frames: Keyframe[]) =>
    el ? [el.animate(frames, { duration: total, fill: "both" })] : [];

  const b = book.getBoundingClientRect();
  const a = spine?.getBoundingClientRect();
  const seen = !!a && a.width > 0 && a.right > 0 && a.left < innerWidth && a.bottom > 0 && a.top < innerHeight;
  const pivot = wide ? 0.75 : 0.5; // a shut book is only the right half
  book.style.transformOrigin = `${pivot * 100}% 50%`;
  const shelf = seen
    ? `translate(${a.left + a.width / 2 - b.left - b.width * pivot}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / (wide ? b.width / 2 : b.width)}, ${a.height / b.height})`
    : "translate(0px, 120px) scale(1, 1)";
  const here = "translate(0px, 0px) scale(1, 1)";
  const swap = total - 110; // the book and the spine change places at the very end

  return [
    ...move(book, [
      { transform: here, offset: 0 },
      { transform: here, offset: at(flyAt), easing: "cubic-bezier(0.45, 0, 0.55, 1)" },
      { transform: shelf, offset: 1 },
    ]),
    // not quite 0: the browser never draws what is fully see-through, and the first drawing is the slow one
    ...move(book, [
      { opacity: 1, offset: 0 },
      { opacity: 1, offset: at(swap) },
      { opacity: 0.01, offset: 1 },
    ]),
    ...move(veil, [
      { opacity: 1, offset: 0 },
      { opacity: 1, offset: at(flyAt) },
      { opacity: 0, offset: 1 },
    ]),
    // opacity 1 while the book fades out over it: the shelf never shows an empty gap
    ...(seen
      ? move(spine, [
          { opacity: 0, offset: 0 },
          { opacity: 0, offset: at(swap - 40) },
          { opacity: 1, offset: at(swap) },
          { opacity: 1, offset: 1 },
        ])
      : []),
    ...(wide
      ? [
          ...move(leaf, [
            { transform: "rotateY(0deg)", offset: 0, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
            { transform: "rotateY(90deg)", offset: at(fold / 2), easing: "cubic-bezier(0.1, 0.4, 0.5, 1)" },
            { transform: "rotateY(180deg)", offset: at(fold) },
            { transform: "rotateY(180deg)", offset: 1 },
          ]),
          // edge on at 90 degrees, the page side gives way to the cover side
          ...move(cover, [
            { opacity: 0, offset: 0, easing: "step-end" },
            { opacity: 1, offset: at(fold / 2) },
            { opacity: 1, offset: 1 },
          ]),
        ]
      : []),
  ];
}

/** An open book: cloth cover, two cream pages and the fold between them. It comes off the shelf from `from` (the pressed
 *  spine) and goes back there. Pages stay cream in the dark theme. Under 900px it shows one page at a time (`side`).
 *  Keep the shelf's `openId` set until `onClosed`, so the gap waits for the book. */
export function OpenBook({
  open,
  label,
  colour,
  left,
  right,
  onClose,
  onClosed,
  closeLabel = "Put it back",
  from = null,
  side = "left",
  className,
}: {
  open: boolean;
  label: string; // also printed on the front cover
  colour: BookColour;
  left: ReactNode;
  right: ReactNode;
  onClose: () => void;
  onClosed?: () => void;
  closeLabel?: string;
  from?: HTMLElement | null;
  side?: "left" | "right";
  className?: string;
}) {
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true); // stays drawn while it closes
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const leafRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const moving = useRef<Move | null>(null);
  const settled = useRef(false); // open and at rest
  const latest = useRef({ from, onClosed });
  latest.current = { from, onClosed };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useLayoutEffect(() => {
    const book = bookRef.current;
    const leaf = leafRef.current;
    if (!shown || !book) return;
    const gone = () => {
      setShown(false);
      latest.current.onClosed?.();
      latest.current.from?.focus({ preventScroll: true });
    };

    const now = moving.current;
    if (now) {
      // still on its way: turn round where it is
      if (now.opening !== open) {
        now.opening = open;
        if (!now.waiting) now.parts.forEach((part) => part.reverse());
      }
      return;
    }
    if (open === settled.current) return;
    if (open) book.focus({ preventScroll: true });
    if (still()) {
      settled.current = open;
      if (!open) gone();
      return;
    }

    if (leaf) leaf.style.zIndex = "10"; // the cover swings over the right page
    const parts = shutMove({
      book,
      leaf,
      cover: coverRef.current,
      veil: veilRef.current,
      spine: latest.current.from,
    });
    const move: Move = { parts, opening: open, waiting: open };
    moving.current = move;
    settled.current = false;
    const finish = () => {
      moving.current = null;
      settled.current = move.opening;
      if (!move.opening) flushSync(gone); // take the book away before the parts let go, or it would flash up open
      parts.forEach((part) => part.cancel());
      if (leaf) leaf.style.zIndex = "";
    };
    parts[0].onfinish = finish;
    if (!open) return;

    // Drawing the book for the first time can hold the browser up. Do that at full size but unseen, then let it fly.
    parts.forEach((part) => {
      part.reverse();
      part.pause();
    });
    parts[0].currentTime = 0;
    const start = (framesLeft: number) =>
      requestAnimationFrame(() => {
        if (moving.current !== move) return;
        if (framesLeft > 0) return void start(framesLeft - 1);
        move.waiting = false;
        if (!move.opening) return finish(); // closed again before it left the shelf
        parts.forEach((part) => {
          part.currentTime = part.effect?.getComputedTiming().endTime ?? 0;
          part.play();
        });
      });
    start(3);
  }, [open, shown]);

  // Taken off the page halfway (or React's double run in development): let go, so the next run starts afresh.
  useLayoutEffect(
    () => () => {
      const now = moving.current;
      moving.current = null;
      settled.current = false;
      if (!now) return;
      now.parts[0].onfinish = null;
      now.parts.forEach((part) => part.cancel());
    },
    [],
  );

  if (!shown) return null;

  return (
    <div className={cx("fixed inset-0 z-50", !open && "pointer-events-none", className)}>
      <div ref={veilRef} aria-hidden="true" onClick={onClose} className="absolute inset-0" />

      <div
        ref={bookRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        style={
          {
            ...BOOK_PAPER_TOKENS,
            "--bk-cover": BOOK_COLOUR_VAR[colour],
            "--bk-edge": "color-mix(in srgb, var(--bk-cover) 62%, black)",
          } as CSSProperties
        }
        className={cx(
          "absolute inset-x-4 top-10 bottom-[86px] z-10 grid grid-cols-1 grid-rows-[minmax(0,1fr)] rounded-[12px] text-ink outline-none [perspective:2200px]",
          "max-[899px]:bg-(--bk-cover) max-[899px]:shadow-[0_0_0_8px_var(--bk-cover),0_12px_0_6px_var(--bk-edge)]",
          "min-[900px]:inset-x-6 min-[900px]:top-[38px] min-[900px]:bottom-[108px] min-[900px]:mx-auto min-[900px]:max-w-[1180px] min-[900px]:grid-cols-2",
        )}
      >
        {/* Left half: the page on its board, with the front cover on the back of it */}
        <div
          ref={leafRef}
          className={cx(
            "relative flex min-h-0 min-w-0 flex-col min-[900px]:origin-right min-[900px]:rounded-l-[12px] min-[900px]:bg-(--bk-cover) min-[900px]:pt-[12px] min-[900px]:pb-[14px] min-[900px]:pl-[24px] min-[900px]:shadow-[0_8px_0_var(--bk-edge)]",
            side === "right" && "max-[899px]:hidden",
          )}
        >
          <div
            className={cx(
              "relative isolate flex min-h-0 flex-1 flex-col overflow-y-auto rounded-[8px] bg-sheet p-[18px]",
              "min-[900px]:rounded-[5px_48%_48%_5px/5px_17px_17px_5px] min-[900px]:pt-[24px] min-[900px]:pr-[clamp(58px,7vw,100px)] min-[900px]:pb-[18px] min-[900px]:pl-[38px]",
              "min-[900px]:bg-[linear-gradient(to_right,var(--book-paper)_78%,color-mix(in_srgb,var(--book-paper-2)_70%,var(--book-paper))_90%,var(--book-paper-2))]",
              "min-[900px]:shadow-[-3px_1px_0_var(--book-paper-2),-4px_1px_0_var(--book-line),-7px_2px_0_var(--book-paper-2),-8px_2px_0_var(--book-line),-11px_3px_0_var(--book-paper-2),-12px_3px_0_var(--book-line)]",
            )}
          >
            {left}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[12px] right-0 bottom-[14px] hidden w-[90px] mix-blend-multiply min-[900px]:block"
            style={{ background: `linear-gradient(90deg, ${FOLD})` }}
          />
          {/* mirrored, because it is only seen once the half has turned over */}
          <div
            ref={coverRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 hidden -scale-x-100 place-items-center rounded-r-[12px] bg-(--bk-cover) p-10 text-center font-display text-2xl font-semibold text-cream opacity-0 before:absolute before:inset-[22px] before:rounded-[6px] before:border-2 before:border-cream/55 min-[900px]:grid"
          >
            <span className="min-w-0 break-words">{txt(label)}</span>
          </div>
        </div>

        {/* Right half */}
        <div
          className={cx(
            "relative flex min-h-0 min-w-0 flex-col min-[900px]:rounded-r-[12px] min-[900px]:bg-(--bk-cover) min-[900px]:pt-[12px] min-[900px]:pr-[24px] min-[900px]:pb-[14px] min-[900px]:shadow-[0_8px_0_var(--bk-edge)]",
            side === "left" && "max-[899px]:hidden",
          )}
        >
          <div
            className={cx(
              "relative isolate flex min-h-0 flex-1 flex-col overflow-y-auto rounded-[8px] bg-sheet p-[18px]",
              "min-[900px]:rounded-[48%_5px_5px_48%/17px_5px_5px_17px] min-[900px]:pt-[24px] min-[900px]:pr-[38px] min-[900px]:pb-[18px] min-[900px]:pl-[clamp(58px,7vw,100px)]",
              "min-[900px]:bg-[linear-gradient(to_left,var(--book-paper)_78%,color-mix(in_srgb,var(--book-paper-2)_70%,var(--book-paper))_90%,var(--book-paper-2))]",
              "min-[900px]:shadow-[3px_1px_0_var(--book-paper-2),4px_1px_0_var(--book-line),7px_2px_0_var(--book-paper-2),8px_2px_0_var(--book-line),11px_3px_0_var(--book-paper-2),12px_3px_0_var(--book-line)]",
            )}
          >
            <TurnSlot.Provider value={slot}>{right}</TurnSlot.Provider>
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[12px] bottom-[14px] left-0 hidden w-[90px] mix-blend-multiply min-[900px]:block"
            style={{ background: `linear-gradient(270deg, ${FOLD})` }}
          />
          {/* where BookPage puts its turning sheet: exactly over the page, and free to swing across the left one */}
          <div
            ref={setSlot}
            aria-hidden="true"
            className="pointer-events-none absolute top-[12px] right-[24px] bottom-[14px] left-0 hidden min-[900px]:block"
          />
        </div>

        <button
          type="button"
          onClick={onClose}
          className={cx(
            "absolute top-[10px] right-[12px] z-[5] min-h-[44px] cursor-pointer rounded-[9px] px-3 font-body text-base font-medium text-ink transition-colors hover:underline hover:underline-offset-4 focus-visible:underline focus-visible:underline-offset-4 focus-visible:outline-none min-[900px]:top-[22px] min-[900px]:right-[32px]",
          )}
        >
          {txt(closeLabel)}
        </button>
      </div>
    </div>
  );
}
