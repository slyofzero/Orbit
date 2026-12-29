"use client";
// The frame of the welcome screen (/) and the first visit (/?start=…): the drawn rooftop scene directly (since these
// pages sit outside app/(app)/layout.tsx), the same corner buttons as the app (Settings & Sounds bottom left,
// day/night & Places bottom right), toasts and the launch overlay.

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { LaunchProvider } from "@/components/app/Launch";
import { SceneDock } from "@/components/app/SceneDock";
import { StorageGate } from "@/components/app/StorageGate";
import { RooftopScene } from "@/components/rooftop/RooftopScene";
import { SettingsDialog, type SettingsTab } from "@/components/settings/SettingsDialog";
import { RailDock, ToastProvider, useToast } from "@/components/ui";
import { useSoundVolume } from "@/components/utils/useSoundVolume";
import { autoplayAmbient, playAmbient, setAmbientVolume, stopAmbient, useAmbient } from "@/lib/ambient";
import { useQuery } from "@/lib/db/client";
import { SETTING_DEFAULTS } from "@/lib/settings";
import { autoplayName, mixName, readAutoplay, readMix } from "@/lib/sounds";
import { hydrateLocalLibrary, readLastAudio, rememberAmbientAudio, toggleLastLocalTrack } from "@/lib/localLibrary";

function WelcomeBackdrop() {
  const isStart = Boolean(useSearchParams().get("start"));
  return <RooftopScene place={isStart ? "desk" : "focus"} />;
}

function WelcomeCorners() {
  const toast = useToast();
  const { data: settings } = useQuery("settings.all");
  const { playing: sound } = useAmbient();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("appearance");

  const volume = settings?.sound_volume;
  useEffect(() => {
    if (volume !== undefined) setAmbientVolume(Number(volume));
  }, [volume]);
  const [level, pickLevel] = useSoundVolume(volume ?? SETTING_DEFAULTS.sound_volume);

  useEffect(() => {
    void hydrateLocalLibrary();
  }, []);

  const toggleSound = () => {
    if (sound) return stopAmbient();
    if (readLastAudio()?.source === "local") {
      void toggleLastLocalTrack();
      return;
    }
    const auto = readAutoplay(settings?.sound_autoplay ?? "");
    const mix = readMix(settings?.sounds ?? "");
    if (auto) {
      rememberAmbientAudio();
      autoplayAmbient(auto);
    } else if (mix) {
      rememberAmbientAudio();
      playAmbient(mix);
    } else return;
    toast(auto ? `Autoplay from **${autoplayName(auto)}**` : `Playing **${mixName(mix!)}**`, "neutral", {
      label: "Choose",
      onClick: () => {
        setSettingsTab("sounds");
        setSettingsOpen(true);
      },
    });
  };

  return (
    <>
      <div className="fixed bottom-[18px] left-[clamp(14px,1.6vw,24px)] z-30 max-[899px]:top-[max(9px,env(safe-area-inset-top,0px))] max-[899px]:right-[100px] max-[899px]:bottom-auto max-[899px]:left-auto">
        <RailDock
          onSettings={() => setSettingsOpen(true)}
          sound={{ playing: sound, onToggle: toggleSound, volume: level, onVolume: pickLevel }}
          tip="top"
          rail
        />
      </div>
      <div className="fixed right-[clamp(14px,1.6vw,24px)] bottom-[18px] z-30 max-[899px]:top-[max(9px,env(safe-area-inset-top,0px))] max-[899px]:right-2 max-[899px]:bottom-auto">
        <SceneDock />
      </div>
      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        tab={settingsTab}
        onTab={setSettingsTab}
      />
    </>
  );
}

export default function WelcomeLayout({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <LaunchProvider>
        <div className="relative min-h-screen w-full overflow-x-clip text-ink antialiased">
          <Suspense fallback={<RooftopScene place="focus" />}>
            <WelcomeBackdrop />
          </Suspense>
          <main className="relative z-10 min-h-screen w-full">
            <StorageGate>
              {children}
              <WelcomeCorners />
            </StorageGate>
          </main>
        </div>
      </LaunchProvider>
    </ToastProvider>
  );
}
