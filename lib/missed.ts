// What Orbit said (a sound, a notice from the computer) while none of its tabs was in view, kept until you are back so
// the sound is always explained (components/app/MissedNotices.tsx shows it). Pure; docs/PLANS.md §5g.

import type { IsoDate } from "@/lib/dates";
import { clockTime } from "@/lib/routineFile";

/** `kind`: only the newest of each is kept. `at` = when it was said (ms), `date` = the plan's day then. */
export type Missed = { kind: "routine" | "nudge"; text: string; href?: string | null; at: number; date: IsoDate };

/** Back sooner than this, it is shown as if it was said just now. */
export const JUST_NOW_MS = 2 * 60_000;

/** The kept ones of `today`, oldest first; an older day's or anything unreadable is dropped. */
export function readMissed(saved: string | null, today: IsoDate): Missed[] {
  try {
    const list = JSON.parse(saved ?? "[]") as Missed[];
    return list
      .filter((m) => m.date === today && typeof m.text === "string" && Number.isFinite(m.at))
      .sort((a, b) => a.at - b.at);
  } catch {
    return [];
  }
}

export const withMissed = (list: readonly Missed[], m: Missed): Missed[] => [
  ...list.filter((x) => x.kind !== m.kind),
  m,
];

/** What the toast says at `now`: with the time it was said, unless that was a moment ago. */
export function missedText(m: Missed, now: number): string {
  if (now - m.at < JUST_NOW_MS) return m.text;
  const minutes = Math.floor((m.at - Date.parse(`${m.date}T00:00:00+05:30`)) / 60_000);
  return `While you were away, at ${clockTime(minutes)}: ${m.text}`;
}
