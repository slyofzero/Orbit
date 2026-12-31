// check.ts section: focus time (daily Focus timer totals + stats.summary). Run: bun run check
import { addDays } from "@/lib/dates";
import { addFocusTime, mergeDayFocus, parseFocusTime, readFocusTime } from "@/lib/focusTime";
import { checkSetting } from "@/lib/settings";
import { FOCUS_SAVE_MS, focusSaveDue, freshPomo, pausePomo, startPomo, takeFocusDelta } from "@/lib/pomodoro";
import { QUERIES } from "@/lib/db/queries";
import { bunSql, freshDb, ok } from "@/scripts/checks/helpers";

console.log("focus time");
{
  ok(JSON.stringify(readFocusTime("")) === "{}", "blank focus_time parses as empty");
  ok(parseFocusTime("{bad") === null && parseFocusTime("[1]") === null, "a text with nothing of ours returns null");

  // one bad entry never costs the good days
  const kept = (raw: string) => JSON.stringify(readFocusTime(raw));
  const good = '{"2026-12-10":1500000}';
  ok(kept('{"2026-12-10":1500000,"2026-12-29":-1}') === good, "a negative time is left out alone");
  ok(kept('{"2026-13-01":1000,"2026-12-10":1500000}') === good, "a day that doesn't exist is left out alone");
  ok(kept('{"2026-12-10":1500000,"2026-12-11":"5","x":null}') === good, "…so is anything that isn't a time");
  ok(readFocusTime('{"2026-12-10":1500000,"2026-12-11":999999999}')["2026-12-11"] === 86_400_000, "a day has 24 hours");
  ok(kept('{"2026-12-10":1500000,"2026-12-11":60') === '{"2026-12-10":1500000,"2026-12-11":60}', "a cut text is read");
  ok(kept('{"2026-12-10":1500000,,oops}') === good, "…and one with rubbish in it");
  const years: Record<string, number> = {};
  for (let i = 0; i < 800; i++) years[addDays("2024-10-01", i)] = 60_000;
  ok(
    Object.keys(readFocusTime(addFocusTime(JSON.stringify(years), "2026-12-29", 1000))).length === 801,
    "days of more than a year ago are kept",
  );
  ok(
    addFocusTime(good, "2026-12-11", Number.NaN) === good && addFocusTime(good, "bad", 5) === good,
    "a bad save: no change",
  );

  let raw = "";
  raw = addFocusTime(raw, "2026-12-29", 600_000);
  raw = addFocusTime(raw, "2026-12-29", 900_000);
  raw = addFocusTime(raw, "2026-12-28", 1_200_000);
  const parsed = readFocusTime(raw);
  ok(parsed["2026-12-28"] === 1_200_000 && parsed["2026-12-29"] === 1_500_000, "accumulates ms per day");

  const merged = mergeDayFocus(
    [
      { day: "2026-12-28", answered: 1, correct: 1, time_ms: 300_000 },
      { day: "2026-12-29", answered: 0, correct: 0, time_ms: 0 },
    ],
    parsed,
  );
  ok(merged[0].time_ms === 1_500_000, "adds focus ms to question time");
  ok(merged[1].time_ms === 1_500_000, "counts focus-only days");

  // takeFocusDelta tracks uncounted focus time and caps at endsAt
  const base = freshPomo([{ work: 25, rest: 5 }]);
  const t0 = 1_700_000_000_000;
  const started = startPomo(base, t0);
  const first = takeFocusDelta(started, t0 + 20_000);
  ok(first?.delta === 20_000, "first delta is 20s");
  ok(takeFocusDelta(first!.state, t0 + 20_000) === null, "second call at same time returns null");
  const capped = takeFocusDelta(first!.state, t0 + 2 * 3_600_000);
  ok(capped?.delta === 25 * 60_000 - 20_000, "caps delta at phase end (25 min total)");
  ok(takeFocusDelta(pausePomo(started, t0 + 5000), t0 + 10_000) === null, "paused timer yields no delta");

  // Break phase is not counted as study time
  const onBreak = startPomo({ ...base, phase: "break", left: 5 * 60_000 }, t0);
  ok(takeFocusDelta(onBreak, t0 + 60_000) === null, "break phase yields no delta");

  // DB roundtrip: focus.addTime flows into stats.summary days[].time_ms
  const sql = bunSql(freshDb());
  QUERIES["focus.addTime"].run(sql, { day: "2026-12-29", ms: 3_600_000 });
  QUERIES["focus.addTime"].run(sql, { day: "2026-12-29", ms: 1_800_000 });
  const summary = QUERIES["stats.summary"].run(sql, { today: "2026-12-29" });
  const todayRow = summary.days.find((d) => d.day === "2026-12-29");
  ok(todayRow?.time_ms === 5_400_000, "stats.summary includes 1.5h focus time for today");

  // the history in the database survives a damaged row, and a restore of it
  const stored = () =>
    sql.all<{ value: string }>("SELECT value FROM settings WHERE key = 'focus_time' LIMIT 1")[0]?.value ?? "";
  const damage = (value: string) => sql.run("UPDATE settings SET value = ? WHERE key = 'focus_time'", [value]);
  const add = (day: string, ms: number) => QUERIES["focus.addTime"].run(sql, { day, ms });
  for (const [what, value] of [
    ["an impossible day", '{"2026-12-27":1000,"2026-12-28":2000,"2026-12-99":5}'],
    ["a time over 24 hours", '{"2026-12-27":1000,"2026-12-28":2000,"2026-12-26":90000000}'],
    ["a text cut in half", '{"2026-12-27":1000,"2026-12-28":2000,"2026-12-2'],
  ]) {
    damage(value);
    add("2026-12-29", 500);
    const now = readFocusTime(stored());
    ok(
      now["2026-12-27"] === 1000 && now["2026-12-28"] === 2000 && now["2026-12-29"] === 500,
      `${what}: no day is lost`,
    );
  }
  damage('{"2026-12-27":1000,"2026-12-99":5}');
  const seen = QUERIES["stats.summary"].run(sql, { today: "2026-12-29" }).days.find((d) => d.day === "2026-12-27");
  ok(seen?.time_ms === 1000, "the statistics show the good days of a damaged row too");
  ok(checkSetting("focus_time", good).value === good, "a good history is saved as it is");
  ok(checkSetting("focus_time", '{"2026-12-10":1500000,"no":1}').value === good, "…a damaged one without the damage");
  ok(!!checkSetting("focus_time", "hello").error, "…and rubbish is refused, so it can't replace a history");
  damage(good);
  ok(
    !QUERIES["settings.set"].run(sql, { key: "focus_time", value: "hello" }).ok && stored() === good,
    "…in the database too",
  );
  let days = "";
  for (let i = 0; i < 3000; i++) days = i % 7 ? addFocusTime(days, addDays("2026-01-01", i % 90), 1000) : days;
  ok(
    Object.values(readFocusTime(days)).reduce((a, b) => a + b, 0) === 1000 * (3000 - Math.ceil(3000 / 7)),
    "thousands of saves add up to the millisecond",
  );

  // when a running timer saves
  const noon = Date.parse("2026-12-29T12:00:00+05:30");
  const run = startPomo(base, noon);
  ok(
    !focusSaveDue(run, noon + FOCUS_SAVE_MS - 1) && focusSaveDue(run, noon + FOCUS_SAVE_MS),
    "it saves every 5 minutes",
  );
  const after = takeFocusDelta(run, noon + FOCUS_SAVE_MS)!.state;
  ok(!focusSaveDue(after, noon + FOCUS_SAVE_MS + 1000), "…and then waits again");
  const late = Date.parse("2026-12-29T23:59:00+05:30");
  ok(
    !focusSaveDue(startPomo(base, late), late + 59_000) && focusSaveDue(startPomo(base, late), late + 60_000),
    "…at midnight at once",
  );
  ok(!focusSaveDue(pausePomo(run, noon + 1000), noon + 9e6), "…never while paused");
  ok(!focusSaveDue(startPomo({ ...base, phase: "break", left: 300_000 }, noon), noon + 9e6), "…nor in a break");
  // whatever the moments it is saved at, a whole focus counts once
  let state = run;
  let total = 0;
  for (const at of [7_000, 7_000, 301_000, 700_500, 1_499_999, 1_600_000, 5_000_000]) {
    const t = takeFocusDelta(state, noon + at);
    if (t) [state, total] = [t.state, total + t.delta];
  }
  ok(total === 25 * 60_000, "a whole focus counts exactly once, however it is saved");
}
