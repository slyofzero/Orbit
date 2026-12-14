"use client";
// The Pomodoro side of the Planner's clock card (components/planner/DayClock.tsx, its Time left | Pomodoro switch).
// The student sets a stack of rounds with the gear beside the time: the same focus and break every round (and how
// many rounds), or each round its own. The clock runs focus, break, focus… and stops after the last round's focus.
// Rules: lib/pomodoro.ts. The session is kept in the browser (localStorage) and shared with other tabs, so a reload
// carries on; when a phase ends: a chime, a toast, and the next phase waits paused.

import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  Button,
  Dialog,
  IconButton,
  Pill,
  ProgressRing,
  Rich,
  Segmented,
  Text,
  TextField,
  useToast,
} from "@/components/ui";
import {
  IconPauseFill,
  IconPlay,
  IconPlus,
  IconRefresh,
  IconSettings,
  IconSkip,
  IconSparkle,
  IconTomato,
  IconTrash,
} from "@/components/icons";
import { cx, txt } from "@/components/utils";
import {
  asUniform,
  checkRounds,
  freshPomo,
  minutesText,
  nextPomo,
  parsePomo,
  pausePomo,
  PHASE_LABEL,
  phaseMs,
  POMO_LIMITS,
  pomoEndMessage,
  pomoLeft,
  pomoText,
  pomoThen,
  resetPomo,
  stackMinutes,
  startPomo,
  tickPomo,
  uniformRounds,
  type PomoRound,
  type PomoState,
} from "@/lib/pomodoro";

const POMO_KEY = "orbit.pomodoro";

/** The Pomodoro session, kept in the browser and shared with other tabs. A phase that reaches its end moves on to
 *  the next (paused), with a chime and a toast. `now` comes from the card's one-second tick. */
