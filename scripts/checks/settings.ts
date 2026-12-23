// check.ts section: settings (lib/settings.ts), the day's end hour and when mistakes come back. Run: bun run check
import { dayLock, LOCK_HOUR, lockedDaysText, lockHour, lockLabel, setLockHour } from "@/lib/dashboard";
import { addDays, DAY_ENDS_AT, dayEnd, dayEndsAt, planClock, planToday, setDayEnd, todayIST } from "@/lib/dates";
import { dayClockView } from "@/lib/dayClock";
import { QUERIES } from "@/lib/db/queries";
import { REVISIT_DEFAULT } from "@/lib/mistakes";
import { checkSetting, cosmicMode, dayEndLabel, readSettings, SETTING_DEFAULTS } from "@/lib/settings";
import { bunSql, freshDb, ok, run, seed } from "@/scripts/checks/helpers";

console.log("settings");
{
  ok(
    Number(SETTING_DEFAULTS.day_ends_at) === DAY_ENDS_AT && Number(SETTING_DEFAULTS.revisit_days) === REVISIT_DEFAULT,
    "the defaults match the day's end hour and the mistakes' own default",
  );
  ok(
    ["on", "asked", "off"].every((v) => cosmicMode(v, true) === "off" && cosmicMode(v, false) === v),
    "cosmic events: locked means off whatever is saved, unlocked follows the choice",
  );
  ok(
    SETTING_DEFAULTS.cosmic === "on" && cosmicMode("on") === "on",
    "cosmic events are on by default and not locked (COSMIC_LOCKED)",
  );
  ok(
    checkSetting("cosmic", "asked").value === "asked" && checkSetting("cosmic", "sometimes").value === null,
    "cosmic: on, asked or off",
  );
  ok(
    checkSetting("theme", "dark").value === "dark" && checkSetting("theme", "blue").error !== null,
    "theme: light, dark or system",
  );
  ok(
    checkSetting("ambient", "off").value === "off" && checkSetting("buddy", "on").value === "on",
    "the floating symbols and the buddy: on or off",
  );
  ok(
    checkSetting("day_ends_at", "0").value === "0" &&
      checkSetting("day_ends_at", "5").value === "5" &&
      checkSetting("day_ends_at", "6").value === null &&
      checkSetting("day_ends_at", "2.5").value === null,
    "the day ends at midnight up to 5 AM, whole hours",
  );
  ok(
    checkSetting("revisit_days", " 7 ").value === "7" &&
      checkSetting("revisit_days", "0").value === null &&
      checkSetting("revisit_days", "31").value === null,
    "mistakes come back after 1 to 30 days",
  );
  ok(checkSetting("cosmic", "").value === "", "an empty value goes back to the default");
  const s = readSettings([
    { key: "cosmic", value: "off" },
    { key: "day_ends_at", value: "9" }, // a bad value from an old or hand-edited backup
    { key: "nonsense", value: "x" },
  ]);
  ok(s.cosmic === "off" && s.day_ends_at === "3" && !("nonsense" in s), "a bad or unknown row reads as the default");
  ok(dayEndLabel(0) === "Midnight" && dayEndLabel(2) === "2 AM", "the hour's label");
}

console.log("the day ends at the chosen hour");
{
  const ist = (d: number, h: number, m = 0) => Date.UTC(2026, 11, d, h, m) - 330 * 60_000;
  ok(planToday(ist(10, 0, 30), 0) === "2026-12-10", "ending at midnight: 12:30 AM is already the new day");
  ok(planToday(ist(10, 4, 30), 5) === "2026-12-09", "ending at 5 AM: 4:30 AM is still the day before");
  ok(planClock(ist(10, 4), 5).hour === 28, "…and it is hour 28 of it");
  ok(dayEndsAt("2026-12-09", 0) === ist(10, 0), "a day that ends at midnight ends on the dot");

  const before = dayEnd();
  setDayEnd(1);
  ok(dayEnd() === 1 && planToday(ist(10, 1, 30)) === "2026-12-10", "the chosen hour is what planToday uses");
  setDayEnd(7);
  ok(dayEnd() === 1, "an hour out of range is ignored");
  setDayEnd(before);

  const view = (now: number, ends: number) =>
    dayClockView({ now, today: "2026-12-09", done: 0, total: 10, streak: 0, ends });
  const midnight = view(ist(9, 23), 0);
  ok(midnight.until === "12:00 AM" && !midnight.late, "the day clock at midnight: no extra hours");
  ok(view(ist(10, 1), 2).late && view(ist(10, 1), 2).until === "2:00 AM", "ending at 2 AM: 1 AM is extra hours");
}

