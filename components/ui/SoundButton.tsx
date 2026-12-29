"use client";
// The ambient sounds' button in the corner dock: a click opens the Sounds panel matching the rooftop mockup:
// bg-sheet, radius 14, 350px wide, 22px from the left and 10px above the buttons. Contains the title, four song rows
// (no background tiles behind them), the Music slider, "Around you" with four sliders (Rain, Crickets, Fire, Birds),
// and one credit line. A slider at 0 = that sound is off. The four nature sounds may always play together with a song.

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DockSounds } from "@/components/dockIcons";
import { Cassette, type CassetteColour } from "@/components/rooftop/Cassette";
import { iconButtonClass } from "@/components/ui/Button";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { useDismiss } from "@/components/utils/useDismiss";
import { playAmbient, setAmbientLevel, stopAmbient, useAmbient } from "@/lib/ambient";
import { SOUND_KEY } from "@/lib/hotkeys";
import { pickSongWithLayers, setLayerInMix, soundById } from "@/lib/sounds";

const GAP = 10; // px between the button and the panel
const DESKTOP_LEFT = 22; // px from the left edge on desktop
const EDGE = 12; // px kept from the window edges on phones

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
  onAllSounds?: () => void;
  side?: "top" | "bottom";
  mac?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const inside = useMemo(() => [wrap], []);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, inside);

  const ambient = useAmbient();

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
    <span ref={wrap} className="relative inline-flex items-center align-middle">
      <button
        type="button"
        className={cx(
          !className && iconButtonClass("md", "outline", !playing),
          !className && playing && "bg-glow text-book-ink hover:brightness-95 focus-visible:brightness-95",
          className,
        )}
        aria-label="Ambient sounds"
        aria-expanded={open}
        aria-pressed={playing}
        aria-keyshortcuts={SOUND_KEY.replace("Mod", mac ? "Meta" : "Control")}
        onClick={() => setOpen((v) => !v)}
      >
        <DockSounds />
      </button>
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
              onChange={(e) => onVolume(Number(e.target.value))}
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

          <p className="m-0 mt-2 text-[14px] leading-snug text-gray">
            {txt("Songs by HoliznaCC0, free to use (CC0).")}
          </p>
        </div>
      )}
    </span>
  );
}
