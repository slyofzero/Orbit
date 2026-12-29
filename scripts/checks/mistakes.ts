// check.ts section: a plan day's Mistake log (docs/PLANS.md §2b). Run: bun run check
import { Database } from "bun:sqlite";
import { addDays, isIsoDate, planToday, todayIST, type IsoDate } from "@/lib/dates";
import { migrate } from "@/lib/db/migrate";
import { mistakeFile } from "@/lib/db/queries/mistakes";
import { QUERIES } from "@/lib/db/queries";
import {
  REVISIT_DAYS,
  mistakeDays,
  mistakeCounts,
  mistakeSections,
  revisitOptions,
  revisitSplit,
  revisitState,
} from "@/lib/mistakes";
import type { AnswerOutcome } from "@/types/tables";
import { MIGRATIONS, at, bunSql, count, freshDb, ok, run, schema, seed, throwsMsg } from "@/scripts/checks/helpers";

console.log("mistake log of a plan day");
{
  const d = freshDb();
  const s = bunSql(d);
  seed(d, 5);
  const day = addDays(todayIST(), -2);
  const other = addDays(day, 1);
  const rest = addDays(day, 5); // no plan_days row
  run(
    d,
    `INSERT INTO new_plans(id, name, starts_on, ends_on, is_active, created_at, updated_at)
       VALUES ('pl_1', 'P', '${day}', '${addDays(day, 30)}', 1, 0, 0);
     INSERT INTO v_days(plan_id, on_date) VALUES ('pl_1', '${day}'), ('pl_1', '${other}');
     INSERT INTO v_day_questions (day_id, question_id, position) VALUES ('pl_1@${day}', 'q_2', 1), ('pl_1@${day}', 'q_1', 2), ('pl_1@${day}', 'q_0', 3), ('pl_1@${day}', 'q_4', 4), ('pl_1@${other}', 'q_3', 1), ('pl_1@${other}', 'q_4', 2);`,
  );
  const record = (questionId: string, outcome: AnswerOutcome, on?: IsoDate) =>
    QUERIES["question.record"].run(s, { answers: [{ questionId, outcome, timeMs: 1 }], day: on });
  const log = (date: IsoDate) =>
    QUERIES["mistakes.day"]
      .run(s, { date })
      .map((g) => `${g.day_id === `pl_1@${day}` ? 1 : 2}:${g.wrong}`)
      .join();
  const sitting = (date: IsoDate, since = Date.now()) => QUERIES["mistakes.sitting"].run(s, { date, since });
  const ids = (date: IsoDate, since?: number) =>
    sitting(date, since)
      .items.map((x) => x.question.id)
      .join();
  const dueIds = (date: IsoDate) =>
    QUERIES["mistakes.sitting"]
      .run(s, { date, since: Date.now(), due: true })
      .items.map((x) => x.question.id)
      .join();
  const revisit = (n: 1 | 2, on: IsoDate | null) =>
    QUERIES["mistakes.revisit"].run(s, { dayId: `pl_1@${n === 1 ? day : other}`, on });

  record("q_2", "incorrect", day);
  record("q_1", "incorrect", day);
  record("q_0", "correct", day);
  record("q_4", "incorrect"); // Practice tab
  record("q_3", "incorrect", other);
  run(d, `UPDATE question_answers SET recorded_at = ${at(day)}`);
  ok(log(day) === "1:2" && log(other) === "2:1", "a day's log: wrong on its own page, not right ones or other pages'");
  record("q_2", "skipped");
  ok(log(day) === "1:2", "a later skip changes nothing");
  ok(ids(day) === "q_2,q_1", "the sitting holds them in the day's order");
  ok(
    sitting(day).items.every((x) => !x.latest && !x.lastOutcome && !x.lastAt),
    "…unanswered again",
  );

  run(d, `UPDATE v_day_question_ticks SET done_at = ${at(day)}`); // day 1 on its date, day 2 a day early
  ok(
    log(addDays(day, 3)) === "1:2" && log(addDays(other, 3)) === "2:1" && log(rest) === "",
    "without a choice, mistakes come back 3 days after their day",
  );
  run(d, `UPDATE v_day_question_ticks SET done_at = ${at(addDays(day, 2), 0.5)} WHERE day_id = 'pl_1@${day}'`);
  ok(log(addDays(day, 3)) === "" && log(rest) === "1:2", "…or 3 days after a late answer (IST date)");
  revisit(1, rest);
  revisit(2, rest);
  ok(
    log(rest) === "1:2,2:1" && dueIds(rest) === "q_2,q_1,q_3",
    "both days' mistakes come back on the date, a rest day too, in one sitting",
  );
  ok(log(day) === "1:2", "…and stay in their own day's log");
  revisit(1, addDays(rest, 1));
  ok(log(rest) === "2:1" && log(addDays(rest, 1)) === "1:2", "choosing another date moves them");
  revisit(2, null);
  ok(log(rest) === "" && log(addDays(other, 3)) === "", "Off takes them away, the default date too");
  const tab = QUERIES["mistakes.log"].run(s, undefined as never);
  ok(
    tab.days.map((x) => `${x.on_date === day ? 1 : 2}:${x.revisits[0].on}`).join() === `1:${addDays(rest, 1)},2:null` &&
      tab.total === 3,
    "the tab lists every day with mistakes, Off last",
  );
  ok(tab.days[0].questions.map((q) => q.id).join() === "q_2,q_1", "…with its questions in the day's order");
  ok(
    throwsMsg(() => revisit(1, day), "after their day") && throwsMsg(() => revisit(1, "soon"), "after their day"),
    "a date that isn't after the day is refused",
  );

  const since = at(day, 13);
  const ticks = () => count(d, "SELECT count(*) AS n FROM v_day_question_ticks");
  const before = ticks();
  record("q_2", "correct");
  ok(log(day) === "1:1" && log(addDays(rest, 1)) === "1:1", "a question answered right leaves every log");
  ok(ids(day, since) === "q_2,q_1", "…but stays in the sitting that was already open");
  ok(ids(day) === "q_1" && ticks() === before, "…and is gone from the next one; no tick changes");

  const b = freshDb();
  const text = QUERIES["backup.export"].run(s, undefined as never).text;
  ok(
    QUERIES["backup.import"].run(bunSql(b), { text }).ok &&
      count(b, "SELECT count(*) AS n FROM plan_day_revisits") === 2,
    "the Revisit choice is in the backup",
  );
  run(d, "UPDATE questions SET retired_at = 1 WHERE id = 'q_1'");
  ok(log(day) === "" && ids(day) === "", "a deleted question leaves the log");
  run(d, `DELETE FROM plan_days WHERE id = 'pl_1@${day}'`);
  ok(
    count(d, `SELECT count(*) AS n FROM plan_day_revisits WHERE day_id = 'pl_1@${day}'`) === 0,
    "deleting the day deletes its choice",
  );
}
{
  // the plan repeats questions: q_0 and q_1 are on both days, q_2 only on the first
  const d = freshDb();
  const s = bunSql(d);
  seed(d, 3);
  const [first, second] = ["2026-11-24", "2026-12-07"];
  run(
    d,
    `INSERT INTO new_plans(id, name, starts_on, ends_on, is_active, created_at, updated_at)
       VALUES ('pl_1', 'P', '${first}', '2026-12-31', 1, 0, 0);
     INSERT INTO v_days(plan_id, on_date) VALUES ('pl_1', '${first}'), ('pl_1', '${second}');
     INSERT INTO v_day_questions (day_id, question_id, position) VALUES ('pl_1@${first}', 'q_0', 1), ('pl_1@${first}', 'q_1', 2), ('pl_1@${first}', 'q_2', 3), ('pl_1@${second}', 'q_0', 1), ('pl_1@${second}', 'q_1', 2);`,
  );
  for (const [day, ids] of [
    [first, ["q_0", "q_1", "q_2"]],
    [second, ["q_0", "q_1"]],
  ] as const)
    for (const questionId of ids)
      QUERIES["question.record"].run(s, { answers: [{ questionId, outcome: "incorrect", timeMs: 1 }], day });
  run(d, `UPDATE v_day_question_ticks SET done_at = ${at(second, 0)}`);
  const log = (date: IsoDate) =>
    QUERIES["mistakes.day"]
      .run(s, { date })
      .map((g) => `${g.day_id === `pl_1@${first}` ? 1 : 2}:${g.wrong}`)
      .join();
  const revisit = (n: 1 | 2, on: IsoDate | null) =>
    QUERIES["mistakes.revisit"].run(s, { dayId: `pl_1@${n === 1 ? first : second}`, on });
  const dates = (date: IsoDate) =>
    QUERIES["mistakes.log"]
      .run(s, undefined as never)
      .days.find((g) => g.on_date === date)!
      .revisits.map((r) => `${r.on ?? "off"}:${r.wrong}`)
      .join();
  ok(log("2026-12-10") === "1:1,2:2", "a question on two days comes back once, from the later");
  ok(log(first) === "1:3" && log(second) === "2:2", "…and stays in both days' own logs");
  ok(dates(first) === "2026-12-10:3" && dates(second) === "2026-12-10:2", "…which show the same date");
  ok(QUERIES["mistakes.log"].run(s, undefined as never).total === 3, "…and the tab's total counts it once");
  revisit(2, "2026-12-14");
  ok(log("2026-12-10") === "1:1" && log("2026-12-14") === "2:2", "moving the later day's date moves it");
  ok(dates(first) === "2026-12-10:1,2026-12-14:2", "…and the earlier day's log says so");
  revisit(2, null);
  ok(log("2026-12-10") === "1:1" && dates(first) === "2026-12-10:1,off:2", "Off on the later day stops it");
  revisit(1, "2026-12-12");
  ok(
    log("2026-12-12") === "1:3" && dates(first) === "2026-12-12:3" && dates(second) === "2026-12-12:2",
    "a date chosen on the earlier day moves them all, and the later day shows it",
  );
  revisit(2, "2026-12-15");
  ok(log("2026-12-12") === "1:1" && log("2026-12-15") === "2:2", "the newest choice decides");
  revisit(1, second);
  ok(log(second) === "1:1,2:2", "coming back on a day it is on, it counts as that day's own");
  ok(
    QUERIES["mistakes.sitting"]
      .run(s, { date: second, since: Date.now() })
      .items.map((x) => x.question.id)
      .join() === "q_0,q_1",
    "…and the day's sitting holds only its own mistakes",
  );
  run(d, "DELETE FROM plan_day_revisits");
  run(d, `UPDATE v_day_question_ticks SET done_at = ${at("2026-12-20")} WHERE day_id = 'pl_1@${first}'`);
  ok(log("2026-12-23") === "1:3" && log("2026-12-10") === "", "the earlier day done last: it comes back from that one");
  run(
    d,
    `INSERT INTO plan_day_revisits (plan_id, on_date, revisit_on, chosen_at) VALUES ('pl_1', '${second}', '2026-12-14', ${at("2026-12-19")})`,
  );
  ok(log("2026-12-23") === "1:3" && log("2026-12-14") === "", "a tick newer than the choice decides");

  ok(
    QUERIES["mistakes.sitting"]
      .run(s, { date: first, since: Date.now() })
      .items.map((x) => x.question.id)
      .join() === "q_0,q_1,q_2",
    "a day's sitting holds all its mistakes, those another day decides too",
  );

  // mistakes due: the tab's count and its one sitting
  run(d, "DELETE FROM plan_day_revisits");
  run(d, `UPDATE v_day_question_ticks SET done_at = ${at(second, 0)}`); // all three come back on 10 Dec
  const due = (today: IsoDate, since = Date.now()) => {
    const ids = QUERIES["mistakes.sitting"].run(s, { date: today, since, due: true }).items.map((x) => x.question.id);
    return `${QUERIES["mistakes.due"].run(s, { today })}:${ids.join()}`;
  };
  ok(due("2026-12-09") === "0:", "mistakes due: none before the revisit date");
  ok(
    due("2026-12-10") === "3:q_2,q_0,q_1" && due("2026-12-11") === "3:q_2,q_0,q_1",
    "…on the date and after it, all still wrong, each once",
  );
  ok(mistakeFile(bunSql(freshDb()), second) === null, "export: no Mistake log without a plan");
  revisit(2, "2026-12-20");
  const out = mistakeFile(s, "2026-12-11")!;
  ok(
    out.questions.map((q) => `${q.id}:${q.revisit_on}:${q.status}:${q.days.join("+")}`).join() ===
      `q_2:2026-12-10:overdue:${first},q_0:2026-12-20:upcoming:${first}+${second},q_1:2026-12-20:upcoming:${first}+${second}`,
    "export: each mistake once, with its days, its revisit date and where that stands",
  );
  ok(
    out.still_wrong === 3 &&
      out.due === 1 &&
      out.days.map((x) => `${x.date}:${x.still_wrong}`).join() === `${first}:3,${second}:2`,
    "…the totals, and a count per day",
  );
  ok(
    out.questions.map((q) => `${q.times_wrong}/${q.times_right}`).join() === "1/0,2/0,2/0" &&
      out.questions.every((q) => q.topic && q.subject && q.text && isIsoDate(q.last_answered)),
    "…and how often it went wrong, its topic, subject and text",
  );
  ok(
    JSON.stringify(JSON.parse(QUERIES["backup.export"].run(s, undefined as never).text).mistake_log) ===
      JSON.stringify(mistakeFile(s, planToday())),
    "…and progress.json holds it",
  );
  {
    const text = QUERIES["backup.export"].run(s, undefined as never).text;
    const back = bunSql(freshDb());
    const same = (name: "mistakes.log" | "plan.export") =>
      JSON.stringify(QUERIES[name].run(back, undefined as never)) ===
      JSON.stringify(QUERIES[name].run(s, undefined as never));
    const tables = (t: string) => JSON.stringify(JSON.parse(t).tables);
    ok(
      QUERIES["backup.import"].run(back, { text }).ok && same("mistakes.log"),
      "…which restores to the same Mistake log",
    );
    ok(
      same("plan.export") && tables(QUERIES["backup.export"].run(back, undefined as never).text) === tables(text),
      "…and the same plan and rows in every table",
    );
    const edited = JSON.stringify({ ...JSON.parse(text), mistake_log: "changed by hand" });
    ok(
      QUERIES["backup.import"].run(back, { text: edited }).ok && same("mistakes.log"),
      "…whatever its mistake_log says: importing ignores it",
    );
  }
  ok(due("2026-12-11") === "1:q_2", "…a new date takes them off");
  revisit(2, null);
  ok(due("2026-12-31") === "1:q_2", "…and so does Off");
  run(d, `UPDATE question_answers SET recorded_at = ${at(second, 0)}`);
  QUERIES["question.record"].run(s, { answers: [{ questionId: "q_2", outcome: "correct", timeMs: 1 }] });
  ok(
    due("2026-12-31") === "0:" && due("2026-12-31", at(second, 0)) === "0:q_2",
    "…and a right answer, though it stays in the sitting already open",
  );
  run(d, "DELETE FROM plan_day_revisits");
  run(
    d,
    `INSERT INTO plan_day_revisits (plan_id, on_date, revisit_on, chosen_at) VALUES ('pl_1', '${second}', '2026-12-14', 1)`,
  );

  // a version-4 backup has no chosen_at
  const file = JSON.parse(QUERIES["backup.export"].run(s, undefined as never).text);
  file.schema_version = 4;
  for (const r of file.tables.plan_day_revisits) delete r.chosen_at;
  const b = freshDb();
  ok(
    QUERIES["backup.import"].run(bunSql(b), { text: JSON.stringify(file) }).ok &&
      count(b, "SELECT count(*) AS n FROM plan_day_revisits WHERE revisit_on = '2026-12-14' AND chosen_at = 0") === 1,
    "a version-4 backup restores with its Revisit choices",
  );
  ok(
    revisitSplit([
      { on: "2026-12-10", wrong: 8 },
      { on: "2026-12-14", wrong: 2 },
      { on: null, wrong: 1 },
    ]) === "**8** come back on 10 Dec, **2** on 14 Dec, **1** off",
    "different dates are spelled out",
  );
}
{
  const g = (on_date: IsoDate, wrong: number) => ({ day_id: `pl_1@${on_date}`, on_date, wrong });
  const n = (...groups: ReturnType<typeof g>[]) => {
    const c = mistakeCounts(groups, "2026-12-10");
    return `${c.own}/${c.back}`;
  };
  ok(
    n() === "0/0" &&
      n(g("2026-12-10", 1)) === "1/0" &&
      n(g("2026-12-01", 2), g("2026-12-07", 3)) === "0/5" &&
      n(g("2026-12-01", 2), g("2026-12-10", 4)) === "4/2",
    "a day's mistakes tile counts its own still wrong and those that come back on it",
  );
  ok(
    [null, "2026-12-09", "2026-12-10", "2026-12-11"].map((on) => revisitState(on, "2026-12-10")).join() ===
      "off,overdue,today,upcoming",
    "a revisit date is off, overdue, today or upcoming",
  );
}
{
  // the tab's parts on 10 Dec
  const row = (day_id: string, on_date: IsoDate, id: string, revisit_on: IsoDate | null) => ({
    ...{ day_id, on_date, id, revisit_on, title: null, kind: "study" as const, stem: "", topic: null },
  });
  const parts = mistakeSections(
    mistakeDays([
      row("1", "2026-12-01", "a", "2026-12-10"),
      row("1", "2026-12-01", "b", "2026-12-20"), // one due is enough
      row("2", "2026-12-02", "c", "2026-12-05"),
      row("3", "2026-12-03", "d", "2026-12-11"),
      row("4", "2026-12-04", "e", null),
      row("5", "2026-12-10", "a", "2026-12-10"), // also on day 1
      row("5", "2026-12-10", "f", "2026-12-13"),
    ]),
    "2026-12-10",
  );
  const ids = (days: { day_id: string }[]) => days.map((x) => x.day_id).join();
  ok(ids(parts.due) === "2,1", "the tab: days with mistakes due today or overdue come first");
  ok(ids(parts.own) === "5" && ids(parts.rest) === "3,4", "…then today's own, then the other days, Off last");
  ok(
    Object.values(mistakeSections([], "2026-12-10")).every((x) => !x.length),
    "…and no days give no parts",
  );
}
{
  const labels = (day: IsoDate, today: IsoDate, saved: IsoDate | null = null) =>
    revisitOptions(day, today, saved).map((o) => o.label);
  const l = labels("2026-12-07", "2026-12-07");
  ok(l[0] === "Off" && l[1] === "After 1 day (8 Dec)" && l[3] === "After 3 days (10 Dec)", "Revisit: Off, then dates");
  ok(labels("2026-12-01", "2026-12-07")[1].includes("8 Dec"), "a past day counts from today");
  ok(labels("2026-12-20", "2026-12-07")[1].includes("21 Dec"), "a future day counts from itself");
  ok(labels("2026-12-01", "2026-12-07", "2026-12-05")[1] === "On 5 Dec", "a saved date not in the list is added");
  ok(labels("2026-12-07", "2026-12-07", "2026-12-10").length === REVISIT_DAYS.length + 1, "…and one in it isn't");
}
{
  // upgrading a version-3 database keeps the dates already chosen
  const d = new Database(":memory:");
  const s = bunSql(d);
  d.exec("PRAGMA foreign_keys = ON;");
  migrate(
    s,
    schema,
    MIGRATIONS.filter((m) => m.version <= 3),
  );
  run(
    d,
    `INSERT INTO plans(id, name, starts_on, ends_on, is_active, created_at, updated_at) VALUES ('pl_1', 'P', '2026-12-01', '2026-12-31', 1, 0, 0);
     INSERT INTO plan_days(id, plan_id, on_date) VALUES (1, 'pl_1', '2026-12-07');
     INSERT INTO plan_day_revisits VALUES (1, '2026-12-08');`,
  );
  migrate(s, schema, MIGRATIONS);
  ok(
    count(d, "SELECT count(*) AS n FROM plan_day_revisits WHERE revisit_on = '2026-12-08'") === 1 &&
      d.query("PRAGMA foreign_key_check").all().length === 0,
    "upgrading version 3 keeps the dates already chosen",
  );
}

