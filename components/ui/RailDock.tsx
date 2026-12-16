"use client";
// The round button group at the foot of the side rail: the "cosmic event" sparkle (only where one can play, and
// not when cosmic events are turned off) and Settings (hovering it shows a HotkeyTip with its shortcut, Ctrl+,).
// Same look as ThemeToggle's compact switch.

import { useEffect, useState } from "react";
import { IconSettings, IconSparkle } from "@/components/icons";
import { HotkeyTip, type HotkeySide } from "@/components/ui/HotkeyTip";
import { SETTINGS_KEY, isMac, keyText } from "@/lib/hotkeys";

const DOCK_BTN =
  "grid h-10 w-9 cursor-pointer place-items-center text-ink transition-colors duration-200 hover:bg-hi hover:text-black [&_svg]:size-5 [&_svg]:transition-transform [&_svg]:duration-300 active:[&_svg]:scale-80";

/** `onSettings` opens the settings; with `onCosmic` the sparkle button shows too. `tip`: where the gear's HotkeyTip
 *  (its name and shortcut) opens: `top` (default, the dock at the foot of the rail) or `bottom` (the dock in
 *  the top-right corner). */
export function RailDock({
  onSettings,
  onCosmic,
  tip = "top",
}: {
  onSettings: () => void;
  onCosmic?: () => void;
  tip?: HotkeySide;
}) {
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(isMac(navigator.userAgent)), []);
  return (
    <span className="inline-flex overflow-hidden rounded-full border-[1.5px] border-line bg-sheet/70 glass-blur">
      {onCosmic && (
        <button
          type="button"
          className={`${DOCK_BTN} border-r-[1.5px] border-line`}
          aria-label="Trigger a cosmic event"
          title="Trigger a cosmic event"
          onClick={onCosmic}
        >
          <IconSparkle />
        </button>
      )}
      <HotkeyTip label="Settings" keys={keyText(SETTINGS_KEY, mac)} side={tip}>
        <button
          type="button"
          className={`${DOCK_BTN} hover:[&_svg]:rotate-45`}
          aria-label="Settings"
          aria-keyshortcuts={SETTINGS_KEY.replace("Mod", mac ? "Meta" : "Control")}
          onClick={onSettings}
        >
          <IconSettings />
        </button>
      </HotkeyTip>
    </span>
  );
}
