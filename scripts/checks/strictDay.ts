// check.ts section: strict mode of a day's practice (docs/PLANS.md §2d). Run: bun run check
import { ALLOWED_WARNINGS } from "@/lib/exam";
import { addDays, todayIST, type IsoDate } from "@/lib/dates";
import { QUERIES } from "@/lib/db/queries";
import { checkSetting } from "@/lib/settings";
import {
  NOT_SUBMITTED,
  STRICT_DAYS_MAX,
  allSeen,
  leftFullScreen,
  lockedSkippedIds,
  standingOf,
  opensStrict,
  readStrictDays,
  submitCounts,
  summarizeSessionResults,
  writeStrictDays,
} from "@/lib/strictDay";
import { bunSql, freshDb, ok, run, seed } from "@/scripts/checks/helpers";

console.log("strict practice: the rules (lib/strictDay.ts)");
{
  const q = (latest: string | null, suspended_at: number | null = null, lastOutcome: string | null = null) => ({
    latest,
    lastOutcome,
    question: { id: `${latest}-${suspended_at}-${lastOutcome}`, suspended_at },
  });
  ok(opensStrict(NOT_SUBMITTED, [q("correct"), q(null)]), "a day with an unseen question opens strict");
  ok(!opensStrict(NOT_SUBMITTED, [q("correct"), q("incorrect")]), "one all answered opens review");
  ok(!opensStrict(NOT_SUBMITTED, [q("correct"), q(null, null, "skipped")]), "one all seen (with skip) opens review");
  ok(!opensStrict(NOT_SUBMITTED, [q("correct"), q(null, 5)]), "a suspended question doesn't count");
  ok(!opensStrict({ warnings: 0, submitted: 9 }, [q(null)]), "a willingly submitted day opens review");
  ok(
    !opensStrict({ warnings: ALLOWED_WARNINGS + 1, submitted: 9 }, [q("correct"), q(null)]),
    "submitted by leaving full screen opens review too, with unseen questions left",
  );
  ok(
    !opensStrict({ warnings: ALLOWED_WARNINGS + 1, submitted: 9 }, [q("correct"), q(null, null, "skipped")]),
    "kicked out of full screen after seeing every question opens review",
  );
  ok(
    allSeen(
      [
        { latest: "correct", question: { id: "a", suspended_at: null } },
        { latest: null, question: { id: "b", suspended_at: null } },
      ],
      {},
      ["b"],
    ),
    "allSeen counts visited questions in this sitting",
  );
  ok(
    !allSeen([
      { latest: "correct", question: { id: "a", suspended_at: null } },
      { latest: null, question: { id: "b", suspended_at: null } },
    ]),
    "allSeen is false while any live question is unseen",
  );

  const wrong = { question: { id: "q1" }, latest: "incorrect", lastOutcome: "incorrect" } as const;
  ok(standingOf({}, wrong, false) === "incorrect", "a question answered before stands as it was");
  ok(standingOf({}, wrong, true) === null, "…practised again it starts open");
  ok(
    standingOf({ q1: "correct" }, wrong, true) === "correct" &&
      standingOf({ q1: "correct" }, wrong, false) === "correct",
    "…and then shows the new answer",
  );
  ok(
    standingOf({}, { ...wrong, lastOutcome: null }, false) === "incorrect",
    "without a last outcome the latest counts",
  );
  const locked = lockedSkippedIds([
    { question: { id: "a", suspended_at: null }, latest: null, lastOutcome: "skipped" },
    { question: { id: "b", suspended_at: null }, latest: "correct", lastOutcome: "skipped" },
    { question: { id: "c", suspended_at: null }, latest: null, lastOutcome: null },
    { question: { id: "d", suspended_at: 5 }, latest: null, lastOutcome: "skipped" },
  ]);
  ok(
    locked.size === 1 && locked.has("a"),
    "only live questions with no counted answer and lastOutcome skipped are locked",
  );

  let d = NOT_SUBMITTED;
  for (let i = 0; i < ALLOWED_WARNINGS; i++) d = leftFullScreen(d, 7);
  ok(d.warnings === ALLOWED_WARNINGS && d.submitted === null, "leaving full screen warns, as in a mock test");
  d = leftFullScreen(d, 7);
  ok(d.submitted === 7 && leftFullScreen(d, 8) === d, "…and once more submits the day, only once");

  const items = ["a", "b", "c", "d", "e"].map((id) => ({ id, suspended: id === "e" }));
  const n = submitCounts(items, { a: "correct", b: "incorrect" }, ["a", "b", "c"]);
  ok(
    n.right === 1 && n.wrong === 1 && n.skipped === 1 && n.unopened.join() === "3",
    "the Submit dialog: opened without an answer = skipped; the rest is still to open; suspended ones don't count",
  );

  const text = writeStrictDays(new Map([["p@1", { warnings: 1, submitted: null }]]), "p@2", d);
  ok(readStrictDays(text)?.get("p@2")?.submitted === 7 && readStrictDays(text)!.size === 2, "saved and read back");
  ok(
    writeStrictDays(new Map([["p@1", d]]), "p@1", NOT_SUBMITTED) === "" && readStrictDays("")!.size === 0,
    "a day back at the start leaves nothing saved",
  );
  const many = new Map(Array.from({ length: STRICT_DAYS_MAX }, (_, i) => [`p@${i}`, d]));
  const kept = readStrictDays(writeStrictDays(many, "new", d))!;
  ok(kept.size === STRICT_DAYS_MAX && kept.has("new") && !kept.has("p@0"), "past the limit the oldest is dropped");
  ok(
    ["{}", "x", '[["a",1]]', '[["a",-1,null]]', '[["",0,1]]'].every((t) => checkSetting("strict_days", t).error),
    "anything else is refused as the setting",
  );
}

