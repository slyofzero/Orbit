"use client";
// Unified bottom-left mini-player shown in place of the Sound button whenever ANY audio is active
// (Orbit Songs, Orbit Ambient Audio, OR an imported local track/playlist). One consistent look everywhere.
// Hovering anywhere on the bar opens a seamless volume card directly above it (no gap, stays open while dragging).

import { useEffect, useRef, useState } from "react";
import {
  IconPauseFill,
  IconPlay,
  IconRepeat,
  IconShuffle,
  IconSkip,
  IconSkipBack,
  IconVolume,
  IconVolumeMute,
  IconX,
} from "@/components/icons";
import { IconButton } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import {
  cycleAmbientLoop,
  nextAmbient,
  playAmbient,
  prevAmbient,
  seekAmbient,
  stopAmbient,
  toggleAmbientShuffle,
  useAmbient,
} from "@/lib/ambient";
import { SOUND_KEY, keyText } from "@/lib/hotkeys";
import {
  cycleLocalLoop,
  nextLocalLibraryTrack,
  prevLocalLibraryTrack,
  readLastAudio,
  seekLocalLibrary,
  setLocalLibraryVolume,
  stopLocalLibrary,
  toggleLocalLibraryPlay,
  toggleLocalShuffle,
  useLocalLibrary,
} from "@/lib/localLibrary";
import { autoplayName, mixName, soundById } from "@/lib/sounds";

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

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

  const lastAudio = typeof window !== "undefined" ? readLastAudio() : null;
  const lastAmbientSound =
    lastAudio?.source === "ambient" && lastAudio.soundId ? (soundById(lastAudio.soundId) ?? null) : null;
  const localTrack = local.tracks.find((t) => t.id === local.activeTrackId) ?? null;

  const isAmbient = ambient.playing || (!local.playing && lastAudio?.source === "ambient" && Boolean(lastAmbientSound));
  const isLocal = !isAmbient && Boolean(localTrack);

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
  const loopMode = isLocal ? local.loop : ambient.loop;
  const shuffleOn = isLocal ? local.shuffle : ambient.shuffle;
  const curTime = isLocal
    ? local.currentTime
    : ambient.playing
      ? ambient.currentTime
      : lastAudio?.source === "ambient"
        ? (lastAudio.positionSec ?? 0)
        : 0;
  const totalTime = isLocal ? local.duration : ambient.playing ? ambient.duration : (lastAmbientSound?.song ?? 0);
  const hasProgress = totalTime > 0;
  const progressPct = hasProgress ? Math.min(100, Math.max(0, (curTime / totalTime) * 100)) : 0;
  const handleSeek = (val: number) => {
    if (isLocal) seekLocalLibrary(val);
    else if (ambient.playing) seekAmbient(val);
    else if (lastAmbientSound) {
      playAmbient([lastAmbientSound.id]);
      // Seek applies once buffer decodes; state updates immediately on next tick.
    }
  };
  const seekAtPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!hasProgress) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    handleSeek(frac * totalTime);
  };
  const title = isLocal
    ? localTrack!.name
    : ambient.playing
      ? mixName(ambient.mix) || "Orbit audio"
      : (lastAmbientSound?.name ?? "Orbit audio");
  const subtitle = loopMode === "off" ? "Loop: Off" : loopMode === "all" ? "Loop: All" : "Loop: One";
  const hoverStatus = isLocal
    ? `${subtitle} · Shuffle: ${shuffleOn ? "On" : "Off"} · Autoplay: ${local.autoplay ? "On" : "Off"}`
    : ambient.auto
      ? `${subtitle} · Shuffle: ${shuffleOn ? "On" : "Off"} · Autoplay · ${autoplayName(ambient.auto)}`
      : `${subtitle} · Shuffle: ${shuffleOn ? "On" : "Off"}`;

  const handleVolume = (v: number) => {
    onVolume(v);
    setLocalLibraryVolume(v);
  };
  const handlePlayToggle = () => {
    if (isLocal) toggleLocalLibraryPlay();
    else if (!ambient.playing && lastAmbientSound) playAmbient([lastAmbientSound.id]);
    else onToggleAmbient();
  };
  const handleStop = () => {
    if (isLocal) stopLocalLibrary();
    else {
      stopAmbient();
      if (typeof window !== "undefined") window.localStorage.removeItem("orbit.audio.last");
    }
  };
  const handlePrev = () => {
    if (isLocal) prevLocalLibraryTrack();
    else prevAmbient();
  };
  const handleNext = () => {
    if (isLocal) nextLocalLibraryTrack();
    else nextAmbient();
  };
  const handleShuffle = () => {
    if (isLocal) toggleLocalShuffle();
    else toggleAmbientShuffle();
  };
  const handleLoop = () => {
    if (isLocal) cycleLocalLoop();
    else cycleAmbientLoop();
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

      <div className="relative inline-flex h-[46px] max-w-[360px] items-center gap-1 overflow-hidden rounded-[13px] border border-line bg-sheet px-2 shadow-[0_4px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)] max-[899px]:h-[44px] max-[899px]:max-w-[245px]">
        {hasProgress && (
          <div
            role="slider"
            tabIndex={0}
            aria-label="Seek position"
            aria-valuemin={0}
            aria-valuemax={Math.round(totalTime)}
            aria-valuenow={Math.round(curTime)}
            title={`${fmtSec(curTime)} / ${fmtSec(totalTime)}`}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDragging(true);
              seekAtPointer(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) seekAtPointer(e);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") handleSeek(Math.min(totalTime, curTime + 5));
              else if (e.key === "ArrowLeft") handleSeek(Math.max(0, curTime - 5));
            }}
            className="group absolute right-0 bottom-0 left-0 z-10 flex h-3 cursor-pointer items-end focus-visible:outline-none"
          >
            <div className="h-[3px] w-full bg-sheet-2 transition-[height] duration-150 group-hover:h-[5px]">
              <div
                className="h-full bg-accent transition-[width] duration-150 ease-linear"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
        <IconButton label="Previous track" size="sm" onClick={handlePrev}>
          <IconSkipBack className="size-3.5" />
        </IconButton>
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
        <IconButton label="Next track" size="sm" onClick={handleNext}>
          <IconSkip className="size-3.5" />
        </IconButton>

        <button
          type="button"
          onClick={onOpenSounds}
          title={title}
          className="grid min-w-0 flex-1 cursor-pointer border-0 bg-transparent p-0 px-1 text-left"
        >
          <span className="truncate text-[12.5px] leading-tight font-bold text-ink">{title}</span>
          <span className="truncate text-[10.5px] leading-tight text-gray">{subtitle}</span>
        </button>

        <IconButton
          label={shuffleOn ? "Shuffle: On" : "Shuffle: Off"}
          size="sm"
          variant={shuffleOn ? "outline" : "ghost"}
          onClick={handleShuffle}
          className={shuffleOn ? "text-accent" : "text-gray"}
        >
          <IconShuffle on={shuffleOn} className="size-4" />
        </IconButton>
        <IconButton
          label={subtitle}
          size="sm"
          variant={loopMode !== "off" ? "outline" : "ghost"}
          onClick={handleLoop}
          className={loopMode !== "off" ? "text-accent" : "text-gray"}
        >
          <IconRepeat mode={loopMode} className="size-4" />
        </IconButton>
        <IconButton label="Stop audio" size="sm" onClick={handleStop}>
          <IconX className="size-3.5" />
        </IconButton>
      </div>
    </span>
  );
}
