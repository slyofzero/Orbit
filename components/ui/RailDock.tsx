"use client";
// The round button group at the foot of the side rail: the "cosmic event" sparkle (only where one can play, and
// not when cosmic events are turned off) and Settings. Same look as ThemeToggle's compact switch.

import { IconSettings, IconSparkle } from "@/components/icons";

const DOCK_BTN =
  "grid h-10 w-9 cursor-pointer place-items-center text-ink transition-colors duration-200 hover:bg-hi hover:text-black [&_svg]:size-5 [&_svg]:transition-transform [&_svg]:duration-300 active:[&_svg]:scale-80";

/** `onSettings` opens the settings; with `onCosmic` the sparkle button shows too. */
export function RailDock({ onSettings, onCosmic }: { onSettings: () => void; onCosmic?: () => void }) {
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
      <button
        type="button"
        className={`${DOCK_BTN} hover:[&_svg]:rotate-45`}
        aria-label="Settings"
        title="Settings"
        onClick={onSettings}
      >
        <IconSettings />
      </button>
    </span>
  );
}
