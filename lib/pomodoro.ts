// The Pomodoro clock of the Focus room (components/planner/Pomodoro.tsx, usePomodoro). The student sets a stack of
// rounds (the same focus and break every round, or each round its own); the clock runs focus, break, focus… and
// stops after the last round's focus (that round's break is never played). The state is kept in the browser
// (localStorage), so a reload or another tab carries on; while it runs only the moment it ends is stored, so it
// keeps time with the tab closed.

import { todayIST } from "@/lib/dates";

export type PomoPhase = "focus" | "break" | "done";
export type PomoMode = "orbit" | "away";
export type PomoRound = { work: number; rest: number }; // minutes

export const isAwayMode = (s: Pick<PomoState, "mode">): boolean => s.mode === "away";

export const POMO_LIMITS = { work: [1, 180], rest: [1, 60], rounds: [1, 12] } as const;
export const DEFAULT_ROUNDS: PomoRound[] = uniformRounds(25, 5, 4);

/** Away-from-tab guard thresholds while a focus timer is running (never applied during breaks). */
export const AWAY_WARN_MS = 5 * 60_000; // 5:00 — warning alarm
export const AWAY_URGENT_MS = 6 * 60_000 + 50_000; // 6:50 — big urgent alarm (10s left)
export const AWAY_PAUSE_MS = 7 * 60_000; // 7:00 — auto-pause & drop away time
export const AWAY_EXTEND_MAX_MS = 5 * 60_000; // max +5:00 extension

export type PomoAway = {
  awayAt: number; // epoch ms when the user left the Orbit tab
  leftAtAway: number; // remaining focus ms when they left (auto-pause rewinds here)
  extraMs: number; // extension granted so far (0..AWAY_EXTEND_MAX_MS)
  warned: boolean;
  urgentFired: boolean;
};

export const PHASE_LABEL: Record<PomoPhase, string> = { focus: "Focus", break: "Break", done: "All rounds done" };

export type PomoState = {
  rounds: PomoRound[];
  round: number; // index into rounds
  phase: PomoPhase;
  running: boolean;
  endsAt: number | null; // epoch ms, while running
  left: number; // ms left, while paused
  countedAt?: number | null; // epoch ms up to which the current running focus phase has been recorded
  mode?: PomoMode; // "orbit" (default): 7-min away guard; "away": off-screen reading/tasks, no away guard
};

export function uniformRounds(work: number, rest: number, count: number): PomoRound[] {
  return Array.from({ length: count }, () => ({ work, rest }));
}

/** The rounds as one focus, break and count when they're all the same, else null (a custom stack). */
export function asUniform(rounds: PomoRound[]): { work: number; rest: number; count: number } | null {
  const [a] = rounds;
  if (!a) return null;
  return rounds.every((r) => r.work === a.work && r.rest === a.rest)
    ? { work: a.work, rest: a.rest, count: rounds.length }
    : null;
}

const within = (n: unknown, [lo, hi]: readonly [number, number]) =>
  typeof n === "number" && Number.isInteger(n) && n >= lo && n <= hi;

/** What's wrong with a stack, in words, or null when it's fine. Breaks of the last round aren't played but still
 *  have to be a valid number, so a round can move without breaking the stack. */
export function checkRounds(rounds: PomoRound[]): string | null {
  if (!within(rounds.length, POMO_LIMITS.rounds))
    return `Have ${POMO_LIMITS.rounds[0]} to ${POMO_LIMITS.rounds[1]} rounds.`;
  for (const [i, r] of rounds.entries()) {
    if (!within(r.work, POMO_LIMITS.work))
      return `Round ${i + 1}: focus is ${POMO_LIMITS.work[0]} to ${POMO_LIMITS.work[1]} whole minutes.`;
    if (!within(r.rest, POMO_LIMITS.rest))
      return `Round ${i + 1}: a break is ${POMO_LIMITS.rest[0]} to ${POMO_LIMITS.rest[1]} whole minutes.`;
  }
  return null;
}

/** Minutes from the first focus to the end of the last (the last break isn't played). */
export function stackMinutes(rounds: PomoRound[]): number {
  return rounds.reduce((s, r, i) => s + r.work + (i < rounds.length - 1 ? r.rest : 0), 0);
}

