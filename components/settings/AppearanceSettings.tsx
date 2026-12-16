"use client";
// Settings → Appearance: theme, cosmic events (on / only when asked / off), the background stars, the study buddy.
// Each saves the moment it changes.

import { Segmented, Switch, ThemeToggle } from "@/components/ui";
import { SettingRow as Row } from "@/components/settings/SettingRow";
import { useSaveSetting } from "@/components/settings/useSaveSetting";
import type { Settings } from "@/lib/settings";

export function AppearanceSettings({ s }: { s: Settings }) {
  const set = useSaveSetting();
  return (
    <div>
      <Row title="Theme" about="Light, dark, or the same as your device.">
        <ThemeToggle />
      </Row>
      <Row
        title="Cosmic events"
        about="Space scenes that play behind the page now and then, or when you press the sparkle button. If your computer slows down or gets warm, choose **Only when I ask** or **Off**."
      >
        <Segmented
          label="Cosmic events"
          value={s.cosmic as "on" | "asked" | "off"}
          onChange={(v) => set("cosmic", v)}
          segments={[
            { value: "on", label: "On" },
            { value: "asked", label: "Only when I ask" },
            { value: "off", label: "Off" },
          ]}
        />
      </Row>
      <Row title="Background stars" about="The faint stars twinkling behind every page. On by default.">
        <Switch
          label={s.ambient === "off" ? "Off" : "On"}
          checked={s.ambient !== "off"}
          onChange={(on) => set("ambient", on ? "on" : "off")}
        />
      </Row>
      <Row title="Study buddy" about="The little companion in the side rail.">
        <Switch
          label={s.buddy === "off" ? "Off" : "On"}
          checked={s.buddy !== "off"}
          onChange={(on) => set("buddy", on ? "on" : "off")}
        />
      </Row>
    </div>
  );
}
