"use client";
// /focus: calm, one-window-high Focus room over the rooftop sky. Works with or without a plan.
// Shares Pomodoro state, localStorage, cross-tab sync, chime and toast with the floating clock via usePomodoro.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FocusLights } from "@/components/focus/FocusLights";
import { FocusPanel } from "@/components/focus/FocusPanel";
import { FocusTaskDialog, type FocusTaskItem } from "@/components/focus/FocusTaskDialog";
import { PomodoroSetup, usePomodoro } from "@/components/planner/Pomodoro";
import { MoonSeat } from "@/components/rooftop";
import { Button } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { playAmbient, stopAmbient, useAmbient } from "@/lib/ambient";
import { planClock } from "@/lib/dates";
import { useQuery } from "@/lib/db/client";
import { useTheme } from "@/lib/global";
import {
  freshPomo,
  nextPomo,
  pausePomo,
  phaseMs,
  pomoEndMessage,
  pomoLeft,
  pomoText,
  resetPomo,
  startPomo,
  uniformRounds,
} from "@/lib/pomodoro";

const TASK_KEY = "orbit.focus.task";
const RAIN_ID = "light-rain";

export function FocusPage() {
  const { isDark } = useTheme();
  const [now, setNow] = useState(() => Date.now());
  const [today, setToday] = useState(() => planClock().today);
  const [pomo, setPomo] = usePomodoro(now);
  const ambient = useAmbient();
  const [setupOpen, setSetupOpen] = useState(false);
  const [taskDialogOpen, setTaskDialogOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  // One-second clock tick; also refreshes plan day when midnight / day-end passes.
  useEffect(() => {
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      const nextDay = planClock().today;
      setToday((prev) => (prev === nextDay ? prev : nextDay));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Load saved focused task id.
  useEffect(() => {
    setSelectedTaskId(localStorage.getItem(TASK_KEY));
  }, []);

  const pickTask = useCallback((id: string | null) => {
    setSelectedTaskId(id);
    if (id) localStorage.setItem(TASK_KEY, id);
    else localStorage.removeItem(TASK_KEY);
  }, []);

  // Today's tasks (optional: Focus works with no plan too).
  const { data: day } = useQuery("dashboard.day", { date: today, today });

  const openTasks: FocusTaskItem[] = useMemo(() => {
    if (!day) return [];
    return day.tasks
      .filter((task) => !task.done)
      .map((task) => ({
        id: String(task.id),
        label: task.body,
      }));
  }, [day]);

  const activeTask = useMemo(() => {
    if (openTasks.length === 0) return null;
    if (selectedTaskId === null) return openTasks[0];
    return openTasks.find((task) => task.id === selectedTaskId) ?? openTasks[0];
  }, [openTasks, selectedTaskId]);

  const left = pomoLeft(pomo, now);
  const full = phaseMs(pomo);
  const onBreak = pomo.phase === "break";
  const doneAll = pomo.phase === "done";
  const fresh = !pomo.running && left === full;
  const currentMinutes = doneAll
    ? (pomo.rounds[0]?.work ?? 25)
    : onBreak
      ? (pomo.rounds[pomo.round]?.rest ?? 5)
      : (pomo.rounds[pomo.round]?.work ?? 25);

  // Bulbs lit as rounds finish: done lights all, break lights current round too.
  const litBulbs = useMemo(
    () => pomo.rounds.map((_, index) => doneAll || index < pomo.round || (index === pomo.round && onBreak)),
    [pomo.rounds, pomo.round, doneAll, onBreak],
  );

  // Update document title while running; restore when paused or leaving.
  const originalTitleRef = useRef<string | null>(null);
  useEffect(() => {
    if (originalTitleRef.current === null) originalTitleRef.current = document.title;
    if (pomo.running && !doneAll) {
      document.title = `${pomoText(left)} · ${onBreak ? "Break" : "Focus"} — Orbit`;
    } else if (originalTitleRef.current !== null) {
      document.title = originalTitleRef.current;
    }
    return () => {
      if (originalTitleRef.current !== null) document.title = originalTitleRef.current;
    };
  }, [pomo.running, doneAll, left, onBreak]);

  // Browser notification when a phase finishes (only if already permitted).
  const prevPhaseRef = useRef({ round: pomo.round, phase: pomo.phase });
  useEffect(() => {
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = { round: pomo.round, phase: pomo.phase };
    if (prev.round === pomo.round && prev.phase === pomo.phase) return;
    if (prev.phase === "done") return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    try {
      const body = pomoEndMessage(prev.phase, pomo).replace(/\*\*/g, "");
      new Notification("Orbit Focus", { body });
    } catch {
      // ignore notification errors in restricted contexts
    }
  }, [pomo]);

  const raining = ambient.playing && ambient.mix.includes(RAIN_ID);
  const toggleRain = (wantRain: boolean) => {
    if (wantRain) {
      const next = ambient.mix.includes(RAIN_ID) ? ambient.mix : [...ambient.mix, RAIN_ID];
      playAmbient(next);
    } else {
      const rest = ambient.mix.filter((id) => id !== RAIN_ID);
      if (rest.length > 0) playAmbient(rest);
      else stopAmbient();
    }
  };

  const pickPresetMinutes = (minutes: number) => {
    const rest = pomo.rounds[0]?.rest ?? 5;
    setPomo(freshPomo(uniformRounds(minutes, rest, pomo.rounds.length)));
  };

  const roundHeading =
    pomo.rounds.length > 1
      ? `Round ${pomo.round + 1} of ${pomo.rounds.length}${onBreak ? ", break" : ""}`
      : onBreak
        ? "Break"
        : "For how long";

  const timeLabel = doneAll ? "Done" : pomoText(left);
  const primaryLabel = doneAll
    ? "Start again"
    : pomo.running
      ? "Pause"
      : fresh
        ? onBreak
          ? "Start the break"
          : "Start"
        : "Carry on";

  const statusLine = doneAll
    ? "Done. Stretch, drink some water."
    : pomo.running
      ? `The ${isDark ? "moon" : "sun"} sets behind the town as the time runs out.`
      : !fresh
        ? "Paused"
        : "";

  const taskText = activeTask ? activeTask.label : "Free time, no task picked";

  return (
    <div className="fixed inset-0 z-10 overflow-hidden max-[899px]:flex max-[899px]:flex-col max-[899px]:pb-[74px]">
      {/* String lights across the top edge of the viewport */}
      <div
        className={cx(
          "pointer-events-none absolute inset-x-0 top-0 z-0 transition-opacity duration-700 max-[899px]:relative max-[899px]:flex-none",
          pomo.running && "opacity-70",
        )}
      >
        <FocusLights lit={litBulbs} />
      </div>

      {/* Desktop MoonSeat: absolutely placed at 79% width, y≈179 (215 - 36 path bar), never pushing the clock */}
      <div
        className={cx(
          "pointer-events-none absolute top-[179px] left-[79%] z-0 hidden -translate-x-1/2 -translate-y-1/2 transition-opacity duration-700 min-[900px]:block",
          pomo.running && "opacity-75",
        )}
      >
        <MoonSeat className="size-[124px]" />
      </div>

      {/* Desktop centred clock stage matching mockup y coords (photo y minus 36px path bar) */}
      <div className="pointer-events-none hidden min-[900px]:block">
        <div
          title={taskText}
          className="absolute top-[130px] left-1/2 max-w-[34ch] -translate-x-1/2 truncate text-center text-[20px] leading-snug font-normal text-on-sky"
        >
          {txt(taskText)}
        </div>

        <time
          role="timer"
          aria-live="off"
          className="absolute top-[269px] left-1/2 -translate-x-1/2 -translate-y-1/2 text-center font-display text-[clamp(84px,15vw,190px)] leading-none font-medium tabular-nums text-on-sky"
        >
          {timeLabel}
        </time>

        <div className="pointer-events-auto absolute top-[438px] left-1/2 flex -translate-x-1/2 flex-col items-center gap-3">
          <div className="flex items-center justify-center gap-3">
            <Button
              variant="primary"
              size="md"
              className="min-h-[46px]! min-w-[74px]! rounded-[11px]! px-5! text-[16px]! font-semibold!"
              onClick={() => {
                if (doneAll) setPomo(freshPomo(pomo.rounds));
                else setPomo(pomo.running ? pausePomo(pomo, Date.now()) : startPomo(pomo, Date.now()));
              }}
            >
              {primaryLabel}
            </Button>
            {!doneAll && !fresh && (
              <Button
                variant="soft"
                size="md"
                className="min-h-[46px]! rounded-[11px]! px-5! text-[16px]!"
                onClick={() => setPomo(resetPomo(pomo))}
              >
                Stop
              </Button>
            )}
            {!doneAll && (pomo.running || !fresh) && (
              <Button
                variant="soft"
                size="md"
                className="min-h-[46px]! rounded-[11px]! px-5! text-[16px]!"
                onClick={() => setPomo(nextPomo(pomo))}
              >
                Skip
              </Button>
            )}
          </div>
          {statusLine && (
            <div className="min-h-[1.4em] text-center text-[16px] font-medium text-on-sky">{txt(statusLine)}</div>
          )}
        </div>
      </div>

      {/* Phone clock stage: task, time, Start, then the panel below */}
      <div className="flex flex-1 flex-col items-center justify-center px-4 text-center min-[900px]:hidden">
        <div title={taskText} className="mb-1.5 max-w-[34ch] truncate text-center text-[16px] leading-snug text-on-sky">
          {txt(taskText)}
        </div>
        <time
          role="timer"
          aria-live="off"
          className="font-display text-[clamp(72px,22vw,130px)] leading-none font-medium tabular-nums text-on-sky"
        >
          {timeLabel}
        </time>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
          <Button
            variant="primary"
            size="md"
            className="min-h-[46px]! min-w-[74px]! rounded-[11px]! px-5! text-[16px]! font-semibold!"
            onClick={() => {
              if (doneAll) setPomo(freshPomo(pomo.rounds));
              else setPomo(pomo.running ? pausePomo(pomo, Date.now()) : startPomo(pomo, Date.now()));
            }}
          >
            {primaryLabel}
          </Button>
          {!doneAll && !fresh && (
            <Button
              variant="soft"
              size="md"
              className="min-h-[46px]! rounded-[11px]! px-4! text-[16px]!"
              onClick={() => setPomo(resetPomo(pomo))}
            >
              Stop
            </Button>
          )}
          {!doneAll && (pomo.running || !fresh) && (
            <Button
              variant="soft"
              size="md"
              className="min-h-[46px]! rounded-[11px]! px-4! text-[16px]!"
              onClick={() => setPomo(nextPomo(pomo))}
            >
              Skip
            </Button>
          )}
        </div>
        {statusLine && (
          <div className="mt-2 min-h-[1.4em] text-center text-[14px] text-on-sky-2">{txt(statusLine)}</div>
        )}
      </div>

      {/* Low panel 32px above the bottom menu on desktop (bottom-104px matches mockup .opts) */}
      <div
        className={cx(
          "z-10 flex w-full justify-center px-4 transition-opacity duration-700 max-[899px]:flex-none max-[899px]:pb-3 min-[900px]:fixed min-[900px]:inset-x-0 min-[900px]:bottom-[104px]",
          pomo.running && "pointer-events-none opacity-0",
        )}
      >
        <FocusPanel
          roundHeading={roundHeading}
          currentMinutes={currentMinutes}
          raining={raining}
          mode={pomo.mode ?? "orbit"}
          taskCount={openTasks.length}
          onPickMinutes={pickPresetMinutes}
          onOpenRounds={() => setSetupOpen(true)}
          onToggleRain={toggleRain}
          onPickMode={(mode) => setPomo({ ...pomo, mode })}
          onPickTask={() => setTaskDialogOpen(true)}
        />
      </div>

      <PomodoroSetup
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        rounds={pomo.rounds}
        busy={pomo.running || !(fresh && !onBreak && !doneAll && pomo.round === 0)}
        onSave={(rounds) => {
          setPomo(freshPomo(rounds, pomo.mode));
          setSetupOpen(false);
        }}
      />

      <FocusTaskDialog
        open={taskDialogOpen}
        tasks={openTasks}
        selectedId={activeTask?.id ?? null}
        onSelect={pickTask}
        onClose={() => setTaskDialogOpen(false)}
      />
    </div>
  );
}
