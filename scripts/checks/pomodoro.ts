// check.ts section: pomodoro (the Planner clock's Pomodoro mode). Run: bun run check
import {
  asUniform,
  AWAY_EXTEND_MAX_MS,
  AWAY_PAUSE_MS,
  AWAY_URGENT_MS,
  AWAY_WARN_MS,
  checkRounds,
  DEFAULT_ROUNDS,
  evalAway,
  extendAway,
  freshPomo,
  isAwayMode,
  minutesText,
  nextPomo,
  parsePomo,
  pausePomo,
  pausePomoAt,
  pomoEndMessage,
  pomoLeft,
  pomoText,
  pomoThen,
  resetPomo,
  stackMinutes,
  startAway,
  startPomo,
  tickPomo,
  uniformRounds,
} from "@/lib/pomodoro";
import { ok } from "@/scripts/checks/helpers";

console.log("pomodoro");
{
  const MIN = 60_000;
  const f = freshPomo();
  ok(DEFAULT_ROUNDS.length === 4 && f.rounds[0].work === 25 && f.rounds[0].rest === 5, "default: 4 rounds of 25 · 5");
  ok(f.phase === "focus" && f.round === 0 && !f.running && f.left === 25 * MIN, "a fresh clock is round 1's focus");

  ok(pomoText(f.left) === "25:00", "shows 25:00");
  ok(pomoText(25 * MIN - 1) === "25:00" && pomoText(24 * MIN + 59_000) === "24:59", "rounds up to the second");
  ok(pomoText(90 * MIN) === "90:00" && pomoText(-5) === "0:00", "long and past times");

  const s = startPomo(f, 1000);
  ok(s.running && s.endsAt === 1000 + 25 * MIN, "start sets the end");
  ok(startPomo(s, 5000) === s, "start while running changes nothing");
  ok(pomoLeft(s, 1000 + 10 * MIN) === 15 * MIN, "time left while running");
  ok(pomoLeft(startPomo(f, 1900), 1000) === 25 * MIN, "stale tick right after start never shows 25:01");
  const p = pausePomo(s, 1000 + 10 * MIN);
  ok(pomoLeft(startPomo(p, 1900), 1000) === 15 * MIN, "stale tick right after resume never adds a second");
  ok(!p.running && p.endsAt === null && p.left === 15 * MIN, "pause keeps what's left");
  ok(pomoLeft(p, 9e12) === 15 * MIN, "a paused clock doesn't move");
  ok(resetPomo(p).left === 25 * MIN, "reset gives the full phase");

  ok(tickPomo(s, 1000 + 25 * MIN - 1) === null, "not over yet");
  const t = tickPomo(s, 1000 + 25 * MIN);
  ok(
    t?.ended === "focus" &&
      t.state.phase === "break" &&
      t.state.running &&
      t.state.endsAt === 1000 + 25 * MIN + 5 * MIN,
    "focus ends into its break, running automatically",
  );
  ok(pomoLeft(t!.state, 1000 + 25 * MIN) === 5 * MIN, "the auto-started break is 5 minutes");
  ok(pomoEndMessage("focus", t!.state).includes("has started"), "end message mentions break started");
  const afterBreak = tickPomo(t!.state, 1000 + 30 * MIN);
  ok(
    afterBreak?.ended === "break" &&
      afterBreak.state.phase === "focus" &&
      afterBreak.state.round === 1 &&
      !afterBreak.state.running,
    "break ends into the next focus, paused",
  );
  const skippedBreak = tickPomo(s, 1000 + 35 * MIN);
  ok(
    skippedBreak?.ended === "break" &&
      skippedBreak.state.phase === "focus" &&
      skippedBreak.state.round === 1 &&
      !skippedBreak.state.running,
    "focus long past its auto-started break lands on next focus, paused",
  );
  ok(tickPomo(p, 9e12) === null, "a paused clock never ends");

  // a custom stack, run to the end: the last round's break isn't played, then it starts over
  const stack = [
    { work: 50, rest: 10 },
    { work: 30, rest: 15 },
    { work: 20, rest: 5 },
  ];
  let c = freshPomo(stack);
  const seen: string[] = [];
  for (let i = 0; i < 6; i++) {
    seen.push(`${c.phase}${c.round + 1}:${c.left / MIN}`);
    c = nextPomo(c);
  }
  ok(seen.join(",") === "focus1:50,break1:10,focus2:30,break2:15,focus3:20,done3:0", `the order (${seen.join(",")})`);
  ok(c.phase === "focus" && c.round === 0 && c.rounds === stack, "after done, round 1 again with the same stack");
  ok(
    startPomo(nextPomo(nextPomo(nextPomo(nextPomo(nextPomo(freshPomo(stack)))))), 0).running === false,
    "done can't run",
  );

  ok(stackMinutes(stack) === 50 + 10 + 30 + 15 + 20, "the stack's length leaves out the last break");
  ok(minutesText(125) === "2 h 5 min" && minutesText(45) === "45 min" && minutesText(60) === "1 h", "minutes in words");

  const b = nextPomo(freshPomo(stack));
  ok(pomoEndMessage("focus", b).includes("10-minute"), "end of focus names the break");
  ok(
    pomoEndMessage("break", nextPomo(b)).includes("Round 2") && pomoEndMessage("break", nextPomo(b)).includes("30"),
    "end of a break names the next focus",
  );
  const last = nextPomo(nextPomo(nextPomo(nextPomo(freshPomo(stack)))));
  ok(pomoEndMessage("focus", nextPomo(last)).includes("3 rounds"), "the end of the stack");
  ok(pomoThen(freshPomo(stack)) === "Then a 10-minute break", "under the time: the break next");
  ok(pomoThen(b).startsWith("Then round 2: 30"), "under a break: the next focus");
  ok(pomoThen(last) === "The last round, then done", "under the last focus");

  ok(asUniform(uniformRounds(25, 5, 3))?.count === 3, "same rounds read as one focus, break and count");
  ok(asUniform(stack) === null, "a custom stack isn't uniform");
  ok(checkRounds(stack) === null && checkRounds(DEFAULT_ROUNDS) === null, "good stacks");
  ok(checkRounds([]) !== null && checkRounds(uniformRounds(25, 5, 13)) !== null, "too few or too many rounds");
  ok(checkRounds([{ work: 0, rest: 5 }])?.startsWith("Round 1: focus") === true, "no focus");
  ok(
    checkRounds([
      { work: 25, rest: 5 },
      { work: 25, rest: 2.5 },
    ])?.startsWith("Round 2: a break") === true,
    "half minutes",
  );

  ok(JSON.stringify(parsePomo(JSON.stringify(s))) === JSON.stringify(s), "a saved state reads back");
  ok(JSON.stringify(parsePomo(JSON.stringify(c))) === JSON.stringify(c), "a saved custom stack reads back");
  ok(parsePomo(null).rounds.length === 4 && parsePomo("{bad").phase === "focus", "nothing or junk gives a fresh clock");
  ok(
    parsePomo(JSON.stringify({ ...s, rounds: [{ work: 999, rest: 5 }] })).rounds === DEFAULT_ROUNDS,
    "bad rounds are refused",
  );
  const odd = parsePomo(JSON.stringify({ ...freshPomo(stack), round: 7 }));
  ok(odd.round === 0 && odd.rounds[0].work === 50, "a bad position keeps the saved rounds, from round 1");
  ok(parsePomo(JSON.stringify({ ...s, endsAt: null })).running === false, "running without an end is refused");
  ok(parsePomo(JSON.stringify({ ...p, left: 99 * MIN })).left === 25 * MIN, "too much time left is cut to the phase");

  // Away-from-tab guard (5:00 warn, 6:50 big alarm, 7:00 auto-pause + rewind, max +5:00 extend, <=5m edge case)
  const focusRun = startPomo(freshPomo(), 10_000);
  const away0 = startAway(focusRun, 10_000)!;
  ok(away0.leftAtAway === 25 * MIN && away0.extraMs === 0, "startAway captures remaining focus time");
  ok(startAway(pausePomo(focusRun, 10_000), 10_000) === null, "no away guard when paused");
  ok(startAway(startPomo(nextPomo(freshPomo()), 10_000), 10_000) === null, "no away guard during a break");
  ok(evalAway(focusRun, away0, 10_000 + AWAY_WARN_MS - 1) === null, "no alarm before 5 min away");
  const warnRes = evalAway(focusRun, away0, 10_000 + AWAY_WARN_MS);
  ok(warnRes?.action === "warn" && warnRes.away.warned, "5 min away triggers warning alarm");
  const awayWarned = warnRes?.action === "warn" ? warnRes.away : away0;
  ok(evalAway(focusRun, awayWarned, 10_000 + AWAY_WARN_MS + 1000) === null, "warning fires only once");
  const urgentRes = evalAway(focusRun, awayWarned, 10_000 + AWAY_URGENT_MS);
  ok(urgentRes?.action === "urgent" && urgentRes.away.urgentFired, "6:50 away triggers big urgent alarm");
  const awayUrgent = urgentRes?.action === "urgent" ? urgentRes.away : awayWarned;
  const pauseRes = evalAway(focusRun, awayUrgent, 10_000 + AWAY_PAUSE_MS);
  ok(
    pauseRes?.action === "auto-pause" &&
      !pauseRes.next.running &&
      pauseRes.next.left === 25 * MIN &&
      pauseRes.next.countedAt === null,
    "7:00 away auto-pauses and rewinds to leftAtAway",
  );
  ok(pausePomoAt(focusRun, 99 * MIN).left === 25 * MIN, "pausePomoAt clamps to phase length");

  // Extending grants at most +5 min total and shifts thresholds forward
  const ext = extendAway(awayUrgent, 10 * MIN)!;
  ok(
    ext.extraMs === AWAY_EXTEND_MAX_MS && !ext.warned && !ext.urgentFired,
    "extendAway caps at +5 min and resets flags",
  );
  ok(extendAway(ext) === null, "cannot extend past the 5 min max");
  ok(evalAway(focusRun, ext, 10_000 + AWAY_PAUSE_MS) === null, "original 7:00 mark no longer pauses after +5 min");
  ok(evalAway(focusRun, ext, 10_000 + AWAY_WARN_MS + AWAY_EXTEND_MAX_MS)?.action === "warn", "extended warn at 10:00");
  ok(
    evalAway(focusRun, ext, 10_000 + AWAY_PAUSE_MS + AWAY_EXTEND_MAX_MS)?.action === "auto-pause",
    "extended auto-pause at 12:00",
  );

  // Edge case: break timer is <= 5 min away → no alarm
  const nearEnd = startPomo({ ...freshPomo(), left: 5 * MIN }, 10_000);
  const nearAway = startAway(nearEnd, 10_000)!;
  ok(evalAway(nearEnd, nearAway, 10_000 + AWAY_WARN_MS) === null, "no warning when break is 5 min away");
  ok(evalAway(nearEnd, nearAway, 10_000 + AWAY_PAUSE_MS) === null, "no auto-pause when break is <= 5 min away");

  // Off-screen ("away") mode skips the away guard completely and persists through parsePomo / nextPomo
  const awayFocus = startPomo(freshPomo(undefined, "away"), 10_000);
  ok(isAwayMode(awayFocus) && startAway(awayFocus, 10_000) === null, "off-screen mode never starts away tracking");
  ok(evalAway(awayFocus, away0, 10_000 + AWAY_PAUSE_MS) === null, "off-screen mode never warns or auto-pauses");
  ok(parsePomo(JSON.stringify(awayFocus)).mode === "away", "parsePomo preserves off-screen mode");
  ok(!isAwayMode(parsePomo(JSON.stringify(freshPomo()))), "default mode is In Orbit");
  ok(
    nextPomo({ ...freshPomo(undefined, "away"), round: 0, phase: "done" }).mode === "away",
    "restarting after all rounds preserves off-screen mode",
  );
}
