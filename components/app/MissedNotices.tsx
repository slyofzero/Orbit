"use client";
// Shows what Orbit said while no tab was in view (lib/missed.ts), once, in the first tab you come back to. RoutineReminder
// and Nudges keep it with `keepMissed`, also when the computer showed a notice: those can be switched off or slip by
// unseen. Shows nothing itself. Waits until you leave a mock test; during strict practice the toast has no link.

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useToast } from "@/components/ui";
import { planToday } from "@/lib/dates";
import { useStrictState } from "@/lib/global";
import { missedText, readMissed, withMissed, type Missed } from "@/lib/missed";

const KEY = "orbit.missed";
const STAY_MS = 20_000;

export function keepMissed(m: Missed) {
  localStorage.setItem(KEY, JSON.stringify(withMissed(readMissed(localStorage.getItem(KEY), m.date), m)));
}
/** It was dealt with: the computer's notice was clicked. */
export const forgetMissed = () => localStorage.removeItem(KEY);

export function MissedNotices() {
  const exam = usePathname().startsWith("/exam");
  const strict = useStrictState() !== "off";
  const toast = useToast();
  const router = useRouter();
  useEffect(() => {
    if (exam) return;
    const show = () => {
      if (document.visibilityState !== "visible") return;
      const saved = localStorage.getItem(KEY);
      if (!saved) return;
      forgetMissed();
      for (const m of readMissed(saved, planToday())) {
        const { href } = m;
        const open = href && !strict ? { label: "Open", onClick: () => router.push(href), whole: true } : undefined;
        toast(missedText(m, Date.now()), "neutral", open, STAY_MS);
      }
    };
    // kept by a hidden tab while this one is in view: shown right away
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && e.newValue) show();
    };
    show();
    document.addEventListener("visibilitychange", show);
    window.addEventListener("storage", onStorage);
    return () => {
      document.removeEventListener("visibilitychange", show);
      window.removeEventListener("storage", onStorage);
    };
  }, [exam, strict, toast, router]);
  return null;
}
