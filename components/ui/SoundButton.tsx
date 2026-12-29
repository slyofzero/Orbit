"use client";
// Hover quick-controls + full Sounds popover for the corner sound button.
// Hovering shows the hotkey badge (Ctrl+.), a live Volume slider (no need to click just to adjust volume!), and a
// quick Play/Pause button. Clicking opens the full Sounds popover.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DockSounds } from "@/components/dockIcons";
import { IconPauseFill, IconPlay, IconVolume, IconVolumeMute } from "@/components/icons";
import { Cassette, type CassetteColour } from "@/components/rooftop/Cassette";
import { iconButtonClass } from "@/components/ui/Button";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { useDismiss } from "@/components/utils/useDismiss";
import { playAmbient, setAmbientLevel, stopAmbient, useAmbient } from "@/lib/ambient";
import { SOUND_KEY, keyText } from "@/lib/hotkeys";
import { setLocalLibraryVolume, toggleLocalLibraryPlay, useLocalLibrary } from "@/lib/localLibrary";
import { pickSongWithLayers, setLayerInMix, soundById } from "@/lib/sounds";

const GAP = 10; // px between the button and the panel
const DESKTOP_LEFT = 22; // px from the left edge on desktop
const EDGE = 12; // px kept from the window edges on phones
const HOVER_CLOSE_MS = 180; // brief grace period so moving the pointer onto the hover slider keeps it open

const FEATURED_SONGS: readonly { id: string; colour: CassetteColour; label: string }[] = [
  { id: "lofi-fire-place", colour: "brick", label: "Fire place" },
  { id: "lofi-snow-drift", colour: "pond", label: "Snow drift" },
  { id: "lofi-childhood", colour: "glow", label: "Childhood" },
  { id: "lofi-april-showers", colour: "leaf", label: "April showers" },
];

const AROUND_YOU: readonly { id: string; label: string }[] = [
  { id: "light-rain", label: "Rain" },
  { id: "crickets", label: "Crickets" },
  { id: "campfire", label: "Fire" },
  { id: "dawn-birds", label: "Birds" },
];

const AROUND_YOU_IDS = AROUND_YOU.map((item) => item.id);