/** "24:59" (minutes can pass 59: "90:00"). Rounds up, so a fresh 25 minutes shows 25:00 until a second has gone. */
export function pomoText(ms: number): string {
  const sec = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** "2 h 5 min", "45 min", "1 h". */
export function minutesText(m: number): string {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? (r ? `${h} h ${r} min` : `${h} h`) : `${r} min`;
}

export function phaseMs(s: Pick<PomoState, "rounds" | "round" | "phase">): number {
  const r = s.rounds[s.round];
  if (!r || s.phase === "done") return 0;
  return (s.phase === "focus" ? r.work : r.rest) * 60_000;
}

/** Round 1's focus, paused. */
export function freshPomo(rounds: PomoRound[] = DEFAULT_ROUNDS, mode?: PomoMode): PomoState {
  const s = { rounds, round: 0, phase: "focus" as const, running: false, endsAt: null };
  return mode === "away" ? { ...s, left: phaseMs(s), mode } : { ...s, left: phaseMs(s) };
}

/** Milliseconds left in the phase. Clamped to `s.left` so a render with a tick slightly behind `Date.now()`
 *  right after Start or Resume never flashes an extra second (e.g. 25:01 for a 25:00 timer). */
export function pomoLeft(s: PomoState, now: number): number {
  return s.running && s.endsAt != null ? Math.min(s.left, Math.max(0, s.endsAt - now)) : s.left;
}

export const startPomo = (s: PomoState, now: number): PomoState =>
  s.running || s.phase === "done"
    ? s
    : { ...s, running: true, endsAt: now + s.left, countedAt: s.phase === "focus" ? now : null };

export const pausePomo = (s: PomoState, now: number): PomoState =>
  s.running ? { ...s, running: false, endsAt: null, left: pomoLeft(s, now), countedAt: null } : s;

/** Pauses a running focus timer and rewinds remaining time to `left` (used on away auto-pause so the away duration
 *  is dropped from both the timer and the day's study total). */
export const pausePomoAt = (s: PomoState, left: number): PomoState => ({
  ...s,
  running: false,
  endsAt: null,
  left: Math.max(0, Math.min(phaseMs(s), left)),
  countedAt: null,
});

/** Begins tracking an away period for a running focus timer, or returns null for paused/break/done/off-screen. */
export function startAway(s: PomoState, now: number): PomoAway | null {
  if (!s.running || s.phase !== "focus" || s.endsAt == null || isAwayMode(s)) return null;
  return { awayAt: now, leftAtAway: pomoLeft(s, now), extraMs: 0, warned: false, urgentFired: false };
}

/** Extends an active away grace window by up to `AWAY_EXTEND_MAX_MS` total (5 min max). Returns null when maxed. */
export function extendAway(away: PomoAway, addMs = AWAY_EXTEND_MAX_MS): PomoAway | null {
  const room = AWAY_EXTEND_MAX_MS - away.extraMs;
  if (room <= 0) return null;
  const grant = Math.min(room, Math.max(0, Math.round(addMs)));
  if (grant <= 0) return null;
  return { ...away, extraMs: away.extraMs + grant, warned: false, urgentFired: false };
}

export type AwayAction =
  | { action: "warn"; away: PomoAway }
  | { action: "urgent"; away: PomoAway }
  | { action: "auto-pause"; next: PomoState };

/** Checks whether a hidden running focus timer should raise its 5:00 warning, its 6:50 big alarm, or auto-pause at 7:00.
 *  Skips all alarms when the break starts within 5 minutes of leaving (including after any extension). */
export function evalAway(s: PomoState, away: PomoAway | null, now: number): AwayAction | null {
  if (!away || !s.running || s.phase !== "focus" || s.endsAt == null || isAwayMode(s)) return null;
  if (s.endsAt - away.awayAt <= AWAY_WARN_MS + away.extraMs) return null;
  const elapsed = Math.max(0, now - away.awayAt);
  if (elapsed >= AWAY_PAUSE_MS + away.extraMs) {
    return { action: "auto-pause", next: pausePomoAt(s, away.leftAtAway) };
  }
  if (elapsed >= AWAY_URGENT_MS + away.extraMs && !away.urgentFired) {
    return { action: "urgent", away: { ...away, warned: true, urgentFired: true } };
  }
  if (elapsed >= AWAY_WARN_MS + away.extraMs && !away.warned) {
    return { action: "warn", away: { ...away, warned: true } };
  }
  return null;
}

/** The phase from the start again, paused. */
export const resetPomo = (s: PomoState): PomoState => ({
  ...s,
  running: false,
  endsAt: null,
  left: phaseMs(s),
  countedAt: null,
});

/** How often a running timer saves its time to the database. Nothing is lost in between: `countedAt` in localStorage says
 *  what is still to be saved, and pausing, a phase's end or leaving the tab saves it too. Every save makes the open
 *  statistics read again, so not too often. */
export const FOCUS_SAVE_MS = 5 * 60_000;

/** Is it time to save the running focus? Also as soon as a new day starts, so each day gets its own time. */
export function focusSaveDue(s: PomoState, now: number): boolean {
  if (!s.running || s.phase !== "focus" || s.endsAt == null) return false;
  const from = s.countedAt ?? s.endsAt - s.left;
  return now - from >= FOCUS_SAVE_MS || todayIST(from) !== todayIST(now);
}

/** Uncounted elapsed milliseconds of a running focus phase (capped at `endsAt`), plus the state with `countedAt`
 *  moved forward so those milliseconds are never counted twice. Returns null if not in a running focus phase or
 *  nothing new has elapsed. */
export function takeFocusDelta(s: PomoState, now: number): { delta: number; state: PomoState } | null {
  if (!s.running || s.phase !== "focus" || s.endsAt == null) return null;
  const until = Math.min(now, s.endsAt);
  const from = s.countedAt ?? s.endsAt - s.left;
  const delta = Math.max(0, until - from);
  if (delta <= 0) return null;
  return { delta, state: { ...s, countedAt: until } };
}

const at = (s: PomoState, round: number, phase: PomoPhase): PomoState => {
  const n = { ...s, round, phase, running: false, endsAt: null, countedAt: null };
  return { ...n, left: phaseMs(n) };
};

/** The next phase, paused at its full length: focus → its break (or done after the last round), break → the next
 *  round's focus, done → round 1 again. Used both when a phase ends and for Skip. */
export function nextPomo(s: PomoState): PomoState {
  if (s.phase === "focus") return s.round >= s.rounds.length - 1 ? at(s, s.round, "done") : at(s, s.round, "break");
  if (s.phase === "break") return at(s, s.round + 1, "focus");
  return freshPomo(s.rounds, s.mode);
}

/** A running phase that has reached its end moves on: focus → its break (running automatically from `endsAt`),
 *  or done after the last round; break → the next round's focus (paused). If a focus ended long enough ago that its
 *  auto-started break would already be over by `now`, it lands on the next round's focus, paused. */
export function tickPomo(s: PomoState, now: number): { state: PomoState; ended: PomoPhase } | null {
  if (!s.running || s.endsAt == null || now < s.endsAt) return null;
  if (s.phase === "focus") {
    const next = nextPomo(s);
    if (next.phase === "break") {
      const breakEndsAt = s.endsAt + next.left;
      if (now < breakEndsAt) {
        return { state: { ...next, running: true, endsAt: breakEndsAt, countedAt: null }, ended: "focus" };
      }
      return { state: nextPomo(next), ended: "break" };
    }
    return { state: next, ended: "focus" };
  }
  return { state: nextPomo(s), ended: s.phase };
}

/** What the clock says when a phase ends. */
export function pomoEndMessage(ended: PomoPhase, next: PomoState): string {
  if (next.phase === "done") return `All **${next.rounds.length} rounds** done. Well worked.`;
  const r = next.rounds[next.round];
  if (ended === "focus") {
    return next.running
      ? `Focus done. Your **${r.rest}-minute** break has started.`
      : `Focus done. Take a **${r.rest}-minute** break.`;
  }
  return `Break over. Round ${next.round + 1}: **${r.work} minutes** of focus.`;
}

/** The line under the time: what comes after this phase. */
export function pomoThen(s: PomoState): string {
  if (s.phase === "done") return `${s.rounds.length} rounds, ${minutesText(stackMinutes(s.rounds))} in all`;
  if (s.phase === "break") return `Then round ${s.round + 2}: ${s.rounds[s.round + 1].work} minutes of focus`;
  return s.round >= s.rounds.length - 1 ? "The last round, then done" : `Then a ${s.rounds[s.round].rest}-minute break`;
}

/** A saved state, checked; anything odd gives a fresh clock (with the saved rounds when only those are fine). */
export function parsePomo(raw: string | null): PomoState {
  let v: Partial<PomoState> | null = null;
  try {
    v = raw ? JSON.parse(raw) : null;
  } catch {
    return freshPomo();
  }
  const rounds = v && Array.isArray(v.rounds) && v.rounds.every((r) => r && typeof r === "object") ? v.rounds : null;
  if (!v || !rounds || checkRounds(rounds)) return freshPomo();
  const clean = rounds.map((r) => ({ work: r.work, rest: r.rest }));
  const ok =
    Number.isInteger(v.round) &&
    v.round! >= 0 &&
    v.round! < clean.length &&
    (v.phase === "focus" || v.phase === "done" || (v.phase === "break" && v.round! < clean.length - 1)) &&
    typeof v.running === "boolean" &&
    (v.endsAt === null || Number.isFinite(v.endsAt)) &&
    (!v.running || (v.endsAt !== null && v.phase !== "done")) &&
    Number.isFinite(v.left) &&
    v.left! >= 0;
  if (!ok) return freshPomo(clean);
  const s: PomoState = {
    rounds: clean,
    round: v.round!,
    phase: v.phase!,
    running: v.running!,
    endsAt: v.endsAt!,
    left: 0,
  };
  if (v.running && v.phase === "focus" && typeof v.countedAt === "number" && Number.isFinite(v.countedAt)) {
    s.countedAt = v.countedAt;
  }
  if (v.mode === "away") s.mode = "away";
  return { ...s, left: Math.min(v.left!, phaseMs(s)) };
}
