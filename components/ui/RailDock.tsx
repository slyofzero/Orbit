"use client";
// The corner buttons at the bottom left, in line with the menu: Settings and the sounds. Under 900px they stand in
// the top-right corner, left of SceneDock's two. Hints open upwards at the bottom, downwards at the top.

import { useEffect, useState } from "react";
import { DockSettings } from "@/components/dockIcons";
import { cx } from "@/components/utils/cx";
import { HotkeyTip } from "@/components/ui/HotkeyTip";
import { FloatingMusicDock } from "@/components/ui/FloatingMusicDock";
import { SoundButton } from "@/components/ui/SoundButton";
import { SETTINGS_KEY, isMac, keyText } from "@/lib/hotkeys";
import { readLastAudio } from "@/lib/lastAudio";
import { useLocalLibrary } from "@/lib/localLibrary";

const CORNER_BTN_BASE =
  "grid size-[46px] cursor-pointer place-items-center rounded-[13px] transition-colors duration-150 focus-visible:outline-none [&_svg]:size-[23px] [&_svg]:overflow-visible max-[899px]:size-[44px]";

/** A square corner button: dark wood beside the menu, plain on the sky under 900px. Shared with SceneDock. */
export const CORNER_BTN = cx(
  CORNER_BTN_BASE,
  "bg-wood-dark text-[#ecd6bf] shadow-[0_4px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)] hover:bg-wood hover:text-[#fff8ea] focus-visible:bg-wood focus-visible:text-[#fff8ea]",
  "max-[899px]:bg-transparent max-[899px]:text-on-sky max-[899px]:shadow-none max-[899px]:hover:bg-on-sky/13 max-[899px]:hover:text-on-sky max-[899px]:focus-visible:bg-on-sky/13 max-[899px]:focus-visible:text-on-sky",
);

/** The active state of a square corner button (e.g. audio playing): warm glow with dark ink, high contrast in both
 *  light and dark themes and on hover. */
export const CORNER_BTN_ON = cx(
  CORNER_BTN_BASE,
  "bg-glow text-book-ink shadow-[0_4px_0_color-mix(in_srgb,var(--glow)_65%,black)] hover:bg-glow/90 hover:text-book-ink focus-visible:bg-glow/90 focus-visible:text-book-ink",
  "max-[899px]:bg-glow max-[899px]:text-book-ink max-[899px]:shadow-none max-[899px]:hover:bg-glow/90 max-[899px]:hover:text-book-ink",
);

/** `onSettings` opens the settings. `sound` adds the sounds' button beside it: whether they play, what a click does and
 *  their volume. `tip`: where the hints open: `top` (default; flips to `bottom` automatically under 900px when in the
 *  top-right corner) or `bottom` (always downwards, e.g. onboarding). `rail`: kept for compatibility. */
export function RailDock({
  onSettings,
  onSoundsOnly,
  sound,
  tip = "top",
}: {
  onSettings?: () => void;
  /** Used in strict practice mode: opens only the Sounds panel without exposing other Settings tabs. */
  onSoundsOnly?: () => void;
  sound?: { playing: boolean; onToggle: () => void; volume: number; onVolume: (v: number) => void };
  tip?: "top" | "bottom";
  rail?: boolean;
}) {
  const [mac, setMac] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const local = useLocalLibrary();
  const [hasLastAmbient, setHasLastAmbient] = useState(false);
  useEffect(() => {
    setMac(isMac(navigator.userAgent));
    const mq = window.matchMedia("(max-width: 899px)");
    setNarrow(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setNarrow(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  useEffect(() => {
    const last = readLastAudio();
    setHasLastAmbient(Boolean(last?.source === "ambient" && last.soundId));
  }, [sound?.playing, local.playing, local.activeTrackId]);
  const hintSide = tip === "bottom" || narrow ? "bottom" : "top";
  const openSounds =
    onSoundsOnly ??
    (onSettings
      ? () => {
          window.dispatchEvent(new CustomEvent("orbit:settings-tab", { detail: "sounds" }));
          onSettings();
        }
      : undefined);
  return (
    <span className="inline-flex items-center gap-1.5 max-[899px]:gap-0.5">
      {onSettings && (
        <HotkeyTip label="Settings" keys={keyText(SETTINGS_KEY, mac)} side={hintSide}>
          <button
            type="button"
            className={CORNER_BTN}
            aria-label="Settings"
            aria-keyshortcuts={SETTINGS_KEY.replace("Mod", mac ? "Meta" : "Control")}
            onClick={onSettings}
          >
            <DockSettings />
          </button>
        </HotkeyTip>
      )}
      {sound &&
        (local.activeTrackId || sound.playing || hasLastAmbient ? (
          <FloatingMusicDock
            volume={sound.volume}
            onVolume={sound.onVolume}
            onToggleAmbient={sound.onToggle}
            mac={mac}
            onOpenSounds={openSounds ?? (() => {})}
          />
        ) : (
          <SoundButton
            {...sound}
            onAllSounds={openSounds}
            side={hintSide}
            mac={mac}
            className={sound.playing ? CORNER_BTN_ON : CORNER_BTN}
          />
        ))}
    </span>
  );
}
