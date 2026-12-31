"use client";
// The music behind the corner's sound button and Ctrl+. (the app's frame and the welcome screen share it): it carries on
// with what was heard last, uploaded or Orbit's own, or stops it, at the saved volume.

import { useCallback, useEffect } from "react";
import { useToast } from "@/components/ui";
import { useSoundVolume } from "@/components/utils/useSoundVolume";
import { resumeAmbient, setAmbientVolume, stopAmbient, useAmbient, useAmbientFailure } from "@/lib/ambient";
import { readLastAudio } from "@/lib/lastAudio";
import { hydrateLocalLibrary, setLocalLibraryVolume, toggleLastLocalTrack } from "@/lib/localLibrary";
import { SETTING_DEFAULTS, type Settings } from "@/lib/settings";
import { mixName, soundById } from "@/lib/sounds";

/** `onChoose` opens the sound library; left out, the toast has no "Choose" button (strict mode). */
export function useSoundButton(settings: Settings | undefined, onChoose?: () => void) {
  const toast = useToast();
  const { playing } = useAmbient();
  const saved = settings?.sound_volume;
  useEffect(() => {
    if (saved === undefined) return;
    setAmbientVolume(Number(saved));
    setLocalLibraryVolume(Number(saved));
  }, [saved]);
  const [volume, onVolume] = useSoundVolume(saved ?? SETTING_DEFAULTS.sound_volume);
  useEffect(() => void hydrateLocalLibrary(), []);
  useAmbientFailure(
    useCallback((id) => toast(`**${soundById(id)?.name}** couldn't load. Check your internet.`, "error"), [toast]),
  );

  const onToggle = async () => {
    if (playing) return stopAmbient();
    if (readLastAudio()?.source === "local" && (await toggleLastLocalTrack())) return;
    const mix = resumeAmbient(settings?.sounds);
    toast(`Playing **${mixName(mix)}**`, "neutral", onChoose && { label: "Choose", onClick: onChoose });
  };
  return { playing, onToggle: () => void onToggle(), volume, onVolume };
}
