"use client";
// The round button group at the foot of the side rail: the ambient sounds (SoundButton: a click plays or stops them,
// hovering it shows their volume) and Settings (hovering it shows a HotkeyTip with its shortcut, Ctrl+,). Same look as
// ThemeToggle's compact switch. Settings alone in the rail looks like a menu item instead, as wide as the scene and the
// menu above it, so it doesn't float there as a lone circle.

import { useEffect, useState } from "react";
import { NavSettings } from "@/components/navIcons";
import { cx } from "@/components/utils/cx";
import { HotkeyTip } from "@/components/ui/HotkeyTip";
import { SoundButton } from "@/components/ui/SoundButton";
import { SETTINGS_KEY, isMac, keyText } from "@/lib/hotkeys";

const DOCK_BTN =
  "grid h-10 w-9 cursor-pointer place-items-center text-ink transition-colors duration-200 hover:bg-hi hover:text-black [&_svg]:size-5 [&_svg]:overflow-visible [&_svg]:transition-transform [&_svg]:duration-300 active:[&_svg]:scale-80";

/** Settings on its own in the rail (desktop only; a phone keeps the round button in the corner). */
const ALONE =
  "min-[761px]:flex min-[761px]:h-14 min-[761px]:w-full min-[761px]:flex-col min-[761px]:items-center min-[761px]:justify-center min-[761px]:gap-1 min-[761px]:rounded-[14px] min-[761px]:text-gray min-[761px]:hover:bg-sheet-2/60 min-[761px]:hover:text-ink min-[761px]:[&_svg]:size-6";

/** `onSettings` opens the settings. `sound` adds the sounds' button on its left: whether they play, what a click does and
 *  their volume. `tip`: where the hints open: `top` (default, the dock at the foot of the rail) or `bottom` (the dock in
 *  the top-right corner). `rail`: it stands at the foot of the side rail, so Settings alone is drawn as a menu item. */
export function RailDock({
  onSettings,
  sound,
  tip = "top",
  rail = false,
}: {
  onSettings: () => void;
  sound?: { playing: boolean; onToggle: () => void; volume: number; onVolume: (v: number) => void };
  tip?: "top" | "bottom";
  rail?: boolean;
}) {
  const alone = rail && !sound;
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(isMac(navigator.userAgent)), []);
  return (
    <span
      className={cx(
        "inline-flex overflow-hidden rounded-full border-[1.5px] border-line bg-sheet/70 max-[760px]:bg-sheet",
        alone && "min-[761px]:flex min-[761px]:rounded-[14px] min-[761px]:border-0 min-[761px]:bg-transparent",
      )}
    >
      {sound && (
        <SoundButton
          {...sound}
          side={tip}
          mac={mac}
          className={`${DOCK_BTN} border-r-[1.5px] border-line [&_svg]:translate-x-[1.5px]`}
        />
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
}
