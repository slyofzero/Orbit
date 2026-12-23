"use client";
// The frame around every app page (v1's shell): the rail on the left (a bottom bar on phones) and the page.
// It also guards the routes: until a plan is loaded, or the user pressed "Skip for now" on /onboarding
// (setup.status `skipped`), every page redirects to /onboarding, and /onboarding redirects to /dashboard once
// there is a plan. Courses (/courses, components/courses/) is the exception: it needs no plan, and brings its own rail.
// Without a plan the dashboard shows the setup guide instead. On /onboarding the rail is
// left out and the rail's dock (the sparkle and the Settings gear) floats in the top-right corner instead. Until we
// know whether a plan exists and have read the settings only a Loading placeholder shows, so neither the rail nor a
// page flashes while the database opens.
// Settings (components/settings/SettingsDialog.tsx) open from the dock. Three of them act here: the hour the plan's
// day ends and the hour today locks are set (lib/dates.ts setDayEnd, lib/dashboard.ts setLockHour) before any page renders, and the page starts again when it changes, so
// every "today" follows; the study buddy shows or not; the sparkle hides when cosmic events are off. The theme is
// kept in step with the copy in the settings (an import, or a change in another tab).

import { usePathname, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useEffect, useState, type ReactNode } from "react";
import { NavCourses, NavHub, NavPlanner, NavPractice, NavStats, NavToday } from "@/components/navIcons";
import { Loading, NavRail, RailDock } from "@/components/ui";
import { Companion } from "@/components/companion";
import { OrbitLogo } from "@/components/brand/OrbitLogo";
import { SettingsDialog } from "@/components/settings/SettingsDialog";
import { dbCall, useQuery } from "@/lib/db/client";
import { setLockHour } from "@/lib/dashboard";
import { setDayEnd } from "@/lib/dates";
import { COURSE_PAGES, courseSide, inCourses } from "@/lib/courses/routes";
import { useCosmicRequest, useTheme } from "@/lib/global";
import { cosmicMode } from "@/lib/settings";
import { SETTINGS_KEY, isMac, pressed } from "@/lib/hotkeys";
import { readTheme } from "@/lib/theme";

const CoursesShell = dynamic(() => import("@/components/courses/CoursesShell").then((m) => m.CoursesShell), {
  loading: () => <Loading label="Opening your courses…" className="min-h-screen" />,
});

const ONBOARDING = "/onboarding";
const EXAM = "/exam";

const NAV = [
  { href: "/dashboard", label: "Today", icon: <NavToday /> },
  { href: "/planner", label: "Planner", icon: <NavPlanner /> },
  { href: "/practice", label: "Practice", icon: <NavPractice /> },
  { href: "/stats", label: "Stats", icon: <NavStats /> },
  { href: "/hub", label: "Hub", icon: <NavHub /> },
  { href: "/courses", label: "Courses", icon: <NavCourses /> },
];

/** Every page in app/(app)/ (see the prefetch effect below). */
const PREFETCH = [
  "/dashboard",
  "/planner",
  "/planner/manage",
  "/planner/edit",
  "/practice",
  "/practice/session",
  "/practice/day",
  "/practice/code",
  "/practice/manage",
  "/practice/review",
  "/practice/audit",
  "/exam",
  "/stats",
  "/stats/question",
  "/hub",
  "/courses",
];
/** How often the prefetched copies are refreshed (well inside staleTimes.static in next.config.mjs). */
const PREFETCH_EVERY_MS = 5 * 60_000;

export function AppFrame({ children }: { children: ReactNode }) {
  const { data } = useQuery("setup.status");
  const settings = useQuery("settings.all").data;
  const router = useRouter();
  const path = usePathname();
  const cosmic = useCosmicRequest();
  const { setTheme } = useTheme();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const hasPlan = data?.hasPlan === true;
  const ready = hasPlan || data?.skipped === true; // the app opens: with a plan, or set up skipped
  const onboarding = path === ONBOARDING;
  const courses = inCourses(path); // the Courses app needs no plan
  const goTo = data && (hasPlan && onboarding ? "/dashboard" : !ready && !onboarding && !courses ? ONBOARDING : null);
  const inExam = path === EXAM || path.startsWith(`${EXAM}/`);

  // Ctrl+, (Cmd+, on a Mac) opens Settings anywhere but a mock test (lib/hotkeys.ts)
  useEffect(() => {
    if (inExam) return;
    const onKey = (e: KeyboardEvent) => {
      if (!pressed(e, SETTINGS_KEY, isMac(navigator.userAgent))) return;
      e.preventDefault();
      setSettingsOpen(true);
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
    if (!ready && !courses) return;
    const warm = () => {
      for (const href of courses ? COURSE_PAGES : PREFETCH) router.prefetch(href);
    };
    warm();
    const timer = window.setInterval(warm, PREFETCH_EVERY_MS);
    window.addEventListener("focus", warm);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", warm);
    };
  }, [ready, courses, router]);

  if (!data || !settings || goTo) return <Loading label="Opening your study space…" className="min-h-screen" />;

  setDayEnd(Number(settings.day_ends_at)); // before any page below reads the plan's today
  setLockHour(Number(settings.lock_hour)); // …or whether today is locked
  const dayKey = `${settings.day_ends_at}-${settings.lock_hour}`; // a new hour starts the page again, so it reads them afresh
  const inRail = courses ? courseSide(path) !== null : ready;
  const dock = (
    <RailDock
      onSettings={() => setSettingsOpen(true)}
      onCosmic={cosmicMode(settings.cosmic) === "off" ? undefined : () => cosmic()}
      tip={inRail ? "top" : "bottom"}
      rail={inRail}
    />
  );
  const dialog = <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />;

  // A mock test fills the screen: no rail, no theme switch (components/exam/).
  // (no restart here when the day's hour changes in another tab: it would end the attempt)
  if (ready && inExam) return <main className="w-full">{children}</main>;

  // Courses brings its own rail (or none), data and bars
  if (courses)
    return (
      <>
        <CoursesShell key={dayKey} stage={settings.buddy === "off" ? undefined : <Companion />} dock={dock}>
          {children}
        </CoursesShell>
        {dialog}
      </>
    );

  if (!ready)
    return (
      <>
        <main key={dayKey} className="w-full">
          {children}
        </main>
        <div className="fixed top-4 right-4 z-40">{dock}</div>
        {dialog}
      </>
    );

  return (
    <div className="grid min-h-screen grid-cols-[96px_minmax(0,1fr)] max-[760px]:grid-cols-1">
      <NavRail
        items={NAV}
        brand={{ title: "Orbit", href: "/dashboard", logo: <OrbitLogo font={20} shuffle /> }}
        stage={settings.buddy === "off" ? undefined : <Companion />}
        footer={dock}
      />
      <main key={dayKey} className="w-full max-w-[1760px]">
        {children}
      </main>
      {dialog}
    </div>
  );
}
