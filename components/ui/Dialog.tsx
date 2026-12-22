"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { IconButton } from "@/components/ui/Button";
import { Heading } from "@/components/ui/Heading";
import { IconX } from "@/components/icons";
import { GLOW, SparkleBadge, type Glow } from "@/components/ui/Special";
import { txt } from "@/components/utils/txt";
import { cx } from "@/components/utils/cx";

const CLOSE_MS = 200; // must match --animate-dialog-out in styles/animations/dialog.css
const reducedMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// open: fade + rise in over a frosted backdrop; data-closing (set below while it fades out): the reverse
const OPENING = "[&[open]:not([data-closing])]:backdrop:animate-fade-in";
const CLOSING = "[&[open][data-closing]]:backdrop:animate-fade-out";

/** Modal dialog on the native <dialog>: traps focus, closes on Esc and on a click outside. Dialogs can stack (one
 *  opened from inside another): each Esc closes only the topmost.
 *  Opens with a fade + rise over a frosted backdrop, and closes with the reverse.
 *  `special` = animated gradient border, gradient title and a sparkle badge (celebrations);
 *  `glow` = how strongly it glows (low · medium · high, default medium);
 *  `shake` = shakes a little as it opens (a warning that needs attention, e.g. leaving a mock's full screen);
 *  `locked` = it can't be closed (no X, Esc or click outside): only for something that must be finished first;
 *  `size`: `md` (default, 520px) · `wide` (760px: a long form, e.g. v1's question editor) · `xl` (960px: a sidebar and a panel, e.g.
 *  Settings). */
export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  special = false,
  glow = "medium",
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
  special?: boolean;
  glow?: Glow;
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

  return (
    <dialog
      ref={ref}
      className={cx(
        "m-auto max-h-[calc(100vh-48px)] rounded-lg p-0 text-ink shadow-lg backdrop:frosted",
        size === "xl"
          ? "w-[min(960px,calc(100vw-32px))]"
          : size === "wide"
            ? "w-[min(760px,calc(100vw-32px))]"
            : "w-[min(520px,calc(100vw-32px))]",
        OPENING,
        CLOSING,
        special
          ? cx(
              "special-border border-2 [&[open]:not([data-closing])]:animate-dialog-in-flow [&[open][data-closing]]:animate-dialog-out-flow",
              GLOW[glow],
            )
          : cx(
              "border border-line bg-sheet/85 glass-blur [&[open][data-closing]]:animate-dialog-out",
              shake
                ? "[&[open]:not([data-closing])]:animate-dialog-shake"
                : "[&[open]:not([data-closing])]:animate-dialog-in",
            ),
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
      <div className="flex items-center gap-3 px-5 pt-[18px]">
        {special && <SparkleBadge />}
        <Heading level={2} id={titleId} special={special} className="min-w-0 flex-1 text-[1.25rem]">
          {title}
        </Heading>
        {!locked && (
          <IconButton label="Close" onClick={close}>
            <IconX />
          </IconButton>
        )}
      </div>
      <div className="grid gap-3 px-5 pt-3.5 pb-[18px]">{txt(children)}</div>
      {footer && <div className="flex flex-wrap justify-end gap-2.5 border-t border-line-2 px-5 py-3.5">{footer}</div>}
    </dialog>
  );
}