console.log("mistakes & skipped packaged together");
{
  const d = freshDb();
  const s = bunSql(d);
  seed(d, 4);
  const day = addDays(todayIST(), -4);
  run(
    d,
    `INSERT INTO new_plans(id, name, starts_on, ends_on, is_active, created_at, updated_at)
       VALUES ('pl_1', 'P', '${day}', '${addDays(day, 30)}', 1, 0, 0);
     INSERT INTO v_days(plan_id, on_date) VALUES ('pl_1', '${day}');
     INSERT INTO v_day_questions (day_id, question_id, position)
       VALUES ('pl_1@${day}', 'q_0', 1), ('pl_1@${day}', 'q_1', 2), ('pl_1@${day}', 'q_2', 3);`,
  );
  const record = (questionId: string, outcome: AnswerOutcome, on?: IsoDate) =>
    QUERIES["question.record"].run(s, { answers: [{ questionId, outcome, timeMs: 1 }], day: on });

  record("q_0", "incorrect", day);
  record("q_1", "skipped", day); // skipped on the day (not ticked)
  run(d, `UPDATE v_day_question_ticks SET done_at = ${at(day)}`);
  // q_2 is unseen (never opened)

  const log = QUERIES["mistakes.log"].run(s, undefined as never);
  ok(
    log.total === 2 && log.days[0].questions.map((q) => `${q.id}:${q.skipped ?? 0}`).join() === "q_0:0,q_1:1",
    "mistakes.log packages skipped with wrong and excludes unseen",
  );
  ok(
    QUERIES["mistakes.due"].run(s, { today: todayIST() }) === 2 &&
      QUERIES["mistakes.sitting"]
        .run(s, { date: todayIST(), since: Date.now(), due: true })
        .items.map((x) => x.question.id)
        .join() === "q_0,q_1",
    "mistakes.due and mistakes.sitting include skipped questions in day order",
  );

  // Answering a skipped question wrong in re-practice keeps it in the list as wrong (skipped = 0)
  record("q_1", "incorrect");
  const afterWrong = QUERIES["mistakes.log"].run(s, undefined as never);
  ok(
    afterWrong.total === 2 &&
      afterWrong.days[0].questions.map((q) => `${q.id}:${q.skipped ?? 0}`).join() === "q_0:0,q_1:0",
    "a skipped question answered wrong stays in the list as wrong",
  );

  // Answering it right removes it from Mistakes & skipped
  record("q_1", "correct");
  const afterRight = QUERIES["mistakes.log"].run(s, undefined as never);
  ok(
    afterRight.total === 1 && afterRight.days[0].questions[0].id === "q_0",
    "a skipped question answered right leaves Mistakes & skipped",
  );
}
