"use client";
// Persistent Focus mini-timer mounted once in AppFrame:
// - Keeps the Pomodoro timer ticking while navigating the rest of the app.
// - Shows a compact floating wooden pill with countdown, Pause, Stop, and a link back to /focus.
// - Automatically stops (pauses) when entering the Practice question UI (/practice/session, /practice/day,
//   /practice/code) or a mock exam (/exam), because those screens have their own per-question timer.

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IconPauseFill, IconPlay, IconX } from "@/components/icons";
import { usePomodoro } from "@/components/planner/Pomodoro";
import { Button, Dialog, IconButton, Text, useToast } from "@/components/ui";
import { AWAY_WARN_NOTES, bigAlarm, chime } from "@/components/utils/chime";
import { cx } from "@/components/utils/cx";
import { desktopNotice } from "@/components/utils/desktopNotice";
import { txt } from "@/components/utils/txt";
import { useInTest } from "@/lib/global";
import { useInReview } from "@/lib/global/strict";
import {
  AWAY_EXTEND_MAX_MS,
  evalAway,
  extendAway,
  isAwayMode,
  pausePomo,
  phaseMs,
  pomoLeft,
  pomoText,
  resetPomo,
  startAway,
  startPomo,
  type PomoAway,
} from "@/lib/pomodoro";

const PRACTICE_SITTING_PATHS = ["/practice/session", "/practice/day", "/practice/code"];
const AWAY_TOAST_MS = 15_000;