/** `side`: where the panel opens; it goes to the other one where there is no room. `className`: the button's look. */
export function SoundButton({
  playing,
  onToggle,
  volume,
  onVolume,
  onAllSounds,
  side = "top",
  mac = false,
  className,
}: {
  playing: boolean;
  onToggle: () => void;
  volume: number;
  onVolume: (v: number) => void;
  onAllSounds?: () => void;
  side?: "top" | "bottom";
  mac?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrap = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const hoverCard = useRef<HTMLDivElement>(null);
  const inside = useMemo(() => [wrap], []);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, inside);

  const ambient = useAmbient();
  const local = useLocalLibrary();
  const showHover = hovered && !open;
  const anyPlaying = playing || local.playing;
  const keys = keyText(SOUND_KEY, mac);

  const cancelHoverClose = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };
  const openHover = () => {
    cancelHoverClose();
    setHovered(true);
  };
  const scheduleHoverClose = () => {
    cancelHoverClose();
    closeTimer.current = setTimeout(() => setHovered(false), HOVER_CLOSE_MS);
  };
  useEffect(() => () => cancelHoverClose(), []);

  const changeVolume = (v: number) => {
    onVolume(v);
    setLocalLibraryVolume(v);
  };

  const toggleQuick = () => {
    if (local.activeTrackId && (local.playing || !ambient.playing)) toggleLocalLibraryPlay();
    else onToggle();
  };

  const toggleSong = (id: string) => {
    const next = pickSongWithLayers(ambient.mix, ambient.playing, id, AROUND_YOU_IDS);
    if (next.playing) playAmbient(next.mix);
    else stopAmbient();
  };

  const changeLayer = (id: string, level: number) => {
    setAmbientLevel(id, level);
    const next = setLayerInMix(ambient.mix, ambient.playing, id, level);
    if (next.playing) playAmbient(next.mix);
    else stopAmbient();
  };

  // Position the hover mini-card in the top layer
  useLayoutEffect(() => {
    const el = hoverCard.current;
    const a = wrap.current;
    if (!showHover || !el || !a) return;
    try {
      el.showPopover();
    } catch {
      // no Popover API fallback
    }
    const place = () => {
      const r = a.getBoundingClientRect();
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const up = side === "top" ? r.top - GAP - h >= EDGE : r.bottom + GAP + h > window.innerHeight - EDGE;
      const left = Math.max(EDGE, Math.min(window.innerWidth - w - EDGE, r.left + r.width / 2 - w / 2));
      el.style.left = `${left}px`;
      el.style.top = `${Math.max(EDGE, up ? r.top - GAP - h : r.bottom + GAP)}px`;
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
        // already hidden
      }
    };
  }, [showHover, side]);

  // Position the full popover
  useLayoutEffect(() => {
    const el = panel.current;
    const a = wrap.current;
    if (!open || !el || !a) return;
    try {
      el.showPopover();
    } catch {
      // no Popover API fallback
    }
    const place = () => {
      const r = a.getBoundingClientRect();
      const narrow = window.innerWidth < 900;
      const above = r.top - GAP - el.offsetHeight;
      const below = r.bottom + GAP;
      const up = !narrow && (side === "top" ? above >= EDGE : below + el.offsetHeight > window.innerHeight - EDGE);
      const left = narrow
        ? Math.max(EDGE, Math.min(window.innerWidth - el.offsetWidth - EDGE, r.right - el.offsetWidth))
        : DESKTOP_LEFT;
      el.style.left = `${left}px`;
      el.style.top = `${Math.max(EDGE, up ? above : below)}px`;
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
      onPointerEnter={openHover}
      onPointerLeave={scheduleHoverClose}
    >
      <button
        type="button"
        className={cx(
          !className && iconButtonClass("md", "outline", !anyPlaying),
          !className &&
            anyPlaying &&
            "bg-glow text-book-ink hover:bg-glow/90 hover:text-book-ink focus-visible:bg-glow/90",
          className,
        )}
        aria-label="Ambient sounds"
        aria-expanded={open}
        aria-pressed={anyPlaying}
        aria-keyshortcuts={SOUND_KEY.replace("Mod", mac ? "Meta" : "Control")}
        onClick={() => {
          setHovered(false);
          if (onAllSounds) onAllSounds();
          else setOpen((v) => !v);
        }}
      >
        <DockSounds />
      </button>

      <div
        role="tooltip"
        aria-hidden={!showHover}
        onMouseEnter={openHover}
        onMouseLeave={scheduleHoverClose}
        className={cx(
          "absolute bottom-full left-0 z-50 w-[240px] pb-2 transition-[opacity,transform] duration-200 ease-out max-[899px]:top-full max-[899px]:right-0 max-[899px]:bottom-auto max-[899px]:left-auto max-[899px]:pt-2 max-[899px]:pb-0",
          showHover ? "pointer-events-auto translate-y-0 opacity-100" : "pointer-events-none translate-y-1 opacity-0",
        )}
      >
        <div className="grid min-w-0 gap-2 overflow-hidden rounded-[12px] border border-line bg-sheet p-2.5 text-left font-body text-ink shadow-[0_8px_24px_-8px_rgb(0_0_0/0.55)]">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <button
              type="button"
              onClick={toggleQuick}
              className="inline-flex min-w-0 cursor-pointer items-center gap-1.5 rounded-[7px] border-0 bg-sheet-2 px-2 py-1 text-[13px] font-semibold text-ink hover:bg-line"
            >
              {anyPlaying ? (
                <IconPauseFill className="size-3.5 shrink-0" />
              ) : (
                <IconPlay className="size-3.5 shrink-0" />
              )}
              <span className="truncate">{txt(anyPlaying ? "Pause audio" : "Play audio")}</span>
            </button>
            <span className="shrink-0 rounded-[5px] bg-sheet-2 px-1.5 py-0.5 font-mono text-[11px] font-medium text-gray">
              {keys}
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
              onChange={(e) => changeVolume(Number(e.target.value))}
              className="block h-5 w-full min-w-0 cursor-pointer accent-accent focus-visible:outline-none"
            />
            <span className="w-9 shrink-0 text-right font-mono text-[12px] text-ink tabular-nums">{volume}%</span>
          </label>
        </div>
      </div>

      {open && (
        <div
          ref={panel}
          popover="manual"
          role="dialog"
          aria-label="Sounds"
          className="fixed inset-auto z-[2147483647] m-0 w-[min(350px,calc(100vw-24px))] max-h-[calc(100vh-160px)] animate-tip-in overflow-y-auto rounded-[14px] bg-sheet px-6 py-[22px] text-left font-body text-ink shadow-[0_6px_0_var(--wood-dark)]"
        >
          <h2 className="m-0 mb-2 font-display text-[28px] leading-[1.12] font-semibold text-ink">{txt("Sounds")}</h2>

          <div className="grid">
            {FEATURED_SONGS.map(({ id, colour, label }) => {
              const s = soundById(id);
              if (!s) return null;
              const isPlaying = ambient.playing && ambient.mix.includes(id);
              return (
                <Cassette
                  key={id}
                  name={label}
                  colour={colour}
                  playing={isPlaying}
                  onToggle={() => toggleSong(id)}
                  className={cx(
                    "-mx-2 w-[calc(100%+16px)] rounded-[9px] bg-transparent px-2 py-[7px] shadow-none ring-0 hover:bg-sheet-2 focus-visible:bg-sheet-2",
                    isPlaying && "bg-sheet-2",
                  )}
                />
              );
            })}
          </div>

          <label className="mt-1 grid min-h-[44px] grid-cols-[96px_1fr] items-center text-[16px] text-ink">
            <span>{txt("Music")}</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={volume}
              aria-label="Music"
              onChange={(e) => changeVolume(Number(e.target.value))}
              className="h-7 w-full cursor-pointer accent-accent focus-visible:outline-none"
            />
          </label>

          <h3 className="m-0 mt-5 mb-1.5 font-display text-[20px] leading-[1.12] font-semibold text-ink">
            {txt("Around you")}
          </h3>

          <div className="grid">
            {AROUND_YOU.map(({ id, label }) => {
              const active = ambient.playing && ambient.mix.includes(id);
              const level = active ? (ambient.levels[id] ?? 1) : 0;
              return (
                <label key={id} className="grid min-h-[44px] grid-cols-[96px_1fr] items-center text-[16px] text-ink">
                  <span>{txt(label)}</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={level}
                    aria-label={label}
                    onChange={(e) => changeLayer(id, Number(e.target.value))}
                    className="h-7 w-full cursor-pointer accent-accent focus-visible:outline-none"
                  />
                </label>
              );
            })}
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="m-0 text-[13px] leading-snug text-gray">{txt("Songs by HoliznaCC0 (CC0).")}</p>
            {onAllSounds && (
              <button
                type="button"
                className="cursor-pointer border-0 bg-transparent p-0 font-body text-[13px] font-semibold text-accent underline underline-offset-2 hover:text-ink"
                onClick={() => {
                  setOpen(false);
                  onAllSounds();
                }}
              >
                {txt("All sounds & playlists")}
              </button>
            )}
          </div>
        </div>
      )}
    </span>
  );
}
