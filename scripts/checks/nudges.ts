// check.ts section: smart nudges (lib/nudges.ts, docs/PLANS.md §5g). Run: bun run check
import { QUERIES } from "@/lib/db/queries";
import { addDays } from "@/lib/dates";
import { DAY_MAX, GAP_MS, noted, nudgeAt, readLog, type NudgeInput, type NudgeState } from "@/lib/nudges";
import { parseRoutineFile } from "@/lib/routineFile";
import { at, bunSql, freshDb, ok, run, seed } from "@/scripts/checks/helpers";

const D = "2026-12-15";
const MIN = 60_000;
const HOUR = 60 * MIN;
const busy: NudgeState = {
  exam: false,
  tasksLeft: 2,
  questionsLeft: 5,
  done: 3,
  total: 10,
  streak: 0,
  overdue: 0,
  mistakes: 0,
  lastAt: at(D, 9),
  milestone: null,
};
const clear: NudgeState = { ...busy, tasksLeft: 0, questionsLeft: 0, done: 10 };
/** What is said at `hour`, touched `away` ms ago. */
const say = (hour: number, away = 0, over: Partial<NudgeInput> = {}) =>
  nudgeAt({
    now: at(D, hour),
    state: busy,
    routine: null,
    log: null,
    activeAt: at(D, hour) - away,
    focusFrom: at(D, hour) - away,
    pausedAt: null,
    pomodoro: false,
    ends: 3,
    ...over,
  });
const kind = (n: ReturnType<typeof say>) => n?.key.split(" ")[0] ?? "-";

console.log("smart nudges: what is said when");
{
  ok(say(11) === null && say(11, 44 * MIN) === null, "here, or away for less than 45 minutes: nothing");
  const away = say(11, 50 * MIN)!;
  ok(away.text.includes("**50m**") || away.text.includes("**50 min**"), `away with work left: how long (${away.text})`);
  ok(away.text.includes("2 tasks and 5 questions are left"), "…and what is left");
  ok(
    say(11, 50 * MIN, { state: { ...busy, tasksLeft: 0, questionsLeft: 1 } })!.href === `/practice/day?date=${D}`,
    "only questions left: opens the day's practice",
  );
  ok(say(11, 50 * MIN, { state: clear }) === null, "nothing left today: nothing to say");
  ok(say(11, 50 * MIN, { state: null }) === null, "no plan: nothing");
  ok(say(11, 50 * MIN, { state: { ...busy, exam: true } }) === null, "an exam day is left in peace");
  ok(say(11, 50 * MIN, { pomodoro: true }) === null, "the Pomodoro runs: quiet");
  ok(say(7, 50 * MIN) === null && say(23.5, 50 * MIN) === null && say(25, 50 * MIN) === null, "quiet at night");
  ok(kind(say(11, 26 * HOUR)) !== "away", "last here yesterday isn't being away today");

  // the log
  const log = noted(null, away.key, at(D, 11), 3);
  ok(say(11.2, 62 * MIN, { log, activeAt: at(D, 11) - 50 * MIN }) === null, "never two close together");
  ok(say(12, 0, { log, activeAt: at(D, 11) - 50 * MIN }) === null, "the same absence is mentioned once per step");
  ok(kind(say(12.5, 0, { log, activeAt: at(D, 11) - 50 * MIN })) === "away", "…and again after two hours");
  let full = log;
  for (let i = 1; i < DAY_MAX; i++) full = noted(full, `k${i}`, at(D, 11) + i, 3);
  ok(full.count === DAY_MAX && say(20, 50 * MIN, { log: full }) === null, `at most ${DAY_MAX} a day`);
  ok(noted(full, "x", at(addDays(D, 1), 11), 3).count === 1 && GAP_MS > 0, "a new day counts from one again");
  ok(readLog("nonsense") === null && readLog('{"date":1}') === null, "a broken log reads as none");
  ok(JSON.stringify(readLog(JSON.stringify(full))) === JSON.stringify(full), "a saved log reads back");

  // times of day
  const none = { ...busy, done: 0, lastAt: at(D, -10) };
  ok(kind(say(11, 0, { state: none })) === "-" && kind(say(12, 0, { state: none })) === "start", "noon, none done");
  ok(kind(say(12, 0, { state: { ...none, lastAt: at(D, 10) } })) === "-", "…unless something else was practised");
  ok(kind(say(17)) === "-" && kind(say(18)) === "half", "evening, less than half done");
  const six = say(20, 0, { state: { ...busy, streak: 6 } })!;
  ok(six.text === "**4 more** today keeps your **6-day streak** alive.", "a streak at risk: how many save it");
  ok(kind(say(20, 0, { state: { ...busy, streak: 6, done: 7 } })) === "-", "…not once the day counts");
  ok(kind(say(11, 0, { state: { ...none, lastAt: at(addDays(D, -3)) } })) === "gone", "back after three days");
  ok(kind(say(11, 0, { state: { ...none, lastAt: null } })) === "-", "…but not on a brand new plan");

  // things that can wait
  ok(kind(say(11, 0, { state: { ...clear, mistakes: 3 } })) === "mistakes", "mistakes due");
  ok(kind(say(11, 6 * MIN, { state: { ...clear, mistakes: 3 } })) === "-", "…only while you are here");
  ok(kind(say(11, 0, { state: { ...clear, overdue: 5 } })) === "overdue", "work left on earlier days");
  const ms = (n: number) => say(11, 0, { state: { ...clear, milestone: { name: "Finals", on_date: addDays(D, n) } } });
  ok(
    ms(1)!.text.includes("tomorrow") && ms(3)!.text.includes("in 3 days") && ms(4) === null,
    "milestones: 7, 3, 1 day",
  );

  // rest and pause
  ok(
    kind(say(11, 0, { focusFrom: at(D, 9) })) === "rest" && kind(say(24, 0, { focusFrom: at(D, 22) })) === "rest",
    "two hours without a break, late too",
  );
  ok(kind(say(11, 0, { focusFrom: at(D, 9), pomodoro: true })) === "-", "…the Pomodoro has its own breaks");
  ok(kind(say(11, 0, { pausedAt: at(D, 11) - 14 * MIN })) === "-", "a short pause is fine");
  ok(
    kind(say(11, 50 * MIN, { pausedAt: at(D, 11) - 20 * MIN })) === "paused" &&
      say(11, 0, { pausedAt: at(D, 11) - 20 * MIN })!.href === null,
    "practice paused for long: only that",
  );
}

