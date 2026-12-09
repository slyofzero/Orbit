// The study buddies' modes. Pure functions without hardcoded character data.
//
// Clock modes (India time):
//   active  09:00 - 18:00   lively animations, chatty
//   night   18:00 - 09:00   "night study" (book, lamp), chatty, for a buddy awake then
//   sleep   the buddy's own sleep hours (`Buddy.sleeps`); asleep, a click only gets a sleepy line
// Nocturnal buddies (like the owl) are "active", not "night", when awake after midnight.
// The scenery follows the world's clock instead (WORLD: asleep 00:00 - 09:00), so a city can go to sleep
// around a buddy that never does.
// Party mode (all of today's planned tasks ticked, for 15 minutes) beats every other mode.
// Each buddy specifies its own signature hour via its `special` property.

import type { PetMode, PartyRec, Buddy } from "@/components/companion/types";

export const DAY_FROM = 9; // active mode starts
export const NIGHT_FROM = 18; // night-study mode starts
export const PARTY_MS = 15 * 60 * 1000;
/** Petting a sleeping buddy that has `wake` lines this many times, each within WAKE_GAP_MS of the last, wakes it */
export const WAKE_PETS = 5;
export const WAKE_GAP_MS = 15_000;
/** and it stays up this long, then goes back to sleep if it is still its sleeping time */
export const WAKE_MS = 10 * 60 * 1000;

/** Sleep hours, each [from, to) in whole IST hours; `to` below `from` runs past midnight ([22, 7] is 22:00 - 07:00). */
export type SleepHours = [number, number][];

/** The world's clock, which the scenery follows: asleep from midnight to the start of the day. */
export const WORLD: Pick<Buddy, "sleeps"> = { sleeps: [[0, DAY_FROM]] };

export const asleepAt = (hour: number, sleeps: SleepHours): boolean =>
  sleeps.some(([from, to]) => (from <= to ? hour >= from && hour < to : hour >= from || hour < to));

export const clockMode = (
  hour: number,
  who: Pick<Buddy, "sleeps" | "nocturnal"> = WORLD,
): Exclude<PetMode, "party"> => {
  if (asleepAt(hour, who.sleeps)) return "sleep";
  if (hour >= DAY_FROM && hour < NIGHT_FROM) return "active";
  return who.nocturnal && hour < DAY_FROM ? "active" : "night";
};

/** Is a buddy woken up at `at` (ms; 0 = never) still awake at `now`? */
export const wokenUp = (at: number, now: number): boolean => at > 0 && now >= at && now - at < WAKE_MS;

/** Pets in a row so far: the times of the last pets, each within WAKE_GAP_MS of the next, ending at `now`. */
export const petStreak = (times: number[], now: number): number[] => {
  const all = [...times, now];
  let i = all.length - 1;
  while (i > 0 && all[i] - all[i - 1] <= WAKE_GAP_MS) i--;
  return all.slice(i);
};

/** The buddy's mode; leave out `who` for the scenery's (the world's clock). A woken buddy skips its sleep. */
export const petMode = (
  hour: number,
  who: Pick<Buddy, "sleeps" | "nocturnal"> | undefined,
  partyOn: boolean,
  woken = false,
): PetMode => (partyOn ? "party" : clockMode(hour, woken && who ? { ...who, sleeps: [] } : who));

export const specialOf = (hour: number, buddy: Buddy, mode: PetMode): boolean => {
  if (mode !== "active" && mode !== "night") return false;
  return hour >= buddy.special.from && hour < buddy.special.to;
};

/** The party record: when today's last planned task was ticked (`at` is 0 when it was already complete before Orbit saw it, so no party). */
export const partyActive = (rec: PartyRec, today: string, now: number): boolean =>
  !!rec && rec.date === today && rec.at > 0 && now - rec.at < PARTY_MS;
