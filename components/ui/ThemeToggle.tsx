"use client";
// Light / System / Dark. Switching plays v1's ripple: the new theme spreads out in a circle from
// where you clicked (or from the focused button when using the keyboard).

import { useRef } from "react";
import { useTheme, type ThemeChoice } from "@/lib/global";
import { Segmented } from "@/components/ui/Segmented";
import { IconMonitor, IconMoon, IconSparkle, IconSun } from "@/components/icons";

const WOOD_BTN =
  "grid size-[46px] cursor-pointer place-items-center rounded-[14px] bg-wood-dark text-cream shadow-[0_5px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)] transition-[transform,background-color,box-shadow] duration-150 hover:bg-wood focus-visible:bg-wood focus-visible:outline-none active:translate-y-0.5 active:shadow-[0_3px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)] [&_svg]:size-5 [&_svg]:overflow-visible [&_svg]:transition-transform [&_svg]:duration-200 active:[&_svg]:scale-90";

/** `compact` = square dark wooden theme button: toggles strictly between light and dark mode on each click. With `onCosmic`
 *  it also shows the "cosmic event" button (only where a cosmic event can play). */
export function ThemeToggle({ compact = false, onCosmic }: { compact?: boolean; onCosmic?: () => void }) {
  const { theme, isDark, setTheme, toggleTheme } = useTheme();
  const pointer = useRef<{ x: number; y: number; at: number } | null>(null);

  const origin = () => {
    const p = pointer.current;
    if (p && Date.now() - p.at < 1000) return p; // a click just happened: start there
    const r = (document.activeElement as HTMLElement | null)?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: innerWidth / 2, y: 0 };
  };

  const pick = (c: ThemeChoice) => {
    if (c === theme) return;
    setTheme(c, origin());
  };

  const toggle = () => {
    toggleTheme(origin());
  };

  if (compact) {
    return (
      <span
        className="inline-flex items-center gap-2"
        onPointerDownCapture={(e) => {
          pointer.current = { x: e.clientX, y: e.clientY, at: Date.now() };
        }}
      >
        {onCosmic && (
          <button
            type="button"
            className={WOOD_BTN}
            aria-label="Trigger a cosmic event"
            title="Trigger a cosmic event"
            onClick={onCosmic}
          >
            <IconSparkle />
          </button>
        )}
        <button
          type="button"
          className={WOOD_BTN}
          aria-label={`Theme: ${isDark ? "Dark" : "Light"} (click for ${isDark ? "Light" : "Dark"})`}
          title={`Theme: ${isDark ? "Dark" : "Light"} (click for ${isDark ? "Light" : "Dark"})`}
          onClick={toggle}
        >
          {isDark ? <IconMoon /> : <IconSun />}
        </button>
      </span>
    );
  }

  return (
    <span
      className="inline-flex"
      onPointerDownCapture={(e) => {
        pointer.current = { x: e.clientX, y: e.clientY, at: Date.now() };
      }}
    >
      <Segmented
        label="Theme"
        value={theme}
        onChange={pick}
        segments={[
          { value: "light", label: "Light", icon: <IconSun /> },
          { value: "system", label: "System", icon: <IconMonitor /> },
          { value: "dark", label: "Dark", icon: <IconMoon /> },
        ]}
      />
    </span>
  );
}
