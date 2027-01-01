"use client";
// The Pomodoro session (usePomodoro) and its rounds dialog, for the Focus room and the floating focus clock.
// The student sets a stack of rounds with the gear beside the time: the same focus and break every round (and how
// many rounds), or each round its own. The clock runs focus, break, focus… and stops after the last round's focus.
// Rules: lib/pomodoro.ts. The session is kept in the browser (localStorage) and shared with other tabs, so a reload
// carries on; when a phase ends: a chime, a toast, and the next phase starts or waits (lib/pomodoro.ts).

import { useCallback, useEffect, useState } from "react";
import { Button, Dialog, IconButton, Segmented, Text, TextField, useToast } from "@/components/ui";
import { IconPlus, IconTrash } from "@/components/icons";
import { chime, POMO_DONE_NOTES, POMO_END_NOTES, POMO_START_NOTES } from "@/components/utils/chime";
import { desktopNotice } from "@/components/utils/desktopNotice";
import { dbCall, useQuery } from "@/lib/db/client";
import { todayIST } from "@/lib/dates";
import {
  asUniform,
  checkRounds,
  focusSaveDue,
  freshPomo,
  minutesText,
  parsePomo,
  phaseMs,
  POMO_LIMITS,
  pomoEndMessage,
  stackMinutes,
  takeFocusDelta,
  tickPomo,
  uniformRounds,
  type PomoRound,
  type PomoState,
} from "@/lib/pomodoro";

export const POMO_KEY = "orbit.pomodoro";
export const POMO_EVENT = "orbit:pomodoro";
const END_TOAST_MS = 10_000;

/** Whether the Pomodoro timer (focus or break) is currently running in this browser. */
export const isPomoRunning = (): boolean => parsePomo(localStorage.getItem(POMO_KEY)).running;

/** Reads the latest Pomodoro state from localStorage, takes any uncounted focus time up to `at`, writes back the
 *  updated `countedAt` synchronously (so two tabs or hooks never double-count), and sends the delta to SQLite. */
function flushFocusTime(at: number, writeBack: boolean): void {
  const cur = parsePomo(localStorage.getItem(POMO_KEY));
  const taken = takeFocusDelta(cur, at);
  if (!taken) return;
  if (writeBack) localStorage.setItem(POMO_KEY, JSON.stringify(taken.state));
  void dbCall("focus.addTime", { day: todayIST(at), ms: taken.delta }).catch(() => {});
}

/** Short toast label when the timer starts or resumes. */
function startMessage(prev: PomoState, next: PomoState): string {
  const full = phaseMs(next);
  const label = next.phase === "break" ? "Break" : "Focus";
  const samePhase = prev.phase === next.phase && prev.round === next.round;
  if (samePhase && next.left < full) return `**${label}** resumed.`;
  return `**${label}** started (${minutesText(Math.round(full / 60_000))}).`;
}

/** Short toast label when jumping manually to a new phase/round (skip or setup). */
function switchMessage(next: PomoState): string {
  if (next.phase === "done") return `All **${next.rounds.length} rounds** done.`;
  const mins = minutesText(Math.round(phaseMs(next) / 60_000));
  if (next.phase === "break") return `Break ready (**${mins}**).`;
  return `Round ${next.round + 1} ready (**${mins}** of focus).`;
}

export type PomoSaveOpts = { silent?: boolean; skipFlush?: boolean };

/** The Pomodoro session, kept in the browser and shared across both the current tab and other tabs. Plays gentle
 *  chimes and shows toasts (plus desktop notifications when hidden) when a timer starts, moves to a new phase, or
 *  runs out. `now` comes from the caller's tick. */
