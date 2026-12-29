// check.ts section: focus time (daily Focus timer totals + stats.summary). Run: bun run check
import { addFocusTime, mergeDayFocus, parseFocusTime, readFocusTime } from "@/lib/focusTime";
import { freshPomo, pausePomo, startPomo, takeFocusDelta } from "@/lib/pomodoro";
import { QUERIES } from "@/lib/db/queries";
import { bunSql, freshDb, ok } from "@/scripts/checks/helpers";

console.log("focus time");
{
  ok(JSON.stringify(readFocusTime("")) === "{}", "blank focus_time parses as empty");
  ok(parseFocusTime("{bad") === null, "invalid JSON returns null");
  ok(parseFocusTime('{"2026-12-29":-1}') === null, "negative ms returns null");
  ok(parseFocusTime('{"2026-13-01":1000}') === null, "bad date key returns null");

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
}
