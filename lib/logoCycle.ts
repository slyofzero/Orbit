// When the Orbit logo changes its O (components/brand/LogoClock.tsx): a random mark on load, then a
// different random mark after a random 10 to 25 minutes, again and again. `r` is a number in [0, 1)
// (Math.random in the app), passed in so the checks can test the edges.

export const LOGO_MIN_MS = 10 * 60_000;
export const LOGO_MAX_MS = 25 * 60_000;

/** how long the current mark stays: 10 to 25 minutes */
export function logoDelay(r: number): number {
  return Math.round(LOGO_MIN_MS + Math.min(Math.max(r, 0), 1) * (LOGO_MAX_MS - LOGO_MIN_MS));
}

/** any mark, for the first one on load */
export function firstLogo(count: number, r: number): number {
  return Math.min(Math.floor(Math.max(r, 0) * count), count - 1);
}

/** a random mark other than `current`, so a change always shows (with one mark, it stays) */
export function nextLogo(current: number, count: number, r: number): number {
  if (count < 2) return 0;
  const step = 1 + Math.min(Math.floor(Math.max(r, 0) * (count - 1)), count - 2);
  return (current + step) % count;
}