export function usePomodoro(now: number): [PomoState, (s: PomoState, opts?: PomoSaveOpts) => void] {
  const [pomo, setState] = useState<PomoState>(freshPomo);
  const toast = useToast();
  const { data: settings } = useQuery("settings.all");
  const desktopOn = settings?.desktop_notices === "on";
  useEffect(() => {
    setState(parsePomo(localStorage.getItem(POMO_KEY)));
    const onStorage = (e: StorageEvent) => {
      if (e.key === POMO_KEY) setState(parsePomo(e.newValue));
    };
    const onLocal = () => setState(parsePomo(localStorage.getItem(POMO_KEY)));
    const onHide = () => flushFocusTime(Date.now(), true);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") onHide();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(POMO_EVENT, onLocal);
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(POMO_EVENT, onLocal);
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  const save = useCallback(
    (s: PomoState, opts?: PomoSaveOpts) => {
      const prev = parsePomo(localStorage.getItem(POMO_KEY));
      // Capture any uncounted focus time from the outgoing state before overwriting localStorage,
      // unless explicitly skipped (e.g. away auto-pause discarding uncounted away time).
      if (!opts?.skipFlush) flushFocusTime(Date.now(), false);
      setState(s);
      localStorage.setItem(POMO_KEY, JSON.stringify(s));
      window.dispatchEvent(new Event(POMO_EVENT));
      if (opts?.silent) return;
      if (!prev.running && s.running) {
        chime(POMO_START_NOTES);
        toast(startMessage(prev, s), "neutral");
      } else if (!s.running && (prev.phase !== s.phase || prev.round !== s.round)) {
        chime(s.phase === "done" ? POMO_DONE_NOTES : POMO_START_NOTES);
        toast(switchMessage(s), s.phase === "done" ? "success" : "neutral");
      }
    },
    [toast],
  );
  useEffect(() => {
    const t = tickPomo(pomo, now);
    if (t) {
      const msg = pomoEndMessage(t.ended, t.state);
      save(t.state, { silent: true });
      chime(t.state.phase === "done" ? POMO_DONE_NOTES : POMO_END_NOTES);
      toast(msg, "success", undefined, END_TOAST_MS);
      if (desktopOn && document.visibilityState === "hidden") desktopNotice(msg);
      return;
    }
    // Do not flush while hidden: if the user stays away past the grace limit, FocusFloat auto-pauses
    // and discards that entire away duration without having written it to SQLite.
    if (document.visibilityState === "hidden") return;
    if (focusSaveDue(pomo, now)) {
      const taken = takeFocusDelta(parsePomo(localStorage.getItem(POMO_KEY)), now);
      if (!taken) return;
      setState(taken.state);
      localStorage.setItem(POMO_KEY, JSON.stringify(taken.state));
      window.dispatchEvent(new Event(POMO_EVENT));
      void dbCall("focus.addTime", { day: todayIST(now), ms: taken.delta }).catch(() => {});
    }
  }, [pomo, now, save, toast, desktopOn]);
  return [pomo, save];
}

type Row = { work: string; rest: string };
const toRow = (r: PomoRound): Row => ({ work: String(r.work), rest: String(r.rest) });
const toRound = (r: Row): PomoRound => ({ work: Number(r.work), rest: Number(r.rest) });

/** The gear's dialog: the same focus and break every round, or each round its own (a stack). Saving starts the clock
 *  over at round 1. Opened again, it shows the current stack (as "Same every round" when the rounds are all alike). */
export function PomodoroSetup({
  open,
  onClose,
  rounds,
  busy,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  rounds: PomoRound[];
  busy: boolean; // a session is under way: saving starts it over
  onSave: (rounds: PomoRound[]) => void;
}) {
  const [mode, setMode] = useState<"same" | "each">("same");
  const [same, setSame] = useState({ work: "25", rest: "5", count: "4" });
  const [rows, setRows] = useState<Row[]>([]);
  // fill the form from the current stack each time it opens
  useEffect(() => {
    if (!open) return;
    const u = asUniform(rounds);
    setMode(u ? "same" : "each");
    setSame(
      u
        ? { work: String(u.work), rest: String(u.rest), count: String(u.count) }
        : { work: "25", rest: "5", count: "4" },
    );
    setRows(rounds.map(toRow));
  }, [open, rounds]);

  const built: PomoRound[] =
    mode === "same"
      ? uniformRounds(
          Number(same.work),
          Number(same.rest),
          Math.max(0, Math.min(99, Math.floor(Number(same.count)) || 0)),
        )
      : rows.map(toRound);
  const blank =
    mode === "same"
      ? Object.values(same).some((v) => v.trim() === "")
      : rows.some((r) => !r.work.trim() || !r.rest.trim());
  const problem = blank
    ? "Fill in every box."
    : mode === "same" && !Number.isInteger(Number(same.count))
      ? "Rounds is a whole number."
      : checkRounds(built);

  const switchMode = (m: "same" | "each") => {
    // carry what's typed across: one row copied for each round, or the first row as "the same"
    if (m === "each" && mode === "same" && !checkRounds(built)) setRows(built.map(toRow));
    if (m === "same" && mode === "each" && rows[0]) setSame({ ...rows[0], count: String(rows.length) });
    setMode(m);
  };
  const setRow = (i: number, key: keyof Row, v: string) =>
    setRows(rows.map((r, j) => (j === i ? { ...r, [key]: v } : r)));
  const [w0, w1] = POMO_LIMITS.work;
  const [r0, r1] = POMO_LIMITS.rest;
  const [n0, n1] = POMO_LIMITS.rounds;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Pomodoro rounds"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!!problem} onClick={() => onSave(built)}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Segmented
          label="How the rounds are set"
          value={mode}
          onChange={switchMode}
          segments={[
            { value: "same", label: "Same every round" },
            { value: "each", label: "Each round its own" },
          ]}
        />
        {mode === "same" ? (
          <div className="grid grid-cols-3 gap-3">
            <TextField
              label="Focus (minutes)"
              type="number"
              inputMode="numeric"
              min={w0}
              max={w1}
              value={same.work}
              onChange={(e) => setSame({ ...same, work: e.target.value })}
            />
            <TextField
              label="Break (minutes)"
              type="number"
              inputMode="numeric"
              min={r0}
              max={r1}
              value={same.rest}
              onChange={(e) => setSame({ ...same, rest: e.target.value })}
            />
            <TextField
              label="Rounds"
              type="number"
              inputMode="numeric"
              min={n0}
              max={n1}
              value={same.count}
              onChange={(e) => setSame({ ...same, count: e.target.value })}
            />
          </div>
        ) : (
          <div className="grid gap-2">
            <div className="grid grid-cols-[72px_minmax(0,1fr)_minmax(0,1fr)_36px] items-center gap-2 px-0.5">
              <span />
              <Text as="span" variant="caption">
                Focus (minutes)
              </Text>
              <Text as="span" variant="caption">
                Break (minutes)
              </Text>
              <span />
            </div>
            {rows.map((r, i) => {
              const last = i === rows.length - 1;
              return (
                <div key={i} className="grid grid-cols-[72px_minmax(0,1fr)_minmax(0,1fr)_36px] items-center gap-2">
                  <Text as="span" variant="hint">{`Round ${i + 1}`}</Text>
                  <TextField
                    aria-label={`Round ${i + 1}: focus in minutes`}
                    type="number"
                    inputMode="numeric"
                    min={w0}
                    max={w1}
                    value={r.work}
                    onChange={(e) => setRow(i, "work", e.target.value)}
                  />
                  {last ? (
                    <Text as="span" variant="hint" className="px-1">
                      Then done
                    </Text>
                  ) : (
                    <TextField
                      aria-label={`Round ${i + 1}: break in minutes`}
                      type="number"
                      inputMode="numeric"
                      min={r0}
                      max={r1}
                      value={r.rest}
                      onChange={(e) => setRow(i, "rest", e.target.value)}
                    />
                  )}
                  <IconButton
                    size="sm"
                    variant="ghost"
                    label={`Remove round ${i + 1}`}
                    disabled={rows.length <= 1}
                    onClick={() => setRows(rows.filter((_, j) => j !== i))}
                  >
                    <IconTrash />
                  </IconButton>
                </div>
              );
            })}
            <div>
              <Button
                variant="soft"
                size="sm"
                icon={<IconPlus />}
                disabled={rows.length >= n1}
                onClick={() =>
                  setRows([...rows, rows.length ? { ...rows[rows.length - 1] } : { work: "25", rest: "5" }])
                }
              >
                Add a round
              </Button>
            </div>
          </div>
        )}
        {problem ? (
          <Text variant="hint" className="text-red">
            {problem}
          </Text>
        ) : (
          <Text variant="hint">
            {`${built.length} ${built.length === 1 ? "round" : "rounds"}, **${minutesText(stackMinutes(built))}** in all. The last round has no break: the clock stops after its focus.${busy ? " Saving starts the clock over at round 1." : ""}`}
          </Text>
        )}
      </div>
    </Dialog>
  );
}