function isPracticeUi(pathname: string): boolean {
  return PRACTICE_SITTING_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function FocusFloat() {
  const pathname = usePathname() ?? "";
  const inExam = useInTest();
  const inReview = useInReview();
  const [now, setNow] = useState(() => Date.now());
  const [pomo, setPomo] = usePomodoro(now);
  const [closed, setClosed] = useState(false);
  const toast = useToast();

  const onFocus = pathname === "/focus" || pathname.startsWith("/focus/");
  const onPractice = inExam || (isPracticeUi(pathname) && !inReview);

  const awayRef = useRef<PomoAway | null>(null);
  const [awayPrompt, setAwayPrompt] = useState<"warn" | "urgent" | null>(null);
  const [hidden, setHidden] = useState(false);

  // Starting or resuming a timer always re-shows the floating pill.
  useEffect(() => {
    if (pomo.running) setClosed(false);
  }, [pomo.running]);

  // Clear away tracking whenever the focus timer stops running or switches to break/done.
  useEffect(() => {
    if (!pomo.running || pomo.phase !== "focus") {
      awayRef.current = null;
      setAwayPrompt(null);
    }
  }, [pomo.running, pomo.phase]);

  // Watch visibility changes to start/return from away tracking while focus is running in Orbit mode.
  useEffect(() => {
    if (isAwayMode(pomo)) {
      awayRef.current = null;
      setAwayPrompt(null);
      return;
    }
    const onVisibility = () => {
      const isHidden = document.visibilityState === "hidden";
      setHidden(isHidden);
      if (isHidden) {
        if (!awayRef.current) awayRef.current = startAway(pomo, Date.now());
      } else {
        const away = awayRef.current;
        if (!away) return;
        if (away.urgentFired) setAwayPrompt("urgent");
        else if (away.warned) setAwayPrompt("warn");
        else if (away.extraMs === 0) awayRef.current = null;
      }
    };
    setHidden(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [pomo]);

  // Only run the 1s tick while the timer is active and either we aren't on /focus or the tab is hidden
  // (so the away guard still fires while away from /focus).
  useEffect(() => {
    if (!pomo.running || (onFocus && !hidden)) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [pomo.running, onFocus, hidden]);

  // Evaluate the away-from-tab guard while the tab is hidden and focus is running in Orbit mode.
  useEffect(() => {
    if (!hidden || !pomo.running || pomo.phase !== "focus" || isAwayMode(pomo)) return;
    if (!awayRef.current) awayRef.current = startAway(pomo, now);
    const res = evalAway(pomo, awayRef.current, now);
    if (!res) return;
    if (res.action === "warn") {
      awayRef.current = res.away;
      const msg =
        "You have been away for **5 minutes**. If you will be away longer, pause the timer. It will auto-pause in **2 minutes**.";
      chime(AWAY_WARN_NOTES);
      toast(msg, "warm", undefined, AWAY_TOAST_MS);
      desktopNotice(msg);
    } else if (res.action === "urgent") {
      awayRef.current = res.away;
      const msg = "Return right now — your focus timer will auto-pause in **10 seconds**.";
      bigAlarm();
      toast(msg, "error", undefined, AWAY_TOAST_MS);
      desktopNotice(msg);
    } else if (res.action === "auto-pause") {
      awayRef.current = null;
      setAwayPrompt(null);
      setPomo(res.next, { silent: true, skipFlush: true });
      const msg = "Focus timer auto-paused while you were away. That away time wasn't counted.";
      chime(AWAY_WARN_NOTES);
      toast(msg, "warm", undefined, AWAY_TOAST_MS);
      desktopNotice(msg);
    }
  }, [hidden, now, pomo, setPomo, toast]);

  // Automatically pause the Focus timer when entering a practice sitting or exam (they have their own timer).
  const autoStoppedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!onPractice) {
      autoStoppedFor.current = null;
      return;
    }
    if (!pomo.running) return;
    if (autoStoppedFor.current === pathname) return;
    autoStoppedFor.current = pathname;
    setPomo(pausePomo(pomo, Date.now()));
    toast("Focus timer paused while practising.", "neutral");
  }, [onPractice, pathname, pomo, setPomo, toast]);

  // Mirror countdown in the tab title when running outside /focus.
  const baseTitleRef = useRef<string | null>(null);
  const left = pomoLeft(pomo, now);
  const doneAll = pomo.phase === "done";
  const onBreak = pomo.phase === "break";

  useEffect(() => {
    if (onFocus) {
      baseTitleRef.current = null;
      return;
    }
    if (pomo.running && !doneAll) {
      if (baseTitleRef.current === null) baseTitleRef.current = document.title;
      document.title = `${pomoText(left)} · ${onBreak ? "Break" : "Focus"} — Orbit`;
    } else if (baseTitleRef.current !== null) {
      document.title = baseTitleRef.current;
      baseTitleRef.current = null;
    }
  }, [onFocus, pomo.running, doneAll, left, onBreak]);

  useEffect(() => {
    return () => {
      if (baseTitleRef.current !== null) document.title = baseTitleRef.current;
    };
  }, []);

  const full = phaseMs(pomo);
  const fresh = !pomo.running && pomo.phase === "focus" && pomo.round === 0 && left === full;

  const canExtend = (awayRef.current?.extraMs ?? 0) < AWAY_EXTEND_MAX_MS;

  const awayDialog =
    awayPrompt !== null ? (
      <Dialog
        open
        onClose={() => {
          awayRef.current = null;
          setAwayPrompt(null);
        }}
        title={awayPrompt === "urgent" ? "Return to your focus timer" : "You were away for 5 minutes"}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                awayRef.current = null;
                setAwayPrompt(null);
                setPomo(pausePomo(pomo, Date.now()));
              }}
            >
              Pause timer
            </Button>
            {canExtend && (
              <Button
                variant="soft"
                onClick={() => {
                  if (awayRef.current) awayRef.current = extendAway(awayRef.current);
                  setAwayPrompt(null);
                  toast("Away limit extended by **5 minutes** (max).", "neutral");
                }}
              >
                Extend +5 min
              </Button>
            )}
            <Button
              variant="primary"
              onClick={() => {
                awayRef.current = null;
                setAwayPrompt(null);
              }}
            >
              I&apos;m back
            </Button>
          </>
        }
      >
        <Text variant="muted">
          {awayPrompt === "urgent"
            ? "You have been away for nearly **7 minutes**. If you step away again, the focus timer will auto-pause and drop the entire away duration."
            : "Your focus timer is still running. If you will be away for longer, pause it — otherwise it will auto-pause after **7 minutes** away and drop that time."}
        </Text>
      </Dialog>
    ) : null;

  if (closed || fresh || doneAll || onFocus || onPractice) return awayDialog;

  const pct = full > 0 ? Math.max(0, Math.min(100, (left / full) * 100)) : 0;

  return (
    <>
      {awayDialog}
      <aside
        aria-label={pomo.running ? "Running focus timer" : "Paused focus timer"}
        className={cx(
          "fixed right-[clamp(14px,1.6vw,24px)] bottom-[76px] z-35 flex items-center gap-2 overflow-hidden rounded-[14px] border-2 border-wood-dark/25 bg-glow py-1.5 pr-1.5 pl-3 text-book-ink shadow-[0_5px_0_color-mix(in_srgb,var(--glow)_65%,var(--wood-dark)),0_10px_24px_rgba(0,0,0,0.28)]",
          "max-[899px]:right-2.5 max-[899px]:bottom-[68px]",
        )}
      >
        <NextLink
          href="/focus"
          aria-label="Open Focus"
          className={cx(
            "flex min-h-[34px] items-center gap-2 pr-1 text-book-ink no-underline transition-opacity hover:opacity-80 focus-visible:opacity-80 focus-visible:outline-none",
            !pomo.running && "opacity-85",
          )}
        >
          <span
            aria-hidden="true"
            className={cx("size-2.5 shrink-0 rounded-full", onBreak ? "bg-leaf-dark" : "bg-wood-dark")}
          />
          <span className="font-body text-xs font-medium text-book-ink-2">{txt(onBreak ? "Break" : "Focus")}</span>
          <time role="timer" aria-live="off" className="font-display text-base leading-none font-semibold tabular-nums">
            {pomoText(left)}
          </time>
        </NextLink>

        <div className="flex items-center gap-1">
          <IconButton
            label={pomo.running ? "Pause focus timer" : "Resume focus timer"}
            onClick={() => setPomo(pomo.running ? pausePomo(pomo, Date.now()) : startPomo(pomo, Date.now()))}
            className="size-8! rounded-[9px]! bg-wood-dark/14! text-book-ink! shadow-none! transition-colors hover:bg-wood-dark! hover:text-cream! focus-visible:bg-wood-dark! focus-visible:text-cream! [&_svg]:size-3.5"
          >
            {pomo.running ? <IconPauseFill /> : <IconPlay />}
          </IconButton>
          <IconButton
            label="Stop focus timer"
            onClick={() => {
              setClosed(true);
              setPomo(resetPomo(pomo));
            }}
            className="size-8! rounded-[9px]! bg-wood-dark/10! text-book-ink! shadow-none! transition-colors hover:bg-brick! hover:text-cream! focus-visible:bg-brick! focus-visible:text-cream! [&_svg]:size-3.5"
          >
            <IconX />
          </IconButton>
        </div>

        {/* Subtle remaining-time bar along the bottom edge */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-wood-dark/20">
          <div
            className={cx("h-full transition-[width] duration-1000 linear", onBreak ? "bg-leaf-dark" : "bg-wood-dark")}
            style={{ width: `${pct}%` }}
          />
        </div>
      </aside>
    </>
  );
}
