"use client";
// Settings → Appearance: theme, cosmic events (on / only when asked / off), the background stars, the study buddy.
// Each saves the moment it changes. "Play one now" closes the dialog (`onLeave`), so the event can be seen.

import { Button, Pill, Segmented, Switch, ThemeToggle } from "@/components/ui";
import { NavCosmic } from "@/components/navIcons";
import { SettingRow as Row } from "@/components/settings/SettingRow";
import { useSaveSetting } from "@/components/settings/useSaveSetting";
import { useCosmicRequest } from "@/lib/global";
import { COSMIC_LOCKED, type CosmicMode, type Settings } from "@/lib/settings";

export function AppearanceSettings({ s, onLeave }: { s: Settings; onLeave: () => void }) {
  const set = useSaveSetting();
  const cosmic = useCosmicRequest();
  return (
    <div>
      <Row title="Theme" about="Light, dark, or the same as your device.">
        <ThemeToggle />
      </Row>
      <Row
        title="Cosmic events"
        about={
          COSMIC_LOCKED
            ? "Space scenes that play behind the page. They're off for everyone for now, because they use more and more memory the longer Orbit stays open. They'll be back once that's fixed."
            : "Space scenes that play behind the page now and then, or when you press **Play one now**. If your computer slows down or gets warm, choose **Only when I ask** or **Off**."
        }
      >
        {COSMIC_LOCKED ? (
          <Pill>Off for now</Pill>
        ) : (
          <div className="grid justify-items-end gap-2 max-[560px]:justify-items-start">
            <Segmented
              label="Cosmic events"
              value={s.cosmic as CosmicMode}
              onChange={(v) => set("cosmic", v)}
              segments={[
                { value: "on", label: "On" },
                { value: "asked", label: "Only when I ask" },
                { value: "off", label: "Off" },
              ]}
            />
            {s.cosmic !== "off" && (
              <Button
                size="sm"
                variant="secondary"
                icon={<NavCosmic />}
                onClick={() => {
                  onLeave();
                  cosmic();
                }}
              >
                Play one now
              </Button>
            )}
          </div>
        )}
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
