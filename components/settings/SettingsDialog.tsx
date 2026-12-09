"use client";
// The Settings dialog, opened from the gear at the foot of the side rail (components/app/AppFrame.tsx). Three tabs:
//   Appearance  theme, cosmic events (on / only when asked / off), the background stars, the study buddy
//   Study       your name, when the plan's day ends, when today's plan locks, when mistakes come back
//   Data        export, import, daily backup, change plan, reset milestones, start fresh (DataSettings)
// Every setting is a row of table `settings` (keys, defaults and checks in lib/settings.ts) and applies at once, in
// every open tab. The table is in the backup, so Export progress carries them all. The theme also stays in the
// browser (lib/theme.ts), since it is needed before the database opens.

import { useEffect, useState, type ReactNode } from "react";
import { Dialog, Dropdown, Segmented, Switch, Tabs, Text, TextField, ThemeToggle, useToast } from "@/components/ui";
import { DataSettings } from "@/components/settings/DataSettings";
import { useMutation, useQuery } from "@/lib/db/client";
import { LOCK_HOUR, LOCK_MIN, LOCK_NEVER, lockLabel } from "@/lib/dashboard";
import { DAY_END_MAX, DAY_ENDS_AT } from "@/lib/dates";
import { REVISIT_DEFAULT } from "@/lib/mistakes";
import {
  NAME_MAX,
  REVISIT_DAYS_MAX,
  REVISIT_DAYS_MIN,
  dayEndLabel,
  type SettingKey,
  type Settings,
} from "@/lib/settings";

/** Every tab is this tall (the dialog never changes size); a longer one scrolls inside. Short windows: less. */
const PANEL_HEIGHT = "min(520px, calc(100vh - 220px))";

type TabName = "appearance" | "study" | "data";
const TABS = [
  { value: "appearance" as const, label: "Appearance" },
  { value: "study" as const, label: "Study" },
  { value: "data" as const, label: "Data" },
];

const DAY_ENDS = Array.from({ length: DAY_END_MAX + 1 }, (_, h) => ({
  value: String(h),
  label: `${dayEndLabel(h)}${h === DAY_ENDS_AT ? " (default)" : ""}`,
}));
const LOCKS = Array.from({ length: LOCK_NEVER - LOCK_MIN + 1 }, (_, i) => {
  const h = LOCK_MIN + i;
  return {
    value: String(h),
    label: h === LOCK_NEVER ? "Never (only past days lock)" : `${lockLabel(h)}${h === LOCK_HOUR ? " (default)" : ""}`,
  };
});
const REVISIT = Array.from({ length: REVISIT_DAYS_MAX - REVISIT_DAYS_MIN + 1 }, (_, i) => {
  const n = REVISIT_DAYS_MIN + i;
  return { value: String(n), label: `${n} day${n === 1 ? "" : "s"}${n === REVISIT_DEFAULT ? " (default)" : ""}` };
});

/** One setting: what it is and what it does on the left, its control on the right (stacked on narrow screens). */
function Row({ title, about, children }: { title: string; about: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-b border-line-2 py-3 last:border-b-0 max-[560px]:grid-cols-1">
      <div className="grid gap-0.5">
        <Text as="span" className="font-semibold">
          {title}
        </Text>
        <Text as="span" variant="small">
          {about}
        </Text>
      </div>
      <div className="justify-self-end max-[560px]:justify-self-start">{children}</div>
    </div>
  );
}

function Appearance({ s, set }: { s: Settings; set: (k: SettingKey, v: string) => void }) {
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

function Study({ s, set }: { s: Settings; set: (k: SettingKey, v: string) => void }) {
  const toast = useToast();
  const [name, setName] = useState(s.name);
  const { run } = useMutation("settings.set");

  // the box follows the saved name (a change in another tab, or an import)
  useEffect(() => setName(s.name), [s.name]);

  const saveName = async () => {
    if (name.trim() === s.name) return;
    const r = await run({ key: "name", value: name });
    if (!r) return; // the hook already showed the error
    if (!r.ok) return toast(r.error, "error");
    toast(r.value ? `Hello, **${r.value}**! The greeting uses your name now.` : "Name removed.", "success");
  };

  return (
    <div>
      <Row title="Your name" about="The dashboard greets you with it.">
        <TextField
          aria-label="Your name"
          placeholder="Optional"
          maxLength={NAME_MAX}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => void saveName()}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
      </Row>
      <Row
        title="The day ends at"
        about={`Until then the day before is still **Today**: you can finish its tasks and keep your streak. Pick **Midnight** to end days on the dot.`}
      >
        <Dropdown options={DAY_ENDS} value={s.day_ends_at} onChange={(v) => set("day_ends_at", v)} />
      </Row>
      <Row
        title="Today's plan locks at"
        about="After this hour today's tasks and linked questions can't be edited or unlinked, so the plan stays honest. You can still tick tasks and solve questions. Past days are always locked."
      >
        <Dropdown options={LOCKS} value={s.lock_hour} onChange={(v) => set("lock_hour", v)} />
      </Row>
      <Row
        title="Mistakes come back after"
        about="When you don't pick a date for a day's mistakes, they come back this many days after the day (or its last tick). Dates you picked stay as they are."
      >
        <Dropdown options={REVISIT} value={s.revisit_days} onChange={(v) => set("revisit_days", v)} />
      </Row>
    </div>
  );
}

export function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [tab, setTab] = useState<TabName>("appearance");
  const settings = useQuery("settings.all").data;
  const { run } = useMutation("settings.set");

  const set = async (key: SettingKey, value: string) => {
    const r = await run({ key, value });
    if (r && !r.ok) toast(r.error, "error");
  };

  return (
    <Dialog open={open} onClose={onClose} title="Settings" size="wide">
      <Tabs label="Settings" tabs={TABS} value={tab} onChange={setTab} shape="underline" />
      {/* one fixed height for every tab, so the dialog doesn't jump when you switch; a longer tab scrolls inside */}
      <div
        className="-mx-5 overflow-x-hidden overflow-y-auto px-5 [scrollbar-gutter:stable]"
        style={{ height: PANEL_HEIGHT }}
      >
        {settings && tab === "appearance" && <Appearance s={settings} set={set} />}
        {settings && tab === "study" && <Study s={settings} set={set} />}
        {tab === "data" && <DataSettings onLeave={onClose} />}
      </div>
    </Dialog>
  );
}
