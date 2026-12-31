"use client";
// The volume of Orbit's sounds and of uploaded music, for a slider (Settings → Sounds, the rail's sound button): it is heard at once and
// saved when the slider rests. A change made elsewhere is followed, unless a drag here is still waiting to save.

import { useEffect, useRef, useState } from "react";
import { useSaveSetting } from "@/components/settings/useSaveSetting";
import { setAmbientVolume } from "@/lib/ambient";
import { setLocalLibraryVolume } from "@/lib/localLibrary";

const SAVE_MS = 300;

export function useSoundVolume(saved: string): [volume: number, pick: (v: number) => void] {
  const set = useSaveSetting();
  const [volume, setVolume] = useState(Number(saved));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!timer.current) setVolume(Number(saved));
  }, [saved]);
  const pick = (v: number) => {
    setVolume(v);
    setAmbientVolume(v);
    setLocalLibraryVolume(v);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      void set("sound_volume", String(v));
    }, SAVE_MS);
  };
  return [volume, pick];
}
