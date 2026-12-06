// check.ts section: a plan day's Mistake log (docs/PLANS.md §2b). Run: bun run check
import { Database } from "bun:sqlite";
import { addDays, todayIST, type IsoDate } from "@/lib/dates";
import { migrate } from "@/lib/db/migrate";
import { QUERIES } from "@/lib/db/queries";
import { REVISIT_DAYS, revisitOptions } from "@/lib/mistakes";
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
    `INSERT INTO plans(id, name, starts_on, ends_on, is_active, created_at, updated_at)
       VALUES ('pl_1', 'P', '${day}', '${addDays(day, 30)}', 1, 0, 0);
     INSERT INTO plan_days(id, plan_id, on_date) VALUES (1, 'pl_1', '${day}'), (2, 'pl_1', '${other}');
     INSERT INTO plan_day_questions VALUES (1, 'q_2', 1), (1, 'q_1', 2), (1, 'q_0', 3), (1, 'q_4', 4), (2, 'q_3', 1), (2, 'q_4', 2);`,
  );
  const record = (questionId: string, outcome: AnswerOutcome, on?: IsoDate) =>
    QUERIES["question.record"].run(s, { answers: [{ questionId, outcome, timeMs: 1 }], day: on });
  const log = (date: IsoDate) =>
    QUERIES["mistakes.day"]
      .run(s, { date })
      .map((g) => `${g.day_id}:${g.wrong}`)
      .join();
  const sitting = (date: IsoDate, since = Date.now()) => QUERIES["mistakes.sitting"].run(s, { date, since });
  const ids = (date: IsoDate, since?: number) =>
    sitting(date, since)
      .items.map((x) => x.question.id)
      .join();
  const revisit = (dayId: number, on: IsoDate | null) => QUERIES["mistakes.revisit"].run(s, { dayId, on });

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

  run(d, `UPDATE plan_question_ticks SET done_at = ${at(day)}`); // day 1 on its date, day 2 a day early
  ok(
    log(addDays(day, 3)) === "1:2" && log(addDays(other, 3)) === "2:1" && log(rest) === "",
    "without a choice, mistakes come back 3 days after their day",
  );
  run(d, `UPDATE plan_question_ticks SET done_at = ${at(addDays(day, 2), 0.5)} WHERE day_id = 1`);
  ok(log(addDays(day, 3)) === "" && log(rest) === "1:2", "…or 3 days after a late answer (IST date)");
  revisit(1, rest);
  revisit(2, rest);
  ok(
    log(rest) === "1:2,2:1" && ids(rest) === "q_2,q_1,q_3",
    "both days' mistakes come back on the date, a rest day too",
  );
  ok(log(day) === "1:2", "…and stay in their own day's log");
  revisit(1, addDays(rest, 1));
  ok(log(rest) === "2:1" && log(addDays(rest, 1)) === "1:2", "choosing another date moves them");
  revisit(2, null);
  ok(log(rest) === "" && log(addDays(other, 3)) === "", "Off takes them away, the default date too");
  ok(QUERIES["mistakes.day"].run(s, { date: other })[0].revisit_on === null, "…and the day's log says Off");
  ok(
    throwsMsg(() => revisit(1, day), "after their day") && throwsMsg(() => revisit(1, "soon"), "after their day"),
    "a date that isn't after the day is refused",
  );

  const since = at(day, 13);
  const ticks = () => count(d, "SELECT count(*) AS n FROM plan_question_ticks");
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
  run(d, "DELETE FROM plan_days WHERE id = 1");
  ok(
    count(d, "SELECT count(*) AS n FROM plan_day_revisits WHERE day_id = 1") === 0,
    "deleting the day deletes its choice",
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
