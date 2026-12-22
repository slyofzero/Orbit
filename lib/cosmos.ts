// Timing, randomness and colour helpers for the cosmic events (components/background/cosmos/events/).
// An event is drawn as a function of its progress t (0 at the start, 1 at the end), so it can be paused,
// slowed down or scrubbed on /dev/animations and always looks the same at the same t.
// Tested in scripts/checks/cosmos.ts.

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Where t sits between a and b, from 0 (at or before a) to 1 (at or after b). */
export function phase(t: number, a: number, b: number): number {
  if (b <= a) return t >= b ? 1 : 0;
  return clamp01((t - a) / (b - a));
}

export const easeIn = (x: number) => x * x * x;
export const easeOut = (x: number) => 1 - (1 - x) ** 3;
export const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
export const smooth = (x: number) => x * x * (3 - 2 * x);

/** 0 at t = 0, up to 1 by t = rise, 1 until t = 1 − fall, back to 0 at t = 1 (smoothed both ways). */
export function envelope(t: number, rise: number, fall: number): number {
  return Math.min(smooth(phase(t, 0, rise)), smooth(1 - phase(t, 1 - fall, 1)));
}

/** Seconds every cosmic event takes to fade in and to fade out. The events appear on their own in the
 *  background while the user works, so none may pop in or vanish: each eases in and out over a few seconds. */
export const FADE_IN = 4;
export const FADE_OUT = 3.5;

/** The fade every cosmic event uses: 0 → 1 over `inS` seconds, 1 → 0 over the last `outS`, starting and ending
 *  gently (a smoothed ramp, raised to 1.5 so the first and last moments are faint). `ms` is the event's length.
 *  Neither side takes more than 40% of the event. */
export function fade(t: number, ms: number, inS = FADE_IN, outS = FADE_OUT): number {
  const s = ms / 1000;
  return envelope(t, Math.min(0.4, inS / s), Math.min(0.4, outS / s)) ** 1.5;
}

/** A seeded random number generator (mulberry32): the same seed gives the same numbers in [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** "#rrggbb" + alpha → "rgba(r,g,b,a)" (alpha clamped to 0..1). */
export function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${+clamp01(a).toFixed(3)})`;
}

/** The playback speeds offered on /dev/animations. */
export const COSMIC_SPEEDS = [0.25, 0.5, 1, 2] as const;

/** One frame of playback: progress t moved on by dt ms at `speed`. Past the end it wraps (loop) or stops. */
export function advance(t: number, dtMs: number, lengthMs: number, speed: number, loop: boolean) {
  const next = Math.max(0, t + (Math.max(0, dtMs) * speed) / lengthMs);
  if (next < 1) return { t: next, done: false };
  return loop ? { t: next % 1, done: false } : { t: 1, done: true };
}

/** Is it time to draw again at `fps`? `last` is what the previous draw returned (-Infinity before the first).
 *  Returns the new `last` when it is, null when this screen refresh can be skipped. It stays on the beat, so the
 *  rate holds on any screen, and starts afresh after a long pause. */
export function frameDue(now: number, last: number, fps: number): number | null {
  const gap = 1000 / fps;
  const since = now - last;
  if (since < gap - 1) return null; // a refresh a hair early still counts
  return since < gap * 2 ? last + gap : now;
}

/** Which moments (their progress `ats`) a frame passed going from `from` to `to`: those after `from` up to and
 *  including `to`, in the order they happen. */
export function crossed(from: number, to: number, ats: number[]): number[] {
  return ats
    .map((at, i) => ({ at, i }))
    .filter((m) => m.at > from && m.at <= to)
    .sort((x, y) => x.at - y.at)
    .map((m) => m.i);
}

/** The progress in [a, b] where f(t) reaches `target`, by bisection; f must only rise or only fall over [a, b]. */
export function solveT(f: (t: number) => number, target: number, a = 0, b = 1): number {
  const up = f(b) >= f(a);
  for (let k = 0; k < 40; k++) {
    const m = (a + b) / 2;
    if (f(m) < target === up) a = m;
    else b = m;
  }
  return (a + b) / 2;
}
