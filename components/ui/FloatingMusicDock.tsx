"use client";
// Unified bottom-left mini-player shown in place of the Sound button whenever ANY audio is active
// (Orbit Songs, Orbit Ambient Audio, OR an imported local track/playlist). One consistent look everywhere.
// Hovering anywhere on the bar opens a seamless volume card directly above it (no gap, stays open while dragging).

import { useEffect, useRef, useState } from "react";
import {
  IconPauseFill,
  IconPlay,
  IconRepeat,
  IconSkip,
  IconSkipBack,
  IconVolume,
  IconVolumeMute,
  IconX,
} from "@/components/icons";
import { IconButton } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { nextAmbient, stopAmbient, useAmbient } from "@/lib/ambient";
import { SOUND_KEY, keyText } from "@/lib/hotkeys";
import {
  cycleLocalLoop,
  nextLocalLibraryTrack,
  prevLocalLibraryTrack,
  setLocalLibraryVolume,
  stopLocalLibrary,
  toggleLocalLibraryPlay,
  useLocalLibrary,
} from "@/lib/localLibrary";
import { autoplayName, mixName } from "@/lib/sounds";

const HOVER_CLOSE_MS = 350;

export function FloatingMusicDock({
  volume,
  onVolume,
  onToggleAmbient,
  onOpenSounds,
  mac = false,
}: {
  volume: number;
  onVolume: (v: number) => void;
  onToggleAmbient: () => void;
  onOpenSounds: () => void;
  mac?: boolean;
}) {
  const local = useLocalLibrary();
  const ambient = useAmbient();
  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const localTrack = local.tracks.find((t) => t.id === local.activeTrackId) ?? null;
  const isLocal = Boolean(localTrack) && (local.playing || !ambient.playing);
  const isAmbient = !isLocal && ambient.playing;

  const cancelClose = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };
  const openHover = () => {
    cancelClose();
    setHovered(true);
  };
  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => setHovered(false), HOVER_CLOSE_MS);
  };

  useEffect(() => {
    if (!dragging) return;
    const stop = () => setDragging(false);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, [dragging]);
  useEffect(() => () => cancelClose(), []);

  if (!isLocal && !isAmbient) return null;

  const showCard = hovered || dragging;
  const isPlaying = isLocal ? local.playing : ambient.playing;
  const title = isLocal ? localTrack!.name : mixName(ambient.mix) || "Orbit audio";
  const subtitle = isLocal
    ? local.loop === "off"
      ? "Loop: Off"
      : local.loop === "all"
        ? "Loop: All"
        : "Loop: One"
    : ambient.auto
      ? `Autoplay · ${autoplayName(ambient.auto)}`
      : "Ambient";
  const hoverStatus = isLocal
    ? `${subtitle} · Autoplay: ${local.autoplay ? "On" : "Off"}`
    : ambient.auto
      ? `Autoplay from ${autoplayName(ambient.auto)}`
      : "Ambient audio";

  const handleVolume = (v: number) => {
    onVolume(v);
    setLocalLibraryVolume(v);
  };
  const handlePlayToggle = () => {
    if (isLocal) toggleLocalLibraryPlay();
    else onToggleAmbient();
  };
  const handleStop = () => {
    if (isLocal) stopLocalLibrary();
    else stopAmbient();
  };

  return (
    <span className="relative inline-flex items-center" onMouseEnter={openHover} onMouseLeave={scheduleClose}>
      {/* Seamless hover bridge with smooth fade-in / fade-out */}
      <div
        role="tooltip"
        aria-hidden={!showCard}
        onMouseEnter={openHover}
        onMouseLeave={scheduleClose}
        className={cx(
          "absolute bottom-full left-0 z-50 w-[280px] pb-2 transition-[opacity,transform] duration-200 ease-out max-[899px]:top-full max-[899px]:right-0 max-[899px]:bottom-auto max-[899px]:left-auto max-[899px]:pt-2 max-[899px]:pb-0",
          showCard ? "pointer-events-auto translate-y-0 opacity-100" : "pointer-events-none translate-y-1 opacity-0",
        )}
      >
        <div className="grid min-w-0 gap-2 overflow-hidden rounded-[12px] border border-line bg-sheet p-3 text-left font-body text-ink shadow-[0_8px_24px_-8px_rgb(0_0_0/0.55)]">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div title={title} className="truncate text-[12.5px] font-bold text-ink">
                {title}
              </div>
              <div className="truncate text-[11px] text-gray">{hoverStatus}</div>
            </div>
            <span className="shrink-0 rounded-[5px] bg-sheet-2 px-1.5 py-0.5 font-mono text-[11px] font-medium text-gray">
              {keyText(SOUND_KEY, mac)}
            </span>
          </div>

          <label className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-[12px] font-semibold text-gray">
            <span className="shrink-0 text-ink">
              {volume === 0 ? <IconVolumeMute className="size-4" /> : <IconVolume className="size-4" />}
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={volume}
              aria-label="Volume"
              onPointerDown={() => setDragging(true)}
              onChange={(e) => handleVolume(Number(e.target.value))}
              className="block h-5 w-full min-w-0 cursor-pointer accent-accent focus-visible:outline-none"
            />
            <span className="w-9 shrink-0 text-right font-mono text-[12px] text-ink tabular-nums">{volume}%</span>
          </label>
        </div>
      </div>

      <div className="inline-flex h-[46px] max-w-[320px] items-center gap-1 rounded-[13px] border border-line bg-sheet px-2 shadow-[0_4px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)] max-[899px]:h-[44px] max-[899px]:max-w-[215px]">
        {isLocal && (
          <IconButton label="Previous track" size="sm" onClick={prevLocalLibraryTrack}>
            <IconSkipBack className="size-3.5" />
          </IconButton>
        )}
        <button
          type="button"
          onClick={handlePlayToggle}
          aria-label={isPlaying ? "Pause audio" : "Play audio"}
          className={cx(
            "grid size-8 shrink-0 cursor-pointer place-items-center rounded-[9px] border-0 transition-colors duration-150",
            isPlaying ? "bg-glow text-book-ink hover:bg-glow/90" : "bg-sheet-2 text-ink hover:bg-line",
          )}
        >
          {isPlaying ? <IconPauseFill className="size-3.5" /> : <IconPlay className="size-3.5" />}
        </button>
        {(isLocal || (isAmbient && ambient.auto)) && (
          <IconButton label="Next track" size="sm" onClick={isLocal ? nextLocalLibraryTrack : nextAmbient}>
            <IconSkip className="size-3.5" />
          </IconButton>
        )}

        <button
          type="button"
          onClick={onOpenSounds}
          title={title}
          className="grid min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 px-1 text-left"
        >
          <span className="truncate text-[12.5px] leading-tight font-bold text-ink">{title}</span>
          <span className="truncate text-[10.5px] leading-tight text-gray">{subtitle}</span>
        </button>

        {isLocal && (
          <IconButton
            label={subtitle}
            size="sm"
            variant={local.loop !== "off" ? "outline" : "ghost"}
            onClick={cycleLocalLoop}
            className={local.loop !== "off" ? "text-accent" : "text-gray"}
          >
            <IconRepeat mode={local.loop} className="size-4" />
          </IconButton>
        )}
        <IconButton label="Stop audio" size="sm" onClick={handleStop}>
          <IconX className="size-3.5" />
        </IconButton>
      </div>
    </span>
  );
}