console.log("strict practice: warn, submit, reopen (question.dayLeft / daySubmit / dayReopen)");
{
  const db = freshDb();
  const s = bunSql(db);
  seed(db, 3);
  const today = todayIST();
  const next = addDays(today, 1);
  run(
    db,
    `INSERT INTO new_plans(id, name, starts_on, ends_on, is_active, created_at, updated_at)
       VALUES ('pl_1', 'P', '${today}', '${next}', 1, 0, 0);
     INSERT INTO v_days(plan_id, on_date) VALUES ('pl_1', '${today}'), ('pl_1', '${next}');
     INSERT INTO v_day_questions (day_id, question_id, position) VALUES ('pl_1@${today}', 'q_0', 1), ('pl_1@${today}', 'q_1', 2), ('pl_1@${today}', 'q_2', 3), ('pl_1@${next}', 'q_2', 1);`,
  );
  const page = (date: IsoDate) => QUERIES["question.day"].run(s, { date, today });
  const strict = (date: IsoDate) => opensStrict(page(date).strict, page(date).items);
  const answer = (questionId: string, outcome: "correct" | "skipped") =>
    QUERIES["question.record"].run(s, { answers: [{ questionId, outcome, timeMs: 1 }], day: today });

  answer("q_0", "correct");
  answer("q_1", "skipped");
  ok(strict(today) && strict(next), "an answer, a skip, and an unseen question: still strict");
  QUERIES["question.dayLeft"].run(s, { date: today });
  ok(page(today).strict.warnings === 1 && strict(today), "the warning is kept, so a refresh doesn't clear it");
  ok(QUERIES["question.dayLeft"].run(s, { date: today })!.submitted !== null, "leaving again submits it");
  ok(
    !strict(today) && strict(next),
    "submitted by leaving with q_2 unseen: review only; the other day with q_2 is still strict",
  );
  ok(page(today).items[1].latest === null, "the skipped question is still pending");
  QUERIES["question.dayReopen"].run(s, { date: today });
  ok(strict(today) && page(today).strict.warnings === 0, "reopened to answer it: strict again, warnings from 0");
  answer("q_1", "correct");
  answer("q_2", "skipped");
  ok(!strict(today), "once every live question is seen (answered or skipped), Review opens");
  QUERIES["question.daySubmit"].run(s, { date: today });
  ok(page(today).strict.submitted !== null && !strict(today), "submitted after all seen");
  ok(QUERIES["question.daySubmit"].run(s, { date: "2020-01-01" }) === null, "a date outside the plan: nothing");
}

