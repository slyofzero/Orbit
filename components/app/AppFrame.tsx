"use client";
// The frame around every app page: the wooden menu at the bottom of the window, the corner buttons and the page.
// It also guards the routes: until a plan is loaded, or the user chose to start without one (setup.status `skipped`),
// every page redirects to the first visit (/?start=choose). Without a plan Today shows the setup guide instead. Until we
// know whether a plan exists and have read the settings only a Loading placeholder shows, so neither the rail nor a
// page flashes while the database opens.
// Settings (components/settings/SettingsDialog.tsx) open from the dock. Three of them act here: the hour the plan's
// day ends and the hour today locks are set (lib/dates.ts setDayEnd, lib/dashboard.ts setLockHour) before any page renders, and the page starts again when it changes, so
// every "today" follows; the sparkle hides when cosmic events are off. The theme is
// kept in step with the copy in the settings (an import, or a change in another tab).

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  DockFocus,
  DockHub,
  DockPlan,
  DockPractice,
  DockProgress,
  DockRoutine,
  DockToday,
} from "@/components/dockIcons";
import { Dialog, Loading, NavRail, RailDock, useToast } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { SceneDock } from "@/components/app/SceneDock";
import { RooftopLogo } from "@/components/brand/RooftopLogo";
import { FocusFloat } from "@/components/focus/FocusFloat";
import { isPomoRunning, POMO_EVENT } from "@/components/planner/Pomodoro";
import { SettingsDialog, type SettingsTab } from "@/components/settings/SettingsDialog";
import { SoundSettings } from "@/components/settings/SoundSettings";
import { OPEN_SETTINGS_EVENT } from "@/lib/musicBackup";
import { dbCall, useQuery } from "@/lib/db/client";
import {
  autoplayAmbient,
  playAmbient,
  setAmbientVolume,
  stopAmbient,
  useAmbient,
  useAmbientFailure,
  useHush,
} from "@/lib/ambient";
import { setLockHour } from "@/lib/dashboard";
import { setDayEnd } from "@/lib/dates";
import { useInTest, useStrictState, useTheme } from "@/lib/global";
import { useInReview } from "@/lib/global/strict";
import { useSoundVolume } from "@/components/utils/useSoundVolume";
import { SETTING_DEFAULTS } from "@/lib/settings";
import { SETTINGS_KEY, SOUND_KEY, isMac, pressed } from "@/lib/hotkeys";
import { autoplayName, mixName, readAutoplay, readMix, soundById } from "@/lib/sounds";
import { readTheme } from "@/lib/theme";
import { hydrateLocalLibrary, readLastAudio, toggleLastLocalTrack } from "@/lib/localLibrary";

/** Where someone without a plan starts (components/welcome/FirstVisit.tsx). */
const FIRST_VISIT = "/?start=choose";

const NAV = [
  { href: "/today", label: "Today", icon: <DockToday /> },
  { href: "/routine", label: "Routine", icon: <DockRoutine /> },
  { href: "/plan", label: "Plan", icon: <DockPlan /> },
  { href: "/practice", label: "Practice", icon: <DockPractice /> },
  { href: "/progress", label: "Progress", icon: <DockProgress /> },
  { href: "/hub", label: "Hub", icon: <DockHub /> },
  { href: "/focus", label: "Focus", icon: <DockFocus /> },
];

/** Every page in app/(app)/ (see the prefetch effect below). */
const PREFETCH = [
  "/today",
  "/routine",
  "/plan",
  "/plan/list",
  "/practice",
  "/practice/programming",
  "/practice/mocks",
  "/practice/bookmarks",
  "/practice/session",
  "/practice/day",
  "/practice/code",
  "/practice/pack",
  "/practice/review",
  "/practice/audit",
  "/exam",
  "/progress",
  "/progress/numbers",
  "/hub",
  "/focus",
];
/** How often the prefetched copies are refreshed (well inside staleTimes.static in next.config.mjs). */
const PREFETCH_EVERY_MS = 5 * 60_000;
/** How long the user can be on /routine without starting the Focus timer before the Focus icon quietly highlights. */
const FOCUS_HINT_DELAY_MS = 10 * 60_000;

