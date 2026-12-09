// check.ts section: dayClock (the plan day ends at 3 AM IST; the Planner's countdown). Run: bun run check
import { dayLock } from "@/lib/dashboard";
import { dayEndsAt, planClock, planToday } from "@/lib/dates";
import { dayClockView, leftText } from "@/lib/dayClock";
import { ok } from "@/scripts/checks/helpers";

console.log("dayClock");
{
  // IST = UTC+5:30, so 9 Dec 00:00 IST = 8 Dec 18:30 UTC
  const ist = (d: number, h: number, m = 0) => Date.UTC(2026, 11, d, h, m) - 330 * 60_000;

  ok(planToday(ist(9, 23, 59)) === "2026-12-09", "before midnight it is that day");
  ok(planToday(ist(10, 0, 30)) === "2026-12-09", "after midnight it is still the day before");
  ok(planToday(ist(10, 2, 59)) === "2026-12-09", "until 2:59 AM it is still the day before");
  ok(planToday(ist(10, 3, 0)) === "2026-12-10", "the new day starts at 3 AM");
  ok(planClock(ist(10, 1, 10)).hour === 25, "1 AM the next morning is hour 25 of the plan day");
  ok(planClock(ist(10, 8, 59)).hour === 8, "8:59 AM is hour 8 of the new day");
  ok(dayEndsAt("2026-12-09") === ist(10, 3), "a day ends at 3 AM the morning after");
  const lockAt = (date: string, now: number) => {
    const c = planClock(now);
    return dayLock(date, c.today, c.hour);
  };
  ok(lockAt("2026-12-09", ist(10, 1)) === "locked", "after midnight the day is still locked for editing (past 9 AM)");
  ok(lockAt("2026-12-10", ist(10, 2)) === "free", "the calendar day after midnight is still a future day until 3 AM");
  ok(lockAt("2026-12-10", ist(10, 4)) === "open", "at 4 AM the new day is today and open until 9 AM");

  ok(leftText(6 * 3_600_000 + 42 * 60_000 + 5_000) === "6h 42m", "hours and minutes from an hour up");
  ok(leftText(42 * 60_000 + 7_000) === "42m 07s", "minutes and seconds in the last hour");
  ok(leftText(-5) === "0m 00s", "never below zero");

  const at = (now: number, done: number, total: number, streak: number) =>
    dayClockView({ now, today: "2026-12-09", done, total, streak });
  const evening = at(ist(9, 20), 2, 10, 4);
  ok(evening.tone === "calm" && !evening.late && evening.text === "7h 00m", "evening: calm, 7 hours to 3 AM");
  ok(evening.message === "5 more to keep your 4-day streak, 8 more for a full day.", "evening message");
  ok(at(ist(9, 20), 2, 10, 0).message.includes("today starts a new streak"), "no streak: start one");
  const late = at(ist(10, 1), 2, 10, 4);
  ok(late.late && late.tone === "late" && late.text === "2h 00m", "after midnight: the extra hours");
  ok(late.message.startsWith("Extra hours") && late.message.includes("before 3:00 AM"), "late message");
  const urgent = at(ist(10, 2, 30), 2, 10, 4);
  ok(urgent.tone === "urgent" && urgent.text === "30m 00s", "last hour: urgent, with seconds");
  ok(
    at(ist(9, 20), 7, 10, 5).message === "Today already counts (a 5-day streak). 3 more and it's a full win.",
    "70% reached",
  );
  ok(at(ist(9, 20), 10, 10, 5).tone === "done", "all done");
  ok(at(ist(10, 4), 2, 10, 4).left === 0, "after the end nothing is left");
  ok(at(ist(9, 20), 0, 3, 0).message.startsWith("3 more"), "70% of 3 rounds up to all 3");
}