console.log("strict practice: submitted with questions never opened");
{
  const db = freshDb();
  const s = bunSql(db);
  seed(db, 3);
  const today = todayIST();
  const next = addDays(today, 1);
  run(
    db,
    `INSERT INTO new_plans(id, name, starts_on, ends_on, is_active, created_at, updated_at)
       VALUES ('pl_1', 'P', '${today}', '${next}', 1, 0, 0);
     INSERT INTO v_days(plan_id, on_date) VALUES ('pl_1', '${today}'), ('pl_1', '${next}');
     INSERT INTO v_day_questions (day_id, question_id, position) VALUES ('pl_1@${today}', 'q_0', 1), ('pl_1@${today}', 'q_1', 2), ('pl_1@${next}', 'q_2', 1);`,
  );
  const page = (date: IsoDate) => QUERIES["question.day"].run(s, { date, today });
  const mistakes = () =>
    QUERIES["mistakes.log"]
      .run(s, undefined as never)
      .days.flatMap((d) => d.questions.map((q) => `${q.id}:${q.skipped}`))
      .join();
  QUERIES["question.record"].run(s, { answers: [{ questionId: "q_0", outcome: "correct", timeMs: 9 }], day: today });
  QUERIES["question.daySubmit"].run(s, { date: today });
  const never = (questionId: string) => ({ questionId, outcome: "skipped" as const, timeMs: 0 });
  QUERIES["question.record"].run(s, { answers: [never("q_1"), never("q_2")] });
  ok(page(today).items[1].lastOutcome === "skipped", "on the submitted day it stands as skipped");
  ok(mistakes() === "q_1:1", "it is in Mistakes; one planned for a later day isn't yet");
  ok(
    page(next).items[0].lastOutcome === null && opensStrict(page(next).strict, page(next).items),
    "on a day not submitted it is still new, so it can be answered there",
  );
}

console.log("strict practice: session results summary (summarizeSessionResults)");
{
  const items = [
    { id: "a", number: 1, stem: "Q1", marks: 2, negativeMarks: 0.67, suspended: false },
    { id: "b", number: 2, stem: "Q2", marks: 1, negativeMarks: 0.33, suspended: false },
    { id: "c", number: 3, stem: "Q3", marks: 1, negativeMarks: 0, suspended: false },
    { id: "d", number: 4, stem: "Q4", marks: 2, negativeMarks: 0, suspended: false },
    { id: "e", number: 5, stem: "Q5", marks: 1, negativeMarks: 0, suspended: true },
  ];
  const times: Record<string, number> = { a: 45_000, b: 30_000, c: 20_000, d: 10_000 };
  const summary = summarizeSessionResults(
    items,
    { a: "correct", b: "incorrect", d: "correct" },
    (id) => times[id] ?? 0,
    new Set(["d"]),
  );
  ok(
    summary.right === 1 &&
      summary.wrong === 1 &&
      summary.skipped === 1 &&
      summary.earlier === 1 &&
      summary.total === 4 &&
      summary.answered === 2 &&
      summary.scorePct === 33 &&
      summary.accuracy === 50 &&
      summary.attemptedPct === 67 &&
      summary.timeMs === 75_000 &&
      summary.marks === 1.67 &&
      summary.wrongItems.length === 1 &&
      summary.wrongItems[0].id === "b",
    "results summary counts right, wrong, skipped, earlier, time, net marks and wrong list",
  );
}
