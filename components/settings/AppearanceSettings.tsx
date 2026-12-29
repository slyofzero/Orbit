"use client";
// Settings → Look: day or night (with ripple), place (opens PlacesDialog), and twinkling stars.
// Each saves the moment it changes.

import { useRef, useState } from "react";
import { PlacesDialog } from "@/components/app/PlacesDialog";
import { Button, Switch } from "@/components/ui";
import { IconFourStar, IconSun } from "@/components/icons";
import { SettingButton } from "@/components/settings/SettingControls";
import { SettingRow as Row } from "@/components/settings/SettingRow";
import { useSaveSetting } from "@/components/settings/useSaveSetting";
import { useTheme, type ThemeChoice } from "@/lib/global";
import type { Settings } from "@/lib/settings";
import { cx } from "@/components/utils/cx";

const THEME_OPTIONS: readonly { value: ThemeChoice; label: string }[] = [
  { value: "light", label: "Day" },
  { value: "dark", label: "Night" },
  { value: "system", label: "Like my device" },
];

export function AppearanceSettings({ s }: { s: Settings; onLeave?: () => void }) {
  const set = useSaveSetting();
  const { theme, setTheme } = useTheme();
  const [placesOpen, setPlacesOpen] = useState(false);
  const pointer = useRef<{ x: number; y: number; at: number } | null>(null);

  const origin = () => {
    const p = pointer.current;
    if (p && Date.now() - p.at < 1000) return p;
    const r = (document.activeElement as HTMLElement | null)?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: innerWidth / 2, y: 0 };
  };

  const pickTheme = (next: ThemeChoice) => {
    if (next === theme) return;
    setTheme(next, origin());
    void set("theme", next);
  };

  return (
    <div className="grid gap-[9px]">
      <Row icon={<IconSun />} tone="brick" title="Day or night" about="The whole rooftop changes with it.">
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Day or night"
          onPointerDownCapture={(e) => {
            pointer.current = { x: e.clientX, y: e.clientY, at: Date.now() };
          }}
        >
          {THEME_OPTIONS.map((opt) => {
            const on = theme === opt.value;
            return (
              <Button
                key={opt.value}
                size="sm"
                variant="secondary"
                shape="box"
                aria-pressed={on}
                className={cx(
                  "min-h-[42px] rounded-[11px] border-2 px-3.5 text-[16px] font-medium transition-colors",
                  on
                    ? "border-[color-mix(in_srgb,var(--tc)_60%,#fff)]! bg-[var(--tc)]! text-[#fff8ea]! shadow-none!"
                    : "border-line bg-sheet text-ink hover:border-gray",
                )}
                onClick={() => pickTheme(opt.value)}
              >
                {opt.label}
              </Button>
            );
          })}
        </div>
      </Row>

      <Row
        icon={<IconFourStar />}
        tone="brick"
        title="Place"
        about="Where you study. Each place has its own scene and sounds."
      >
        <SettingButton variant="strong" onClick={() => setPlacesOpen(true)}>
          Rooftop, change
        </SettingButton>
      </Row>

      <Row icon={<IconFourStar />} tone="brick" title="Twinkling stars" about="The small stars in the night sky.">
        <Switch
          label={s.ambient === "off" ? "Off" : "On"}
          checked={s.ambient !== "off"}
          onChange={(on) => set("ambient", on ? "on" : "off")}
        />
      </Row>

      <PlacesDialog open={placesOpen} onClose={() => setPlacesOpen(false)} />
    </div>
  );
}
