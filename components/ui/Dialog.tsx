"use client";
import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from "react";
import { DialogMural } from "@/components/ui/DialogMural";
import { Heading } from "@/components/ui/Heading";
import { txt } from "@/components/utils/txt";
import { cx } from "@/components/utils/cx";

const CLOSE_MS = 200; // must match --animate-dialog-out in styles/animations/dialog.css
const reducedMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// open: fade + rise in over a plain dark veil; data-closing (set below while it fades out): the reverse
const OPENING =
  "[&[open]:not([data-closing])]:backdrop:animate-fade-in [&[open]:not([data-closing])]:backdrop:[animation-duration:200ms]";
const CLOSING = "[&[open][data-closing]]:backdrop:animate-fade-out";

const DOT_GRID =
  "bg-[radial-gradient(color-mix(in_srgb,var(--color-line)_75%,transparent)_1.3px,transparent_1.6px)] bg-[length:22px_22px]";

/** Modal dialog on the native <dialog>: traps focus, closes on Esc and on a click outside. Dialogs can stack (one
 *  opened from inside another): each Esc closes only the topmost.
 *  Opens with a fade + rise over a plain dark veil, and closes with the reverse.
 *  `tint` = CSS colour for the header band (`--tc`), default `#77496c`;
 *  `special` = the same with an accent header band when no `tint` is given;
 *  `shake` = shakes a little as it opens (a warning that needs attention, e.g. leaving a mock's full screen);
 *  `locked` = it can't be closed (no Close button, Esc or click outside): only for something that must be finished first;
 *  `size`: `md` (default, 560px) · `wide` (760px: a long form, e.g. v1's question editor) · `xl` (940px: a sidebar and a panel, e.g.
 *  Settings). */
export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  tint,
  special = false,
  shake = false,
  locked = false,
  size = "md",
  className,
}: {
  open: boolean;
  onClose?: () => void; // left out only when `locked`
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  tint?: string;
  special?: boolean;
  shake?: boolean;
  locked?: boolean;
  size?: "md" | "wide" | "xl";
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const close = () => {
    if (!locked) onClose?.();
  };
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open) {
      delete d.dataset.closing; // reopened while still closing: just stay open
      if (!d.open) d.showModal();
      return;
    }
    if (!d.open) return;
    if (reducedMotion()) {
      d.close();
      return;
    }
    d.dataset.closing = ""; // play the fade-out, then really close
    const t = setTimeout(() => {
      delete d.dataset.closing;
      d.close();
    }, CLOSE_MS);
    return () => clearTimeout(t);
  }, [open]);

  const headerColour = tint ?? (special ? "var(--color-accent)" : "#77496c");
  const useAccentText = special && !tint;

  return (
    <dialog
      ref={ref}
      style={{ "--tc": headerColour } as CSSProperties}
      className={cx(
        "m-auto max-h-[calc(100vh-32px)] overflow-hidden rounded-[14px] border-0 bg-sheet p-0 text-ink shadow-[0_6px_0_var(--wood-dark)] backdrop:bg-[#0b1020a8] open:flex open:flex-col",
        "max-sm:mx-0 max-sm:mt-auto max-sm:mb-0 max-sm:max-h-[94vh] max-sm:w-full max-sm:max-w-none max-sm:rounded-t-[16px] max-sm:rounded-b-none max-sm:shadow-none",
        size === "xl"
          ? "w-[min(940px,calc(100vw-32px))]"
          : size === "wide"
            ? "w-[min(760px,calc(100vw-32px))]"
            : "w-[min(560px,calc(100vw-32px))]",
        OPENING,
        CLOSING,
        "[&[open][data-closing]]:animate-dialog-out",
        shake
          ? "[&[open]:not([data-closing])]:animate-dialog-shake [&[open]:not([data-closing])]:[animation-duration:200ms,500ms]"
          : "[&[open]:not([data-closing])]:animate-dialog-in [&[open]:not([data-closing])]:[animation-duration:200ms]",
        className,
      )}
      aria-labelledby={titleId}
      // Esc. React passes `cancel` and `close` up through dialogs opened inside this one (a confirm over Settings),
      // so each dialog acts only on its own: one Esc closes only the topmost dialog.
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        close();
      }}
      // the browser closed it itself (an Esc it wouldn't let us cancel): tell the owner, so its state matches
      onClose={(e) => {
        if (e.target !== e.currentTarget || !open) return;
        if (locked) e.currentTarget.showModal();
        else close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }} // click on the backdrop
    >
      <header
        className={cx(
          "relative shrink-0 overflow-hidden bg-[var(--tc)] px-[100px] pt-[18px] pb-[14px] pl-6 transition-[background-color] duration-300 max-sm:px-[90px] max-sm:pt-4 max-sm:pb-2.5 max-sm:pl-4",
          useAccentText ? "text-on-accent" : "text-[#fff8ea]",
        )}
      >
        <DialogMural />
        <Heading
          level={2}
          id={titleId}
          className={cx(
            "relative min-w-0 font-display text-[28px]! leading-[1.12] font-semibold break-words",
            useAccentText ? "text-on-accent!" : "text-[#fff8ea]!",
          )}
        >
          {title}
        </Heading>
        {!locked && (
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className={cx(
              "absolute top-2.5 right-2.5 min-h-[44px] cursor-pointer rounded-[9px] px-3 text-[16px] font-medium transition-colors duration-150 focus-visible:outline-none",
              useAccentText
                ? "text-on-accent hover:bg-on-accent/15 focus-visible:bg-on-accent/15"
                : "text-[#fff8ea] hover:bg-white/15 focus-visible:bg-white/15",
            )}
          >
            Close
          </button>
        )}
      </header>
      <div
        className={cx(
          "grid min-h-0 flex-1 content-start gap-3 overflow-y-auto px-6 pt-4 pb-5 max-sm:px-4 max-sm:pb-[18px]",
          DOT_GRID,
        )}
      >
        {txt(children)}
      </div>
      {footer && (
        <footer className="flex shrink-0 flex-wrap justify-end gap-2.5 border-t-2 border-line px-6 pt-[13px] pb-[18px] max-sm:px-4 max-sm:py-3 max-sm:pb-4">
          {footer}
        </footer>
      )}
    </dialog>
  );
}
