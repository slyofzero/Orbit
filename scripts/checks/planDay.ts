// check.ts section: planDay (the plan day ends at 3 AM IST). Run: bun run check
import { dayLock } from "@/lib/dashboard";
import { dayEndsAt, formatLong, istHour, planClock, planToday } from "@/lib/dates";
import { ok } from "@/scripts/checks/helpers";

console.log("planDay");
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

  ok(formatLong("2026-11-20") === "Friday 20 November", "formatLong: v1's long date");
  ok(
    istHour(Date.UTC(2026, 10, 20, 20, 0)) === 1 && istHour(Date.UTC(2026, 10, 20, 6, 29)) === 11,
    "istHour: UTC+5:30",
  );
}
