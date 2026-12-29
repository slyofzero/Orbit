"use client";
// The corner buttons at the bottom right (top right under 900px): day or night, and the places.

import { useEffect, useState } from "react";
import { PlacesDialog } from "@/components/app/PlacesDialog";
import { DockMoon, DockPlaces, DockSun } from "@/components/dockIcons";
import { CORNER_BTN } from "@/components/ui/RailDock";
import { HotkeyTip } from "@/components/ui/HotkeyTip";
import { useTheme } from "@/lib/global";

export function SceneDock() {
  const { isDark, toggleTheme } = useTheme();
  const [places, setPlaces] = useState(false);
  const [side, setSide] = useState<"top" | "bottom">("top");
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 899px)");
    const update = () => setSide(mq.matches ? "bottom" : "top");
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  const mode = isDark ? "Make it day" : "Make it night";
  return (
    <span className="inline-flex items-center gap-1.5 max-[899px]:gap-0.5">
      <HotkeyTip label={mode} side={side}>
        <button
          type="button"
          className={CORNER_BTN}
          aria-label={mode}
          onClick={(e) => {
            // the new light spreads out from the button
            const r = e.currentTarget.getBoundingClientRect();
            toggleTheme({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
          }}
        >
          {isDark ? <DockSun /> : <DockMoon />}
        </button>
      </HotkeyTip>
      <HotkeyTip label="Places" side={side}>
        <button type="button" className={CORNER_BTN} aria-label="Places" onClick={() => setPlaces(true)}>
          <DockPlaces />
        </button>
      </HotkeyTip>
      <PlacesDialog open={places} onClose={() => setPlaces(false)} />
    </span>
  );
}
