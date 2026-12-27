"use client";
// Reminds you when the next item of today's routine starts, on any page: a sound and a toast that opens that step in
// the Planner (lib/routineReminder.ts; Settings → Study → Routine reminders). Shows nothing itself.
// With several tabs open each slot sounds once and shows once: the first tab to claim it does it. Only a tab in view
// shows the toast, so one that comes due while Orbit is in the background is kept until you are back (MissedNotices),
// even if its slot is over by then. If the user allowed notices from the computer, a background tab shows one too.
// During strict practice the toast has no link: leaving is what its Pause button is for.
// A mock test is never interrupted: the reminder waits until you leave it, if the slot is still running.

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { forgetMissed, keepMissed } from "@/components/app/MissedNotices";
import { useToast } from "@/components/ui";
import { REMINDER_NOTES, chime } from "@/components/utils/chime";
import { desktopNotice } from "@/components/utils/desktopNotice";
import { useQuery } from "@/lib/db/client";
import { useStrictState } from "@/lib/global";
import { planToday, type IsoDate } from "@/lib/dates";
import { reminderAt } from "@/lib/routineReminder";

const LOOK_MS = 5000;
const STAY_MS = 20_000; // longer than other toasts: you may be looking at your notebook

const SEEN_KEY = "orbit.routine.reminded"; // the last slot that sounded and the last one shown, for every tab

/** True for the first tab that asks for this slot. */
async function claim(what: "sound" | "toast", slot: string): Promise<boolean> {
  const take = () => {
    const seen = new URLSearchParams(localStorage.getItem(SEEN_KEY) ?? "");
    if (seen.get(what) === slot) return false;
    seen.set(what, slot);
    localStorage.setItem(SEEN_KEY, seen.toString());
    return true;
  };
  return navigator.locks ? navigator.locks.request(SEEN_KEY, take) : take();
}

export function RoutineReminder() {
  const settings = useQuery("settings.all").data;
  const mode = settings?.routine_reminders;
  const exam = usePathname().startsWith("/exam");
  const [today, setToday] = useState<IsoDate | null>(null); // the clock is read only in the browser
  useEffect(() => {
    const read = () => setToday(planToday());
    read();
    const id = setInterval(read, LOOK_MS);
    return () => clearInterval(id);
  }, []);
  if (!today || !mode || mode === "off" || exam) return null;
  return <Watch today={today} sound={mode === "on"} desktop={settings?.desktop_notices === "on"} />;
}

function Watch({ today, sound, desktop }: { today: IsoDate; sound: boolean; desktop: boolean }) {
  const { data } = useQuery("routine.timeline", { date: today });
  const toast = useToast();
  const router = useRouter();
  const strict = useStrictState() === "running";
  useEffect(() => {
    if (!data) return;
    const done = new Set(data.done);
    const look = async () => {
      const now = Math.floor((Date.now() - Date.parse(`${today}T00:00:00+05:30`)) / 60_000);
      const r = reminderAt(data.routine, done, today, now);
      if (!r) return;
      if (sound && r.fresh && (await claim("sound", r.key))) chime(REMINDER_NOTES);
      const go = () => router.push(r.href);
      if (document.visibilityState !== "visible") {
        if (!r.fresh || !(await claim("toast", r.key))) return;
        keepMissed({ kind: "routine", text: r.text, href: r.href, at: Date.now(), date: today });
        if (!desktop) return;
        desktopNotice(r.text, () => {
          if (strict) return;
          forgetMissed();
          go();
        });
        return;
      }
      if (!(await claim("toast", r.key))) return;
      const open = { label: "Open", onClick: go, whole: true };
      toast(r.text, "neutral", strict ? undefined : open, STAY_MS);
    };
    const run = () => void look().catch((e) => console.warn("Routine reminder:", e));
    run();
    const id = setInterval(run, LOOK_MS);
    document.addEventListener("visibilitychange", run);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", run);
    };
  }, [data, today, sound, desktop, toast, router, strict]);
  return null;
}
