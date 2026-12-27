"use client";
// The round button group at the foot of the side rail: the "cosmic event" comet (only where one can play, and
// not when cosmic events are turned off) and Settings (hovering it shows a HotkeyTip with its shortcut, Ctrl+,).
// With `onSound` a button of its own sits above them (under them on a phone, clear of the page's heading): the planet
// with headphones, for the ambient sounds (lib/ambient.ts). Same look as ThemeToggle's compact switch. Settings alone in
// the rail looks like a menu item instead, as wide as the scene and the menu above it, so it doesn't float there as a
// lone circle.

import { useEffect, useState } from "react";
import { NavCosmic, NavSettings, NavSound } from "@/components/navIcons";
import { cx } from "@/components/utils/cx";
import { HotkeyTip, type HotkeySide } from "@/components/ui/HotkeyTip";
import { SETTINGS_KEY, SOUND_KEY, isMac, keyText } from "@/lib/hotkeys";

const DOCK_BTN =
  "grid h-10 w-9 cursor-pointer place-items-center text-ink transition-colors duration-200 hover:bg-hi hover:text-black [&_svg]:size-5 [&_svg]:overflow-visible [&_svg]:transition-transform [&_svg]:duration-300 active:[&_svg]:scale-80";

/** Settings on its own in the rail (desktop only; a phone keeps the round button in the corner). */
const ALONE =
  "min-[761px]:flex min-[761px]:h-14 min-[761px]:w-full min-[761px]:flex-col min-[761px]:items-center min-[761px]:justify-center min-[761px]:gap-1 min-[761px]:rounded-[14px] min-[761px]:text-gray min-[761px]:hover:bg-sheet-2/60 min-[761px]:hover:text-ink min-[761px]:[&_svg]:size-6";

/** `onSound` plays or stops the ambient sounds (`sound` = they play). `onSettings` opens the settings; with `onCosmic`
 *  the sparkle button shows too. `tip`: where the gear's HotkeyTip (its name and shortcut) opens: `top` (default, the dock at the foot of the rail) or `bottom` (the dock in
 *  the top-right corner). `rail`: it stands at the foot of the side rail, so Settings alone is drawn as a menu item. */
export function RailDock({
  onSettings,
  onCosmic,
  onSound,
  sound = false,
  tip = "top",
  rail = false,
}: {
  onSettings: () => void;
  onCosmic?: () => void;
  onSound?: () => void;
  sound?: boolean;
  tip?: HotkeySide;
  rail?: boolean;
}) {
  const alone = rail && !onCosmic;
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(isMac(navigator.userAgent)), []);
  const dock = (
    <span
      className={cx(
        "inline-flex overflow-hidden rounded-full border-[1.5px] border-line bg-sheet/70 max-[760px]:bg-sheet",
        alone && "min-[761px]:flex min-[761px]:rounded-[14px] min-[761px]:border-0 min-[761px]:bg-transparent",
      )}
    >
      {onCosmic && (
        <button
          type="button"
          className={`${DOCK_BTN} border-r-[1.5px] border-line`}
          aria-label="Trigger a cosmic event"
          title="Trigger a cosmic event"
          onClick={onCosmic}
        >
          <NavCosmic />
        </button>
      )}
      <HotkeyTip
        label="Settings"
        keys={keyText(SETTINGS_KEY, mac)}
        side={tip}
        className={alone ? "min-[761px]:w-full" : undefined}
      >
        <button
          type="button"
          className={cx(DOCK_BTN, alone && ALONE)}
          aria-label="Settings"
          aria-keyshortcuts={SETTINGS_KEY.replace("Mod", mac ? "Meta" : "Control")}
          onClick={onSettings}
        >
          <NavSettings />
          {alone && (
            <span className="hidden text-[0.78rem] leading-tight font-semibold min-[761px]:block">Settings</span>
          )}
        </button>
      </HotkeyTip>
    </span>
  );
  if (!onSound) return dock;
  const name = sound ? "Stop the ambient sounds" : "Play ambient sounds";
  return (
    <span className="relative inline-flex flex-col items-center gap-1.5">
      <span className="inline-flex overflow-hidden rounded-full border-[1.5px] border-line bg-sheet/70 max-[760px]:absolute max-[760px]:top-full max-[760px]:right-0 max-[760px]:mt-1 max-[760px]:bg-sheet">
        <HotkeyTip label={name} keys={keyText(SOUND_KEY, mac)} side={tip}>
          <button
            type="button"
            className={cx(DOCK_BTN, "min-[761px]:w-[73px]", sound && "bg-accent-soft/75 text-accent")}
            aria-label="Ambient sounds"
            aria-pressed={sound}
            aria-keyshortcuts={SOUND_KEY.replace("Mod", mac ? "Meta" : "Control")}
            onClick={onSound}
          >
            <NavSound />
          </button>
        </HotkeyTip>
      </span>
      {dock}
    </span>
  );
}