export function AppFrame({ children }: { children: ReactNode }) {
  const { data } = useQuery("setup.status");
  const settings = useQuery("settings.all").data;
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const { setTheme } = useTheme();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("appearance");
  const [strictSoundsOpen, setStrictSoundsOpen] = useState(false);
  const hasPlan = data?.hasPlan === true;
  const ready = hasPlan || data?.skipped === true; // the app opens: with a plan, or set up skipped
  const goTo = data && !ready ? FIRST_VISIT : null;
  const inExam = useInTest();
  const inReview = useInReview();

  // Strict practice and day review take the whole window: no rail, no Settings, no theme/mode dock
  const strict = useStrictState() !== "off";
  const quiet = strict || inReview;

  // Ctrl+, (Cmd+, on a Mac) opens Settings anywhere but a mock test, strict practice, and review (lib/hotkeys.ts)
  useEffect(() => {
    if (inExam || quiet) return;
    const onKey = (e: KeyboardEvent) => {
      if (!pressed(e, SETTINGS_KEY, isMac(navigator.userAgent))) return;
      e.preventDefault();
      setSettingsOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inExam, quiet]);

  // Allow modals outside AppFrame (e.g. MissingMusicModal) to open Settings on a specific tab.
  useEffect(() => {
    const onOpen = (e: Event) => {
      const tab = (e as CustomEvent<SettingsTab | undefined>).detail;
      if (tab) setSettingsTab(tab);
      setSettingsOpen(true);
    };
    window.addEventListener(OPEN_SETTINGS_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, onOpen);
  }, []);

  // Ambient sounds (lib/ambient.ts): the rail's headphones and Ctrl+. play what was played last (or autoplay, if it's on), or stop it. A mock test
  // is silent, like the real exam; they come back after it.
  const toast = useToast();
  const { playing: sound } = useAmbient();
  const volume = settings?.sound_volume;
  useEffect(() => {
    if (volume !== undefined) setAmbientVolume(Number(volume));
  }, [volume]);
  const [level, pickLevel] = useSoundVolume(volume ?? SETTING_DEFAULTS.sound_volume);
  useEffect(() => {
    void hydrateLocalLibrary();
  }, []);
  useHush(inExam);
  useAmbientFailure(
    useCallback((id) => toast(`**${soundById(id)?.name}** couldn't load. Check your internet.`, "error"), [toast]),
  );
  const toggleSound = () => {
    if (sound) return stopAmbient();
    if (readLastAudio()?.source === "local") {
      void toggleLastLocalTrack();
      return;
    }
    const auto = readAutoplay(settings?.sound_autoplay ?? "");
    const mix = readMix(settings?.sounds ?? "");
    if (auto) {
      autoplayAmbient(auto);
    } else if (mix) {
      playAmbient(mix);
    } else return;
    toast(
      auto ? `Autoplay from **${autoplayName(auto)}**` : `Playing **${mixName(mix!)}**`,
      "neutral",
      strict
        ? undefined
        : {
            label: "Choose",
            onClick: () => {
              setSettingsTab("sounds");
              setSettingsOpen(true);
            },
          },
    );
  };
  const toggleRef = useRef(toggleSound);
  toggleRef.current = toggleSound;
  useEffect(() => {
    if (inExam) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || !pressed(e, SOUND_KEY, isMac(navigator.userAgent))) return;
      e.preventDefault();
      toggleRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inExam]);

  useEffect(() => {
    if (goTo) router.replace(goTo);
  }, [goTo, router]);

  // the theme follows the settings' copy; a browser that has none yet gives it its own choice, so a backup carries it
  const savedTheme = settings?.theme;
  useEffect(() => {
    if (savedTheme === undefined) return;
    if (savedTheme === "") void dbCall("settings.set", { key: "theme", value: readTheme() }).catch(() => {});
    else if (savedTheme !== readTheme()) setTheme(savedTheme as "light" | "dark" | "system", undefined, false);
  }, [savedTheme, setTheme]);

  // Page change first, data second: keep every app page prefetched, so no click waits on the network
  // (a slow reply from the host once held a click for 5 to 15 seconds). Every page here is static and reads
  // its query string in the browser, so the router serves /exam?mock=… from the /exam copy. Copies last
  // `staleTimes.static` (next.config.mjs); this refreshes them before they run out. Next skips it in dev.
  useEffect(() => {
    if (!ready) return;
    const warm = () => {
      for (const href of PREFETCH) router.prefetch(href);
    };
    warm();
    const timer = window.setInterval(warm, PREFETCH_EVERY_MS);
    window.addEventListener("focus", warm);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", warm);
    };
  }, [ready, router]);

  // Quietly highlight the Focus icon (with a gentle toast) after spending time on /routine or in review mode without
  // starting the focus timer. Clears once they visit /focus or start the timer.
  const [focusHint, setFocusHint] = useState(false);
  const focusHintDone = useRef(false);
  const onFocusPage = pathname === "/focus" || pathname.startsWith("/focus/");
  const onRoutinePage = pathname === "/routine" || pathname.startsWith("/routine/");
  const onFocusHintPage = onRoutinePage || inReview;

  useEffect(() => {
    if (onFocusPage) {
      focusHintDone.current = true;
      setFocusHint(false);
    }
  }, [onFocusPage]);

  useEffect(() => {
    if (!ready || inExam || strict || !onFocusHintPage || focusHintDone.current) return;
    if (isPomoRunning()) {
      focusHintDone.current = true;
      setFocusHint(false);
      return;
    }
    const timer = window.setTimeout(() => {
      if (focusHintDone.current || isPomoRunning()) return;
      focusHintDone.current = true;
      setFocusHint(true);
      toast(
        "Want to start a **Focus** session? It's highlighted in the menu below.",
        "warm",
        {
          label: "Open Focus",
          onClick: () => {
            setFocusHint(false);
            router.push("/focus");
          },
        },
        10_000,
      );
    }, FOCUS_HINT_DELAY_MS);
    const onPomo = () => {
      if (isPomoRunning()) {
        window.clearTimeout(timer);
        focusHintDone.current = true;
        setFocusHint(false);
      }
    };
    window.addEventListener(POMO_EVENT, onPomo);
    window.addEventListener("storage", onPomo);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(POMO_EVENT, onPomo);
      window.removeEventListener("storage", onPomo);
    };
  }, [ready, inExam, strict, onFocusHintPage, router, toast]);

  const navItems = useMemo(
    () => NAV.map((it) => (it.href === "/focus" ? { ...it, hint: focusHint } : it)),
    [focusHint],
  );

  if (!data || !settings || goTo) return <Loading label="Opening your study space…" className="min-h-screen" />;

  setDayEnd(Number(settings.day_ends_at)); // before any page below reads the plan's today
  setLockHour(Number(settings.lock_hour)); // …or whether today is locked
  const dayKey = `${settings.day_ends_at}-${settings.lock_hour}`; // a new hour starts the page again, so it reads them afresh
  const dock = (
    <RailDock
      onSettings={() => setSettingsOpen(true)}
      sound={{ playing: sound, onToggle: toggleSound, volume: level, onVolume: pickLevel }}
      tip="top"
      rail
    />
  );
  const dialog = (
    <SettingsDialog
      open={settingsOpen}
      onClose={() => setSettingsOpen(false)}
      tab={settingsTab}
      onTab={setSettingsTab}
    />
  );

  // A mock test fills the screen: no rail, no theme switch (components/exam/).
  // (no restart here when the day's hour changes in another tab: it would end the attempt)
  if (inExam)
    return (
      <>
        <main className="w-full">{children}</main>
        <FocusFloat />
      </>
    );

  return (
    <div className="relative min-h-screen">
      {/* left out by a condition, not another return, so the page beside it isn't started again */}
      {!quiet && (
        <NavRail
          items={navItems}
          brand={{ title: "Orbit", href: "/today", logo: <RooftopLogo /> }}
          footer={dock}
          aside={<SceneDock />}
        />
      )}
      {quiet && (
        <>
          <div className="fixed bottom-[18px] left-[clamp(14px,1.6vw,24px)] z-40 max-[899px]:bottom-3 max-[899px]:left-3">
            <RailDock
              onSoundsOnly={() => setStrictSoundsOpen(true)}
              sound={{ playing: sound, onToggle: toggleSound, volume: level, onVolume: pickLevel }}
              tip="top"
            />
          </div>
          <Dialog
            open={strictSoundsOpen}
            onClose={() => setStrictSoundsOpen(false)}
            title="Sounds"
            tint="#5f5190"
            size="xl"
          >
            <div className="min-w-0 max-h-[min(620px,calc(100vh-180px))] overflow-y-auto">
              <SoundSettings s={settings} />
            </div>
          </Dialog>
        </>
      )}
      <main
        key={dayKey}
        className={cx(
          "w-full",
          !quiet && "pt-9 pb-[calc(88px+env(safe-area-inset-bottom,0px))]" /* room for the logo and the menu */,
          quiet && "mx-auto max-w-[1760px]",
        )}
      >
        {children}
      </main>
      <FocusFloat />
      {dialog}
    </div>
  );
}