export function usePomodoro(now: number): [PomoState, (s: PomoState) => void] {
  const [pomo, setState] = useState<PomoState>(freshPomo);
  useEffect(() => {
    setState(parsePomo(localStorage.getItem(POMO_KEY)));
    const onStorage = (e: StorageEvent) => {
      if (e.key === POMO_KEY) setState(parsePomo(e.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const save = useCallback((s: PomoState) => {
    setState(s);
    localStorage.setItem(POMO_KEY, JSON.stringify(s));
  }, []);
  const toast = useToast();
  useEffect(() => {
    const t = tickPomo(pomo, now);
    if (!t) return;
    save(t.state);
    chime();
    toast(pomoEndMessage(t.ended, t.state), "success");
  }, [pomo, now, save, toast]);
  return [pomo, save];
}

/** A small pill for the Time left side while a session runs ("Focus 12:30"), else null. */
export function PomodoroPill({ pomo, now }: { pomo: PomoState; now: number }) {
  const left = pomoLeft(pomo, now);
  if (!pomo.running || left <= 0) return null;
  return (
    <Pill tone={pomo.phase === "focus" ? "accent" : "green"}>{`${PHASE_LABEL[pomo.phase]} ${pomoText(left)}`}</Pill>
  );
}

/** Two soft notes. Browsers can block sound before the page has been clicked; then it's silent. */
function chime() {
  try {
    const a = new AudioContext();
    [660, 880].forEach((f, i) => {
      const o = a.createOscillator();
      const g = a.createGain();
      o.frequency.value = f;
      o.connect(g);
      g.connect(a.destination);
      const t = a.currentTime + i * 0.2;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.start(t);
      o.stop(t + 0.65);
    });
    window.setTimeout(() => void a.close(), 1500);
  } catch {
    // no sound
  }
}

const LINE = {
  focusRunning: "One step at a time. The break comes on its own.",
  focusPaused: "Pick a step, then press **Start**.",
  break: "Stand up, drink some water, look away from the screen.",
  done: "That's the whole stack. Press **Start again** for another, or change it with the gear.",
};

/** The card's body in Pomodoro mode. `action` is the Time left | Pomodoro switch, at the top right. */
export function Pomodoro({
  pomo,
  now,
  onChange,
  action,
}: {
  pomo: PomoState;
  now: number;
  onChange: (s: PomoState) => void;
  action: ReactNode;
}) {
  const [setup, setSetup] = useState(false);
  const left = pomoLeft(pomo, now);
  const total = phaseMs(pomo);
  const { phase } = pomo;
  const focus = phase === "focus";
  const done = phase === "done";
  const fresh = !pomo.running && left === total;
  const tone = focus ? "accent" : "green";
  const gone = done ? 1 : total > 0 ? (total - left) / total : 0;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-2">
          <Text as="span" variant="hint">
            {PHASE_LABEL[phase]}
          </Text>
          {!done && <Pill tone={tone}>{`Round ${pomo.round + 1} of ${pomo.rounds.length}`}</Pill>}
        </span>
        {action}
      </div>
      <div className="mt-2 flex items-center justify-center gap-4">
        <ProgressRing
          value={gone}
          max={1}
          label={done ? "Every round done" : `Share of this ${focus ? "focus" : "break"} gone`}
          tone={tone}
          className="size-[84px] text-[1rem]"
        >
          <span className="grid justify-items-center gap-0.5 leading-none">
            <IconTomato className="size-6" />
            {`${Math.round(gone * 100)}%`}
          </span>
        </ProgressRing>
        <div className="min-w-0">
          <span className="flex items-center gap-1.5">
            <span
              className={cx(
                "block font-display text-[2.6rem] leading-none font-bold tabular-nums",
                focus ? "text-ink" : "text-green",
              )}
              role="timer"
              aria-live="off"
            >
              {txt(done ? "Done" : pomoText(left))}
            </span>
            <IconButton
              size="sm"
              variant="ghost"
              label="Set the rounds: focus, break, how many"
              onClick={() => setSetup(true)}
            >
              <IconSettings />
            </IconButton>
          </span>
          <Text as="span" variant="hint">
            {pomoThen(pomo)}
          </Text>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {done ? (
          <Button variant="primary" size="sm" icon={<IconRefresh />} onClick={() => onChange(freshPomo(pomo.rounds))}>
            Start again
          </Button>
        ) : (
          <>
            <Button
              variant="primary"
              size="sm"
              icon={pomo.running ? <IconPauseFill /> : <IconPlay />}
              onClick={() => onChange(pomo.running ? pausePomo(pomo, Date.now()) : startPomo(pomo, Date.now()))}
            >
              {pomo.running ? "Pause" : fresh ? "Start" : "Resume"}
            </Button>
            <IconButton
              size="sm"
              label="Start this one again"
              onClick={() => onChange(resetPomo(pomo))}
              disabled={fresh}
            >
              <IconRefresh />
            </IconButton>
            <IconButton
              size="sm"
              label={
                focus
                  ? pomo.round === pomo.rounds.length - 1
                    ? "Skip to the end"
                    : "Skip to the break"
                  : "Skip to focus"
              }
              onClick={() => onChange(nextPomo(pomo))}
            >
              <IconSkip />
            </IconButton>
          </>
        )}
      </div>
      <Text variant="muted" className="mt-3 flex items-start gap-1.5">
        <IconSparkle className="mt-0.5 size-4 flex-none text-accent" />
        <Rich text={done ? LINE.done : focus ? (pomo.running ? LINE.focusRunning : LINE.focusPaused) : LINE.break} />
      </Text>
      <PomodoroSetup
        open={setup}
        onClose={() => setSetup(false)}
        rounds={pomo.rounds}
        busy={pomo.running || !(fresh && focus && pomo.round === 0)}
        onSave={(rounds) => {
          onChange(freshPomo(rounds));
          setSetup(false);
        }}
      />
    </>
  );
}

type Row = { work: string; rest: string };
const toRow = (r: PomoRound): Row => ({ work: String(r.work), rest: String(r.rest) });
const toRound = (r: Row): PomoRound => ({ work: Number(r.work), rest: Number(r.rest) });

/** The gear's dialog: the same focus and break every round, or each round its own (a stack). Saving starts the clock
 *  over at round 1. Opened again, it shows the current stack (as "Same every round" when the rounds are all alike). */
function PomodoroSetup({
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
