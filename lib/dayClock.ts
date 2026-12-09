// The Planner's day clock (components/planner/DayClock.tsx): how long is left of the plan's day (it ends at
// 3 AM IST by default, or the hour picked in Settings; docs/PLANS.md §3b) and one line that pushes towards the next goal:
// the 70% that keeps the streak, then the full day. Pure, so it is tested (scripts/checks/dayClock.ts).

import { dayEnd, dayEndsAt, type IsoDate } from "@/lib/dates";
import { STREAK_PART } from "@/lib/runway";

export type DayClockTone = "calm" | "late" | "urgent" | "done";

export interface DayClockView {
  left: number; // ms until the day ends, never below 0
  text: string; // "6h 42m", or "42m 10s" in the last hour
  until: string; // "3:00 AM" ("12:00 AM" when the day ends at midnight)
  tone: DayClockTone; // done: all ticked · urgent: under an hour · late: past midnight · calm: otherwise
  late: boolean; // past midnight: the day's extra hours
  message: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "6h 42m" from an hour up, "42m 10s" below, "0m 00s" at the end. */
export function leftText(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${pad(m)}m` : `${m}m ${pad(s % 60)}s`;
}

const more = (n: number) => `${n} more`;

/** What the clock shows at `now` for plan day `today`, with `done` of `total` tasks and questions ticked
 *  (they count equally, as in the streak) and the current `streak` (today not counted until it reaches 70%). */
export function dayClockView(p: {
  now: number;
  today: IsoDate;
  done: number;
  total: number;
  streak: number;
  ends?: number; // the hour the day ends (lib/dates.ts dayEnd); default: the user's
}): DayClockView {
  const ends = p.ends ?? dayEnd();
  const end = dayEndsAt(p.today, ends);
  const left = Math.max(0, end - p.now);
  const late = ends > 0 && end - p.now <= ends * 3_600_000; // never when the day ends at midnight
  const until = `${ends === 0 ? 12 : ends}:00 AM`;
  const toStreak = Math.max(0, Math.ceil(STREAK_PART * p.total - 1e-9) - p.done);
  const toAll = Math.max(0, p.total - p.done);
  const allDone = p.total > 0 && toAll === 0;
  const tone: DayClockTone = allDone ? "done" : left < 3_600_000 ? "urgent" : late ? "late" : "calm";
  const view = (message: string): DayClockView => ({ left, text: leftText(left), until, tone, late, message });

  if (allDone) return view("Everything for today is done. Rest well, or get a head start on tomorrow.");
  if (toStreak === 0)
    return view(
      `Today already counts${p.streak > 1 ? ` (a ${p.streak}-day streak)` : ""}. ${more(toAll)} and it's a full win.`,
    );
  const goal = p.streak > 0 ? `to keep your ${p.streak}-day streak` : "and today starts a new streak";
  if (tone === "urgent") return view(`Under an hour left. ${more(toStreak)} ${goal}. You can do this.`);
  if (late) return view(`Extra hours, past midnight. ${more(toStreak)} before ${until} ${goal}.`);
  return view(`${more(toStreak)} ${goal}, ${more(toAll)} for a full day.`);
}
