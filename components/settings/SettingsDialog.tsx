"use client";
// The Settings dialog, opened from the gear in the corner dock or with Ctrl+, (components/app/AppFrame.tsx).
// Six sections sit down the left side with a coloured 34px icon tile each (Look #a5432d, Study #3a6b52,
// Sounds #564a86, Videos #77496c, Data #3f6d87, Keys #86532d). The open section tints the Dialog header via `tint`.
// On phones (<700px) the list of sections is its own screen, with a wooden "< All settings" button to go back.

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Dialog, Heading, useToast } from "@/components/ui";
import { IconChevronLeft, IconDisk, IconKeyboard, IconMusic, IconPencil, IconPlay, IconSun } from "@/components/icons";
import { AppearanceSettings } from "@/components/settings/AppearanceSettings";
import { DataSettings } from "@/components/settings/DataSettings";
import { HotkeySettings } from "@/components/settings/HotkeySettings";
import { SoundSettings } from "@/components/settings/SoundSettings";
import { StudySettings, type StudyDraft } from "@/components/settings/StudySettings";
import { VideoSettings } from "@/components/settings/VideoSettings";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { useQuery } from "@/lib/db/client";

/** Every tab shares one height on desktop so the dialog never jumps when switching; a longer one scrolls inside. */
const PANEL_HEIGHT = "min(560px, calc(100vh - 180px))";

export type SettingsTab = "appearance" | "study" | "sounds" | "videos" | "data" | "hotkeys";

type TabDef = {
  value: SettingsTab;
  label: string;
  icon: ReactNode;
  colour: string;
};

const TABS: readonly TabDef[] = [
  { value: "appearance", label: "Look", icon: <IconSun />, colour: "#a5432d" },
  { value: "study", label: "Study", icon: <IconPencil />, colour: "#3a6b52" },
  { value: "sounds", label: "Sounds", icon: <IconMusic />, colour: "#564a86" },
  { value: "videos", label: "Videos", icon: <IconPlay />, colour: "#77496c" },
  { value: "data", label: "Data", icon: <IconDisk />, colour: "#3f6d87" },
  { value: "hotkeys", label: "Keys", icon: <IconKeyboard />, colour: "#86532d" },
];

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
  const [showList, setShowList] = useState(false);
  const active = TABS.find((t) => t.value === tab) ?? TABS[0];

  // Let the corner Sounds panel jump straight to Settings → Sounds without editing AppFrame.
  useEffect(() => {
    const onOpenTab = (e: Event) => {
      const next = (e as CustomEvent<SettingsTab>).detail;
      if (TABS.some((t) => t.value === next)) {
        onTab(next);
        setShowList(false);
      }
    };
    window.addEventListener("orbit:settings-tab", onOpenTab);
    return () => window.removeEventListener("orbit:settings-tab", onOpenTab);
  }, [onTab]);

  // closing drops an unsaved draft, so the dialog always opens on what is saved
  const close = () => {
    if (Object.keys(draft).length) toast("Your Study changes weren't saved.", "neutral");
    setDraft({});
    setShowList(false);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Settings"
      tint={active.colour}
      size="xl"
      className={cx(
        "w-[min(940px,calc(100vw-32px))] bg-sheet! max-sm:w-full",
        // Let our sidebar + scrolling panel fill the Dialog body edge-to-edge (preserving the dotted ground).
        "[&>div]:block [&>div]:overflow-hidden [&>div]:p-0",
      )}
    >
      <div
        className="grid grid-cols-[190px_minmax(0,1fr)] max-[699px]:grid-cols-1"
        style={{ height: PANEL_HEIGHT, "--tc": active.colour } as CSSProperties}
      >
        <nav
          aria-label="Settings"
          className={cx(
            "flex flex-col gap-1 overflow-y-auto border-r border-line px-3 py-4 max-[699px]:border-r-0 max-[699px]:px-4 max-[699px]:py-2",
            !showList && "max-[699px]:hidden",
          )}
        >
          {TABS.map((t) => {
            const on = t.value === tab;
            return (
              <button
                key={t.value}
                type="button"
                aria-current={on ? "true" : undefined}
                onClick={() => {
                  onTab(t.value);
                  setShowList(false);
                }}
                style={{ "--k": t.colour } as CSSProperties}
                className={cx(
                  "flex min-h-[46px] shrink-0 cursor-pointer items-center gap-3 rounded-[11px] py-[5px] pr-3 pl-[7px] text-left font-body text-[16px] font-medium text-ink transition-colors duration-150 focus-visible:outline-none",
                  "max-[699px]:min-h-[56px] max-[699px]:rounded-none max-[699px]:border-b max-[699px]:border-line max-[699px]:bg-transparent!",
                  on
                    ? "bg-[color-mix(in_srgb,var(--k)_45%,transparent)] font-semibold"
                    : "hover:bg-sheet-2 focus-visible:bg-sheet-2",
                )}
              >
                <span
                  className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-[var(--k)] p-[7px] text-[#fff8ea] [&_svg]:size-5"
                  aria-hidden="true"
                >
                  {t.icon}
                </span>
                <span className="whitespace-nowrap">{txt(t.label)}</span>
                <span
                  className="ml-auto hidden text-[24px] leading-none text-gray max-[699px]:inline"
                  aria-hidden="true"
                >
                  ›
                </span>
              </button>
            );
          })}
        </nav>
        <div
          className={cx(
            "min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6 pt-3.5 pb-5 [scrollbar-gutter:stable] max-[699px]:px-4",
            showList && "max-[699px]:hidden",
          )}
        >
          <button
            type="button"
            onClick={() => setShowList(true)}
            className="mb-3 hidden min-h-[44px] w-max cursor-pointer items-center gap-2 rounded-[13px] bg-wood-dark pr-[18px] pl-[13px] text-[14px] font-medium text-[#ecd6bf] shadow-[0_4px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)] transition-colors hover:bg-wood hover:text-[#fff8ea] focus-visible:outline-none max-[699px]:inline-flex [&_svg]:size-[18px]"
          >
            <IconChevronLeft />
            <span>{txt("All settings")}</span>
          </button>
          <Heading level={3} className="mb-2.5 font-display text-[20px]! leading-[1.12] font-semibold text-ink">
            {txt(active.label)}
          </Heading>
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
