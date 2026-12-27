"use client";
// The ambient sounds' button in the rail dock: a click plays or stops them. While the pointer is on it (or the keyboard
// is) a small panel shows what a click does, its shortcut, and the volume, which can be dragged there. The panel is in
// the browser's top layer, like HotkeyTip, so the rounded dock doesn't cut it off.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { NavSound } from "@/components/navIcons";
import { Slider } from "@/components/ui/Slider";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { useDismiss } from "@/components/utils/useDismiss";
import { SOUND_KEY, keyText } from "@/lib/hotkeys";

const GAP = 6; // px between the button and the panel
const EDGE = 6; // px the panel keeps from the window's edges
const CLOSE_DELAY = 250; // ms: time to cross the gap

/** `side`: where the panel opens; it goes to the other one where there is no room. `className`: the button's look. */
export function SoundButton({
  playing,
  onToggle,
  volume,
  onVolume,
  side = "top",
  mac = false,
  className,
}: {
  playing: boolean;
  onToggle: () => void;
  volume: number;
  onVolume: (v: number) => void;
  side?: "top" | "bottom";
  mac?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inside = useMemo(() => [wrap], []);
  const close = useCallback(() => setOpen(false), []);
  const show = () => {
    clearTimeout(timer.current);
    setOpen(true);
  };
  const leave = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (!wrap.current?.matches(":hover")) setOpen(false);
    }, CLOSE_DELAY);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  useDismiss(open, close, inside);

  useLayoutEffect(() => {
    const el = panel.current;
    const a = wrap.current;
    if (!open || !el || !a) return;
    try {
      el.showPopover();
    } catch {
      // no Popover API: it still shows, fixed, with the big z-index
    }
    const place = () => {
      const r = a.getBoundingClientRect();
      const above = r.top - GAP - el.offsetHeight;
      const below = r.bottom + GAP;
      const up = side === "top" ? above >= EDGE : below + el.offsetHeight > window.innerHeight - EDGE;
      const left = r.left + r.width / 2 - el.offsetWidth / 2;
      el.style.left = `${Math.max(EDGE, Math.min(left, window.innerWidth - el.offsetWidth - EDGE))}px`;
      el.style.top = `${up ? above : below}px`;
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, side]);

  return (
    <span
      ref={wrap}
      className="relative inline-flex items-center align-middle"
      onPointerEnter={show}
      onPointerLeave={(e) => {
        if (e.pointerType === "touch") return; // a finger lifted: it stays until a tap elsewhere
        // still dragging the volume: wait until it is let go
        if (e.buttons) window.addEventListener("pointerup", leave, { once: true });
        else leave();
      }}
      onFocus={(e) => e.target.matches(":focus-visible") && show()}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && leave()}
    >
      <button
        type="button"
        className={cx(className, playing && "bg-accent-soft/75 text-accent")}
        aria-label="Ambient sounds"
        aria-pressed={playing}
        aria-keyshortcuts={SOUND_KEY.replace("Mod", mac ? "Meta" : "Control")}
        onClick={onToggle}
      >
        <NavSound />
      </button>
      {open && (
        <span
          ref={panel}
          popover="manual"
          className="fixed inset-auto z-[2147483647] m-0 grid w-[212px] animate-tip-in gap-2 overflow-visible rounded-xl border border-line bg-sheet px-3 py-2.5 text-left font-body text-ink shadow-[0_6px_18px_-8px_rgb(0_0_0/0.45)]"
        >
          <span className="flex items-center justify-between gap-2 text-[0.78rem] leading-none font-semibold">
            {txt(playing ? "Stop the sounds" : "Play sounds")}
            <span className="rounded-[3px] bg-sheet-2 px-1.5 py-[3px] font-mono text-[0.68rem] font-medium text-gray">
              {keyText(SOUND_KEY, mac)}
            </span>
          </span>
          <Slider label="Sound volume" step={5} unit="%" value={volume} onChange={onVolume} />
        </span>
      )}
    </span>
  );
}