console.log("smart nudges: with a routine");
{
  const step = (title: string) => ({ title, minutes: 30, how: "Do it." });
  const parsed = parseRoutineFile({
    format: "orbit-routine",
    version: 1,
    date: D,
    title: "Day",
    quests: [{ id: "a", title: "Quest A", steps: [step("One"), step("Two"), step("Three")] }],
    schedule: [
      { start: "09:00", end: "10:00", quest: "a", step: 1 },
      { start: "10:00", end: "11:00", quest: "a", step: 2 },
      { start: "11:00", end: "13:00", kind: "meal", title: "Lunch" },
      { start: "13:00", end: "15:00", quest: "a", step: 3 },
    ],
  });
  ok(parsed.routine, `setup: a routine ${parsed.errors.join()}`);
  const routine = { routine: parsed.routine!, done: [] as string[] };
  const all = { routine: parsed.routine!, done: ["a:0", "a:1"] };
  ok(say(12, 50 * MIN, { routine }) === null, "a meal is left in peace");
  ok(kind(say(14, 50 * MIN, { routine: all })) === "-", "away since a step began: you may be doing it");
  ok(kind(say(14, 100 * MIN, { routine: all })) === "away", "away since before it: you never came back");
  ok(kind(say(13.02, 100 * MIN, { routine })) === "-", "a slot's first minutes belong to its reminder");
  const late = say(14, 0, { routine })!;
  ok(
    kind(late) === "behind" && late.text.includes("**2 steps**") && late.text.includes("**One**"),
    "two steps past their time: behind",
  );
  ok(late.href === `/routine?routine=${D}&at=540&step=a%3A0`, "…and it opens the first of them");
  ok(kind(say(14, 0, { routine: { ...routine, done: ["a:0"] } })) === "-", "one late step is fine");
}

console.log("smart nudges: nudge.state");
{
  const d = freshDb();
  const s = bunSql(d);
  const state = () => QUERIES["nudge.state"].run(s, { today: D });
  ok(state() === null, "no plan: null");
  seed(d, 4);
  const [y, n] = [addDays(D, -1), addDays(D, 1)];
  run(
    d,
    `INSERT INTO new_plans(id, name, starts_on, ends_on, is_active, created_at, updated_at)
       VALUES ('pl_1', 'P', '${y}', '${n}', 1, 0, 0);
     INSERT INTO v_days(plan_id, on_date) VALUES ('pl_1', '${y}'), ('pl_1', '${D}'), ('pl_1', '${n}');
     INSERT INTO v_day_questions (day_id, question_id, position) VALUES ('pl_1@${y}', 'q_0', 1), ('pl_1@${y}', 'q_1', 2),
       ('pl_1@${D}', 'q_2', 1), ('pl_1@${D}', 'q_3', 2), ('pl_1@${n}', 'q_0', 1);`,
  );
  const fresh = state()!;
  ok(
    fresh.questionsLeft === 2 && fresh.total === 2 && fresh.done === 0 && fresh.overdue === 2 && fresh.lastAt === null,
    "what is left today and on earlier days, not on later ones",
  );
  QUERIES["question.record"].run(s, { answers: [{ questionId: "q_2", outcome: "correct", timeMs: 1 }], day: D });
  QUERIES["question.record"].run(s, { answers: [{ questionId: "q_1", outcome: "correct", timeMs: 1 }], day: y });
  const after = state()!;
  ok(
    after.questionsLeft === 1 && after.done === 1 && after.overdue === 1 && after.lastAt !== null,
    "answers count at once",
  );
  ok(
    after.mistakes === QUERIES["mistakes.due"].run(s, { today: D }) && after.milestone === null && !after.exam,
    "mistakes due are the Mistake log's own count",
  );
}
