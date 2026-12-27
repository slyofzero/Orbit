"use client";
// The Settings dialog, opened from the gear at the foot of the side rail or with Ctrl+, (components/app/AppFrame.tsx).
// Everything about Settings lives in components/settings/:
//   SettingsDialog       this frame: the sidebar of groups (a row on top on narrow screens) and one panel
//   AppearanceSettings   theme, cosmic events, the background stars, the study buddy
//   StudySettings        your name, day end, lock hour, mistakes, study style
//   SoundSettings        the library of ambient sounds, their volume and mixing
//   VideoSettings        how videos start: speed, captions, caption size, full screen
//   DataSettings         backup (ExportSettings: what the export holds; DailyBackupSettings), plan, start fresh
//   HotkeySettings       every keyboard shortcut, from lib/hotkeys.ts
//   SettingRow           a row (what it does on the left, its control on the right) and a group's title
//   SettingControls      the only buttons, dropdowns and text boxes Settings uses, all in one look
//   useSaveSetting       saves one setting at once and shows its error
// Every setting is a row of table `settings`; its key, default and check are in lib/settings.ts. Switches, dropdowns
// and choices save the moment they change, in every open tab; only text boxes wait for a Save. The table is in the
// backup, so Export carries them all. The theme also stays in the browser (lib/theme.ts), since it is needed before
// the database opens.

import { useState } from "react";
import { Dialog, Tabs, useToast } from "@/components/ui";
import { IconBook, IconDatabase, IconHeadphones, IconKeyboard, IconPalette, IconPlay } from "@/components/icons";
import { AppearanceSettings } from "@/components/settings/AppearanceSettings";
import { DataSettings } from "@/components/settings/DataSettings";
import { HotkeySettings } from "@/components/settings/HotkeySettings";
import { SoundSettings } from "@/components/settings/SoundSettings";
import { StudySettings, type StudyDraft } from "@/components/settings/StudySettings";
import { VideoSettings } from "@/components/settings/VideoSettings";
import { txt } from "@/components/utils/txt";
import { useQuery } from "@/lib/db/client";

/** Every tab is this tall (the dialog never changes size); a longer one scrolls inside. Short windows: less. */
const PANEL_HEIGHT = "min(620px, calc(100vh - 200px))";

export type SettingsTab = "appearance" | "study" | "sounds" | "videos" | "data" | "hotkeys";
const TABS = [
  { value: "appearance" as const, label: "Appearance", icon: <IconPalette /> },
  { value: "study" as const, label: "Study", icon: <IconBook /> },
  { value: "sounds" as const, label: "Sounds", icon: <IconHeadphones /> },
  { value: "videos" as const, label: "Videos", icon: <IconPlay /> },
  { value: "data" as const, label: "Data", icon: <IconDatabase /> },
  { value: "hotkeys" as const, label: "Hotkeys", icon: <IconKeyboard /> },
];
const SIDE_TABS = TABS.map((t) => ({
  value: t.value,
  label: (
    <>
      {t.icon}
      {txt(t.label)}
    </>
  ),
}));

/** `tab` is held outside, so something can open the dialog on its own group (the "Choose" of a sound's toast). */
export function SettingsDialog({
  open,
  onClose,
  tab,
  onTab,
}: {
  open: boolean;
  onClose: () => void;
  tab: SettingsTab;
  onTab: (tab: SettingsTab) => void;
}) {
  const toast = useToast();
  const settings = useQuery("settings.all").data;
  const [draft, setDraft] = useState<StudyDraft>({});

  // closing drops an unsaved draft, so the dialog always opens on what is saved
  const close = () => {
    if (Object.keys(draft).length) toast("Your Study changes weren't saved.", "neutral");
    setDraft({});
    onClose();
  };

  return (
    <Dialog open={open} onClose={close} title="Settings" size="xl" className="bg-sheet/92!">
      <div className="grid grid-cols-[12rem_minmax(0,1fr)] gap-5 max-[560px]:grid-cols-1 max-[560px]:gap-3">
        <div className="-mb-[18px] -ml-5 rounded-tr-xl rounded-bl-lg border-t border-r border-line-2 bg-pad/25 px-3 pt-2 pb-[18px] max-[560px]:mb-0 max-[560px]:ml-0 max-[560px]:rounded-xl max-[560px]:border max-[560px]:p-2">
          <Tabs label="Settings" tabs={SIDE_TABS} value={tab} onChange={onTab} shape="side" />
        </div>
        {/* one fixed height for every group, so the dialog doesn't jump when you switch; a longer one scrolls inside */}
        <div
          className="-mr-5 min-w-0 overflow-x-hidden overflow-y-auto pr-5 [scrollbar-gutter:stable] max-[560px]:-ml-5 max-[560px]:pl-5"
          style={{ height: PANEL_HEIGHT }}
        >
          {settings && tab === "appearance" && <AppearanceSettings s={settings} onLeave={close} />}
          {settings && tab === "study" && <StudySettings s={settings} draft={draft} setDraft={setDraft} />}
          {settings && tab === "sounds" && <SoundSettings s={settings} />}
          {settings && tab === "videos" && <VideoSettings s={settings} />}
          {tab === "data" && <DataSettings onLeave={close} />}
          {tab === "hotkeys" && <HotkeySettings />}
        </div>
      </div>
    </Dialog>
  );
}