console.log("mistakes come back after the chosen days");
{
  const d = freshDb();
  const s = bunSql(d);
  seed(d, 2);
  const day = addDays(todayIST(), -2);
  run(
    d,
    `INSERT INTO new_plans(id, name, starts_on, ends_on, is_active, created_at, updated_at)
       VALUES ('pl_1', 'P', '${day}', '${addDays(day, 30)}', 1, 0, 0);
     INSERT INTO v_days(plan_id, on_date) VALUES ('pl_1', '${day}');
     INSERT INTO v_day_questions (day_id, question_id, position) VALUES ('pl_1@${day}', 'q_0', 1);`,
  );
  QUERIES["question.record"].run(s, { answers: [{ questionId: "q_0", outcome: "incorrect", timeMs: 1 }], day });
  // the tick is from now (IST), later than the day, so the count starts today
  const today = todayIST();
  const back = () => QUERIES["mistakes.log"].run(s, undefined as never).days[0]?.revisits[0]?.on;
  const set = (value: string) => QUERIES["settings.set"].run(s, { key: "revisit_days", value });
  ok(back() === addDays(today, REVISIT_DEFAULT), "by default a mistake comes back after the default days");
  ok(set("7").ok && back() === addDays(today, 7), "after 7 days when that is chosen");
  ok(!set("40").ok && back() === addDays(today, 7), "a value out of range is refused and changes nothing");
  run(d, `UPDATE settings SET value = '99' WHERE key = 'revisit_days'`); // as a bad backup could bring
  ok(back() === addDays(today, REVISIT_DEFAULT), "a bad stored value counts as the default, as the page reads it");
  ok(set("").ok && back() === addDays(today, REVISIT_DEFAULT), "cleared: back to the default");
}

console.log("today locks at the chosen hour");
{
  ok(Number(SETTING_DEFAULTS.lock_hour) === LOCK_HOUR, "the default is the lock hour");
  ok(
    checkSetting("lock_hour", "6").value === "6" &&
      checkSetting("lock_hour", "24").value === "24" &&
      checkSetting("lock_hour", "5").value === null &&
      checkSetting("lock_hour", "25").value === null,
    "today locks from 6 AM to 11 PM, or never (24)",
  );
  const d = "2026-12-10";
  ok(dayLock(d, d, 10, 9) === "locked" && dayLock(d, d, 10, 18) === "open", "10 AM: locked at 9 AM, open with 6 PM");
  ok(dayLock(d, d, 26, 24) === "open", "never: today stays open even past midnight");
  ok(dayLock("2026-12-09", d, 1, 24) === "locked", "never still locks past days");
  ok(
    lockLabel(9) === "9 AM" && lockLabel(12) === "Noon" && lockLabel(18) === "6 PM" && lockLabel(24) === "Never",
    "labels",
  );
  ok(
    lockedDaysText(24) === "Past days are locked" &&
      lockedDaysText(9) === "Past days, and today after 9 AM, are locked",
    "the sentence the planner shows",
  );
  const before = lockHour();
  setLockHour(30);
  ok(lockHour() === before, "an hour out of range is ignored");
  setLockHour(before);

  const db = freshDb();
  const s = bunSql(db);
  seed(db, 1);
  const today = todayIST();
  run(
    db,
    `INSERT INTO new_plans(id, name, starts_on, ends_on, is_active, created_at, updated_at)
       VALUES ('pl_1', 'P', '${today}', '${addDays(today, 30)}', 1, 0, 0);
     INSERT INTO v_days(plan_id, on_date) VALUES ('pl_1', '${today}');
     INSERT INTO v_day_questions (day_id, question_id, position) VALUES ('pl_1@${today}', 'q_0', 1);`,
  );
  const unlink = () => QUERIES["plan.unlinkDay"].run(s, { today, hour: 10, dayId: `pl_1@${today}` }).ok;
  ok(!unlink(), "the worker refuses to unlink today after 9 AM by default");
  QUERIES["settings.set"].run(s, { key: "lock_hour", value: "24" });
  ok(unlink(), "…and allows it once today never locks (it reads the setting itself)");
}

console.log("settings.setMany: Save changes in Settings → Study");
{
  const db = freshDb();
  const s = bunSql(db);
  const many = (values: Record<string, string>) => QUERIES["settings.setMany"].run(s, { values });
  const all = () => QUERIES["settings.all"].run(s, undefined as never);
  ok(many({ day_ends_at: "0", lock_hour: "24", revisit_days: "7" }).ok, "saves several at once");
  ok(all().day_ends_at === "0" && all().lock_hour === "24" && all().revisit_days === "7", "…all of them");
  const bad = many({ day_ends_at: "4", lock_hour: "99" });
  ok(!bad.ok && all().day_ends_at === "0" && all().lock_hour === "24", "one bad value: nothing is saved");
  ok(many({ day_ends_at: "" }).ok && all().day_ends_at === SETTING_DEFAULTS.day_ends_at, "empty: back to the default");
}
