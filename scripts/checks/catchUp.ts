// check.ts section: catch-up work put on a day through Edit plan's JSON (docs/PLANS.md §2c): a day's "mistakes" (a
// mistake's own Revisit date) and "pending" (questions left undone on earlier days). Run: bun run check
import { addDays, todayIST, type IsoDate } from "@/lib/dates";
import { QUERIES } from "@/lib/db/queries";
import { catchUpLine } from "@/lib/planEdit";
import type { AnswerOutcome } from "@/types/tables";
import { at, bunSql, count, freshDb, ok, run, seed } from "@/scripts/checks/helpers";

console.log("catch-up lists of a day (plan.applyPatch mistakes / pending, catchUp.*)");
{
  const d = freshDb();
  const s = bunSql(d);
  seed(d, 6);
  const today = todayIST();
  const d1 = addDays(today, -3);
  const d2 = addDays(today, -2);
  const d3 = addDays(today, 2);
  const d4 = addDays(today, 4);
  run(
    d,
    `INSERT INTO new_plans(id, name, starts_on, ends_on, is_active, created_at, updated_at)
       VALUES ('pl_1', 'P', '${d1}', '${addDays(today, 30)}', 1, 0, 0);
     INSERT INTO v_days(plan_id, on_date, title) VALUES ('pl_1', '${d1}', 'One'), ('pl_1', '${d2}', 'Two'),
       ('pl_1', '${d3}', 'Three'), ('pl_1', '${d4}', 'Four');
     INSERT INTO v_day_questions (day_id, question_id, position) VALUES ('pl_1@${d1}', 'q_0', 1), ('pl_1@${d1}', 'q_1', 2), ('pl_1@${d1}', 'q_2', 3), ('pl_1@${d2}', 'q_3', 1), ('pl_1@${d3}', 'q_4', 1);`,
  );
  const clock = { today, hour: 8 };
  const record = (questionId: string, outcome: AnswerOutcome, extra: { day?: IsoDate; catchUp?: IsoDate }) =>
    QUERIES["question.record"].run(s, { answers: [{ questionId, outcome, timeMs: 1 }], ...extra });
  record("q_0", "incorrect", { day: d1 });
  record("q_1", "correct", { day: d1 });
  run(d, `UPDATE question_answers SET recorded_at = ${at(d1)}; UPDATE v_day_question_ticks SET done_at = ${at(d1)}`);
  const back = (date: IsoDate) =>
    QUERIES["mistakes.day"]
      .run(s, { date })
      .map((g) => `${g.day_id === `pl_1@${d1}` ? 1 : 2}:${g.wrong}`)
      .join();
  const pend = (date: IsoDate) => {
    const r = QUERIES["catchUp.day"].run(s, { date });
    return `${r.left}/${r.done}`;
  };
  const patch = (days: object[]) => JSON.stringify({ days });
  ok(back(addDays(d1, 3)) === "1:1", "setup: the mistake comes back 3 days after its day");

  const text = patch([
    { date: d3, title: "Three", questions: ["q_4"], mistakes: ["q_0", "q_9"], pending: ["q_2", "q_4", "q_1"] },
  ]);
  const c = QUERIES["plan.checkPatch"].run(s, { ...clock, text })!;
  ok(
    c.errors.length === 0 &&
      c.catchUp.length === 1 &&
      catchUpLine(c.catchUp[0]) === "mistakes 1 added; pending 1 added" &&
      c.warnings.some((w) => w.includes('"mistakes"') && w.includes("q_9")) &&
      c.warnings.some((w) => w.includes('"pending"') && w.includes("q_4") && w.includes("q_1")),
    "check: one mistake and one pending question placed; an unknown mistake, a done question and the day's own link are named",
  );
  const r = QUERIES["plan.applyPatch"].run(s, { ...clock, text });
  ok(r.ok && r.mistakes.added === 1 && r.pending.added === 1, "apply: the totals for the toast");
  ok(back(d3) === "1:1" && back(addDays(d1, 3)) === "", "the mistake now comes back on the day it was put on, only");
  ok(
    QUERIES["mistakes.sitting"]
      .run(s, { date: d3, since: Date.now(), due: true })
      .items.map((x) => x.question.id)
      .join() === "q_0",
    "…and is in that day's due sitting",
  );
  const mSit = (date: IsoDate, mode: { due?: boolean; back?: boolean }) =>
    QUERIES["mistakes.sitting"]
      .run(s, { date, since: Date.now(), ...mode })
      .items.map((x) => x.question.id)
      .join();
  ok(
    mSit(d3, { back: true }) === "q_0" && mSit(d4, { back: true }) === "" && mSit(d4, { due: true }) === "q_0",
    "the tile's sitting (&mistakes=back) has only what comes back on that date, not every overdue mistake",
  );
  ok(pend(d3) === "1/0", "the day's pending list: one left");
  ok(
    count(d, `SELECT questions_total AS n FROM v_day_progress WHERE day_id = 'pl_1@${d3}'`) === 1,
    "a pending question doesn't count on the day it is caught up on",
  );

  record("q_3", "correct", { catchUp: d3 });
  ok(
    count(d, "SELECT count(*) AS n FROM v_day_question_ticks WHERE question_id = 'q_3'") === 0,
    "a question not on the list ticks nothing",
  );
  record("q_2", "skipped", { catchUp: d3 });
  ok(pend(d3) === "1/0", "a skip ticks nothing");
  record("q_2", "incorrect", { catchUp: d3 });
  ok(
    count(d, `SELECT count(*) AS n FROM v_day_question_ticks WHERE question_id = 'q_2' AND day_id = 'pl_1@${d1}'`) ===
      1 &&
      count(d, `SELECT questions_done AS n FROM v_day_progress WHERE day_id = 'pl_1@${d1}'`) === 3 &&
      pend(d3) === "0/1",
    "answering it on the catch-up page ticks it on its own day, which counts it done",
  );
  const sit = QUERIES["catchUp.sitting"].run(s, { date: d3 });
  ok(sit.items.length === 1 && sit.items[0].latest === "incorrect", "the catch-up sitting shows it answered");

  // move a pending question between days; a day left out of the file keeps its list
  QUERIES["plan.applyPatch"].run(s, { ...clock, text: patch([{ date: d4, title: "Four", pending: ["q_3"] }]) });
  ok(pend(d4) === "1/0" && pend(d3) === "0/1", "a pending question on another day; the first day keeps its list");
  QUERIES["plan.applyPatch"].run(s, { ...clock, text: patch([{ date: d3, title: "Three", pending: ["q_2", "q_3"] }]) });
  ok(pend(d3) === "1/1" && pend(d4) === "0/0", "a question is on one day's list at most: it moves");

  // a mistake taken off a day (and put on none) is turned off; a later choice for its day brings it back
  QUERIES["plan.applyPatch"].run(s, { ...clock, text: patch([{ date: d3, title: "Three", mistakes: [] }]) });
  const log = QUERIES["mistakes.log"].run(s, undefined as never);
  ok(
    back(d3) === "" && log.days[0].questions[0].revisit_on === null,
    "a mistake left out of its day's list is turned off",
  );
  QUERIES["mistakes.revisit"].run(s, { dayId: `pl_1@${d1}`, on: d4 });
  ok(
    back(d4) === "1:2",
    "a newer Revisit choice for its day decides again (with the caught-up question answered wrong, now a mistake too)",
  );
  const early = QUERIES["plan.checkPatch"].run(s, {
    ...clock,
    text: patch([
      { date: d1, title: "x", mistakes: ["q_0"] },
      { date: today, title: "y", mistakes: ["q_0"] },
    ]),
  })!;
  ok(
    early.warnings.some((w) => w.includes("locked")),
    "locked days are skipped as for any patch",
  );

  // the backup carries both tables
  const file = JSON.parse(QUERIES["backup.export"].run(s, undefined as never).text);
  ok(
    file.tables.question_revisits?.length === 1 && file.tables.plan_day_pending?.length === 2,
    "Export progress holds the mistakes' own dates and the pending lists",
  );
}
