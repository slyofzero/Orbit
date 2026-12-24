"use client";
// Smart nudges on every page: a sound and a toast when Orbit has something useful to say (lib/nudges.ts decides what
// and when; Settings → Study → Smart nudges). Shows nothing itself.
// It keeps, in the browser and for every tab, when Orbit was last touched (`orbit.activity`) and what was said
// (`orbit.nudges`). A tab in view does the talking. With none in view, one background tab does: as a notice from the
// computer if the user allowed those, else with the sound now and the toast when you are back.
// Never in a mock test or while strict practice runs; while it is paused, only about that.

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui";
import { NUDGE_NOTES, chime } from "@/components/utils/chime";
import { desktopNotice } from "@/components/utils/desktopNotice";
import { dbCall, useQuery } from "@/lib/db/client";
import { planToday, type IsoDate } from "@/lib/dates";
import { useStrictState } from "@/lib/global";
import { AWAY_MS, REST_MS, noted, nudgeAt, readLog, spent, workHours, type Nudge } from "@/lib/nudges";
import { parsePomo } from "@/lib/pomodoro";

const LOOK_MS = 60_000;
const STAY_MS = 20_000;
const TOUCH_MS = 10_000; // touches are saved this often at most
const SEEN_MS = 150_000; // a tab in view says so every LOOK_MS; longer ago = none is
const LOG_KEY = "orbit.nudges";
const ACTIVITY_KEY = "orbit.activity";

/** active = the last touch · from = since when without a break · seen = when a tab was last in view (ms) */
type Activity = { active: number; from: number; seen: number };

function readActivity(now: number): Activity {
  try {
    const v = JSON.parse(localStorage.getItem(ACTIVITY_KEY) ?? "") as Activity;
    if ([v.active, v.from, v.seen].every((n) => Number.isFinite(n) && n <= now)) return v;
  } catch {
    // never saved, or not readable: starts now
  }
  return { active: now, from: now, seen: 0 };
}
const saveActivity = (a: Activity) => localStorage.setItem(ACTIVITY_KEY, JSON.stringify(a));

/** True for the first tab that wants to say it, unless another nudge came just before. */
async function claim(key: string): Promise<boolean> {
  const take = () => {
    const log = readLog(localStorage.getItem(LOG_KEY));
    const now = Date.now();
    if (spent(log, now) || log?.keys.includes(key)) return false;
    localStorage.setItem(LOG_KEY, JSON.stringify(noted(log, key, now)));
    return true;
  };
  return navigator.locks ? navigator.locks.request(LOG_KEY, take) : take();
}

export function Nudges() {
  const settings = useQuery("settings.all").data;
  const strict = useStrictState();
  const exam = usePathname().startsWith("/exam");
  const toast = useToast();
  const router = useRouter();
  const pausedAt = useRef<number | null>(null);
  useEffect(() => {
    pausedAt.current = strict === "paused" ? Date.now() : null;
  }, [strict]);

  const mode = settings?.nudges ?? "off"; // not loaded yet: quiet
  const desktop = settings?.desktop_notices === "on";
  const quiet = mode === "off" || exam || strict === "running" || strict === "held";
  const waiting = useRef<{ nudge: Nudge; date: IsoDate } | null>(null); // said in the background, shown when back

  useEffect(() => {
    const inView = () => document.visibilityState === "visible";
    const show = (n: Nudge) => {
      const { href } = n;
      toast(
        n.text,
        "neutral",
        href ? { label: "Open", onClick: () => router.push(href), whole: true } : undefined,
        STAY_MS,
      );
    };

    const look = async (a: Activity) => {
      const now = Date.now();
      if (quiet || (!inView() && now - a.seen < SEEN_MS)) return;
      const log = readLog(localStorage.getItem(LOG_KEY));
      if (spent(log, now)) return;
      const today = planToday(now);
      const ask = pausedAt.current === null && workHours(now);
      const [state, routine] = ask
        ? await Promise.all([dbCall("nudge.state", { today }), dbCall("routine.timeline", { date: today })])
        : [null, null];
      const nudge = nudgeAt({
        now,
        state,
        routine,
        log,
        activeAt: a.active,
        focusFrom: a.from,
        pausedAt: pausedAt.current,
        pomodoro: parsePomo(localStorage.getItem("orbit.pomodoro")).running,
      });
      if (!nudge || !(await claim(nudge.key))) return;
      if (mode === "on") chime(NUDGE_NOTES);
      if (inView()) return show(nudge);
      const open = () => nudge.href && router.push(nudge.href);
      if (!desktop || !desktopNotice(nudge.text, open)) waiting.current = { nudge, date: today };
    };
    const run = (a: Activity) => void look(a).catch((e) => console.warn("Nudges:", e));

    /** You did something here. Coming back from a long time away is looked at first, before it is forgotten. */
    const touch = () => {
      const now = Date.now();
      const a = readActivity(now);
      const gone = now - a.active;
      if (gone < TOUCH_MS && a.seen) return;
      if (gone >= AWAY_MS[0]) run(a);
      saveActivity({ active: now, from: gone >= REST_MS ? now : a.from, seen: now });
    };
    const tick = () => {
      if (!inView()) return run(readActivity(Date.now()));
      // a video playing in Orbit takes the focus and tells the page nothing: that is being here too
      if (document.fullscreenElement || document.activeElement?.tagName === "IFRAME") touch();
      const now = Date.now();
      const a = { ...readActivity(now), seen: now };
      saveActivity(a);
      run(a);
    };
    const turned = () => {
      if (!inView()) {
        // leaving: another tab may still be in view, and says so itself
        saveActivity({ ...readActivity(Date.now()), seen: 0 });
        return;
      }
      const w = waiting.current;
      waiting.current = null;
      if (w && !quiet && w.date === planToday()) show(w.nudge);
      touch();
    };

    if (inView()) touch();
    const id = setInterval(tick, LOOK_MS);
    const events = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"] as const;
    for (const e of events) window.addEventListener(e, touch, { passive: true });
    document.addEventListener("visibilitychange", turned);
    return () => {
      clearInterval(id);
      for (const e of events) window.removeEventListener(e, touch);
      document.removeEventListener("visibilitychange", turned);
    };
  }, [quiet, mode, desktop, toast, router]);
  return null;
}
