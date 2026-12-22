"use client";
// HotkeyTip: a slim hint with a button's name and its keyboard shortcut ("Settings  Ctrl+,"). Its own component, not
// Tooltip: it is a thin strip in the page's own colours (light in light theme, dark in dark), with no arrow, shown as
// soon as the pointer is on the button or the keyboard focuses it, and hidden on click. Like Tooltip's bubble it opens
// in the browser's top layer (`popover`), so no rounded or clipped parent (the rail dock) cuts it off.

import {
  cloneElement,
  isValidElement,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type RefObject,
} from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export type HotkeySide = "top" | "bottom" | "left" | "right";

const GAP = 6; // px between the button and the hint
const EDGE = 6; // px the hint keeps from the window's edges
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

function Hint({
  id,
  anchor,
  side,
  label,
  keys,
}: {
  id: string;
  anchor: RefObject<HTMLElement | null>;
  side: HotkeySide;
  label: string;
  keys: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const a = anchor.current;
    if (!el || !a) return;
    try {
      el.showPopover();
    } catch {
      // no Popover API: it still shows, fixed, with the big z-index
    }
    const place = () => {
      const r = a.getBoundingClientRect();
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const across = side === "top" || side === "bottom";
      const left = across
        ? clamp(r.left + r.width / 2 - w / 2, EDGE, window.innerWidth - w - EDGE)
        : side === "left"
          ? r.left - GAP - w
          : r.right + GAP;
      const top = across
        ? side === "top"
          ? r.top - GAP - h
          : r.bottom + GAP
        : clamp(r.top + r.height / 2 - h / 2, EDGE, window.innerHeight - h - EDGE);
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      try {
        el.hidePopover();
      } catch {
        // already hidden or unsupported
      }
    };
  }, [anchor, side]);
  return (
    <span
      ref={ref}
      id={id}
      role="tooltip"
      popover="manual"
      className={cx(
        "pointer-events-none fixed inset-auto z-[2147483647] m-0 inline-flex w-max animate-tip-in items-center gap-1.5 overflow-visible",
        "rounded-[5px] border border-line bg-sheet py-[3px] pr-[3px] pl-2 font-body text-[0.74rem] leading-none font-semibold whitespace-nowrap text-ink",
        "shadow-[0_6px_18px_-8px_rgb(0_0_0/0.45)]",
      )}
    >
      {txt(label)}
      <span className="rounded-[3px] bg-sheet-2 px-1.5 py-[3px] font-mono text-[0.68rem] font-medium text-gray">
        {keys}
      </span>
    </span>
  );
}

/** Wraps ONE focusable element. `keys`: what to press, as text ("Ctrl+,": `keyText` in lib/hotkeys.ts). */
export function HotkeyTip({
  label,
  keys,
  side = "top",
  className,
  children,
}: {
  label: string;
  keys: string;
  side?: HotkeySide;
  className?: string;
  children: ReactElement<{ "aria-describedby"?: string }>;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const child = isValidElement(children)
    ? cloneElement(children, { "aria-describedby": open ? id : undefined })
    : children;
  return (
    <span
      ref={wrap}
      className={cx("relative inline-flex items-center align-middle", className)}
      onPointerEnter={() => setOpen(true)}
      onPointerLeave={() => setOpen(false)}
      onPointerDown={() => setOpen(false)}
      onFocus={(e) => setOpen(e.currentTarget.matches(":has(:focus-visible)"))}
      onBlur={() => setOpen(false)}
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
    >
      {child}
      {open && <Hint id={id} anchor={wrap} side={side} label={label} keys={keys} />}
    </span>
  );
}
