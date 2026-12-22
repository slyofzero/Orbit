// Group 3: are the numbers right? First a short history worked out by hand, then mock test marks by hand, then a longer
// history where every stats screen is compared with a second, separate count (flows/ledger.ts).
import { ok } from "@/scripts/checks/helpers";
import { statsProblems, type Entry } from "@/scripts/checks/flows/ledger";
import { day, goTo, sound, TODAY, wait, withClock, world, type World } from "@/scripts/checks/flows/world";

type Outcome = Entry["outcome"];
const near = (a: number | null | undefined, b: number) => typeof a === "number" && Math.abs(a - b) < 1e-5;

/** Answers a question and writes it in the list. */
function answer(o: World, log: Entry[], label: string, outcome: Outcome, seconds: number, on: { day?: string } = {}) {
  o.answer(label, outcome, seconds * 1000, on);
  log.push({ q: o.id(label), outcome, ms: seconds * 1000, at: Date.now(), mock: false });
}

withClock(() => {
  console.log("flows 3: stats worked out by hand");
  const o = world();
  const log: Entry[] = [];
  const say = (label: string, ...tries: [Outcome, number][]) => tries.forEach(([x, s]) => answer(o, log, label, x, s));
  say("a1", ["correct", 10], ["incorrect", 20]); // easy
  say("a2", ["correct", 5], ["correct", 5], ["correct", 5]); // medium: mastered
  say("a3", ["skipped", 3]);
  say("a4", ["incorrect", 8], ["correct", 4]); // easy
  say("b1", ["incorrect", 6]); // medium
  say("c1", ["correct", 60]); // medium, code
  say("b2", ["skipped", 1], ["correct", 2]); // hard
  const s = o.do("stats.summary", { today: TODAY });
  const t = s.totals;
  ok(
    t.shown === 12 && t.correct === 7 && t.incorrect === 3 && t.skipped === 2,
    "12 shown: 7 right, 3 wrong, 2 skipped",
  );
  ok(t.time_ms === 129_000 && t.answered_ms === 125_000, "129 seconds in all, 125 of them on answered questions");
  ok(
    t.total === 10 && t.tried === 6,
    "6 of 10 practice questions tried (a skip isn't a try, mock questions aren't counted)",
  );
  ok(t.mastered === 1 && t.mistakes === 2, "1 mastered (right 3 times in a row), 2 mistakes (last answer wrong)");
  const topic = (name: string) => s.topics.find((x) => x.name === name)!;
  const v = topic("Vectors");
  ok(
    v.total === 4 && v.q_right === 2 && v.q_wrong === 1 && v.q_skipped === 1,
    "Vectors: 2 right, 1 wrong, 1 opened and left",
  );
  // right .8+3+.8+1+1.3 = 6.9 · wrong 1.3+1.3+1 = 3.6 · overall 6.9/10.5
  ok(near(s.overall, 6.9 / 10.5), "overall strength 65.7%");
  ok(near(v.strength, (4.6 + 5 * (6.9 / 10.5)) / 12.2), "Vectors 64.6%");
  ok(near(topic("Matrices").strength, (1.3 + 5 * (6.9 / 10.5)) / 7.3), "Matrices 62.8%");
  ok(near(topic("Sorting").strength, (1 + 5 * (6.9 / 10.5)) / 6), "Sorting 71.4%");
  const last = s.days.at(-1)!;
  ok(
    s.days.length === 14 &&
      last.day === TODAY &&
      last.answered === 10 &&
      last.correct === 7 &&
      last.time_ms === 129_000,
    "today's bar: 10 answered, 7 right",
  );
  const w = o.do("dashboard.weakest");
  ok(
    w.length === 1 && w[0].name === "Vectors" && w[0].n === 7 && w[0].correct === 5,
    "weakest topics: only ones with 3 answers",
  );
  const pt = o.do("practice.topics", { today: TODAY }).topics.find((x) => x.name === "Vectors")!;
  ok(pt.total === 4 && pt.tried === 3 && pt.correct === 2, "Practice shows Vectors 3 of 4 tried, 2 right");
  ok(
    o.do("stats.questions", { sort: "time" }).rows[0].id === o.id("c1") &&
      o.do("stats.questions", { sort: "wrong" }).rows[0].incorrect === 1,
    "the Questions tab sorts by time and by wrong answers",
  );
  ok(!statsProblems(o, log, TODAY).length, "the separate count agrees with the numbers above");
  wait(14 * 86_400_000 - 13);
  const later = o.do("stats.summary", { today: day(14) });
  ok(
    near(later.topics.find((x) => x.name === "Vectors")!.strength, (2.3 + 5 * (6.9 / 10.5)) / 8.6),
    "14 days later each answer weighs half: Vectors 65.0%",
  );
  ok(
    later.days.every((d) => !d.answered) && later.totals.shown === 12,
    "…and the 14 bars are empty, the totals are not",
  );

  console.log("flows 3: marks in a mock test, by hand");
  {
    const m = world();
    const id = m.do("mock.start", { mockId: m.mock() });
    const pick = (label: string, choice: number[] | null, typed: string | null, s: number) =>
      m.do("mock.save", {
        attemptId: id,
        items: [{ questionId: m.id(label), response: { choice, typed }, visited: true, timeMs: s * 1000 }],
      });
    pick("m1", [1], null, 10); // right: +1
    pick("m2", [0], null, 20); // half of a "several answers" question: wrong, 0
    pick("a1", [0], null, 30); // wrong: -0.33
    pick("m3", null, " 10.4 ", 40); // 10 ± 0.5: right, +2
    pick("m5", null, "print(1)", 50); // code: not marked
    const r = m.do("mock.submit", { attemptId: id, times: { [m.id("m1")]: 12_000 } }); // m4 was never opened
    ok(r.score === 2.67 && r.max === 7, "1 + 0 − 0.33 + 2 = 2.67 of 7 (code isn't marked)");
    const marks = m
      .do("mock.attempt", { attemptId: id })
      .items.map((i) => i.item.marks)
      .join();
    ok(marks === "1,0,-0.33,2,0,", `each question's marks${marks === "1,0,-0.33,2,0," ? "" : ` [${marks}]`}`);
    const t2 = m.do("stats.summary", { today: TODAY }).totals;
    ok(
      t2.shown === 5 && t2.correct === 2 && t2.incorrect === 2 && t2.skipped === 1 && t2.mock_answers === 4,
      "stats: 2 right, 2 wrong, code as skipped, the unopened one not at all",
    );
    ok(t2.time_ms === 152_000, "the time on each question is kept, with the last seconds from Submit");
    ok(
      m.do("mock.submit", { attemptId: id, times: {} }).score === 2.67 &&
        m.do("stats.summary", { today: TODAY }).totals.shown === 5,
      "submitting twice counts once",
    );
    const q = m.do("dashboard.mocks")[0];
    ok(
      q.score === 2.67 && q.max_score === 7 && m.do("dashboard.standing", { today: TODAY }).bestMock === 38,
      "the dashboard shows 2.67 of 7, best 38%",
    );
    const quit = m.do("mock.start", { mockId: m.mock() });
    m.do("mock.save", {
      attemptId: quit,
      items: [{ questionId: m.id("m1"), response: { choice: [1], typed: null }, visited: true, timeMs: 1000 }],
    });
    m.do("mock.end", { attemptId: quit, status: "abandoned", times: {} });
    ok(
      m.do("stats.summary", { today: TODAY }).totals.shown === 5 && m.do("dashboard.mocks").length === 1,
      "a test you quit counts nowhere",
    );
    const out = m.do("mock.start", { mockId: m.mock() });
    m.do("mock.warn", { attemptId: out, times: {} });
    ok(
      m.do("mock.warn", { attemptId: out, times: {} }).failed && m.do("mock.open") === null,
      "leaving full screen twice fails the test",
    );
    sound(m, "after three attempts");
  }

  console.log("flows 3: a month of answers, every stats screen against a separate count");
  {
    const o = world();
    const log: Entry[] = [];
    const labels = ["a1", "a2", "a3", "a4", "b1", "b2", "b3", "c1", "c2", "c3"];
    const outcomes: Outcome[] = ["correct", "incorrect", "correct", "skipped", "correct", "correct", "incorrect"];
    const agrees = (what: string, today = TODAY) => {
      const p = statsProblems(o, log, today);
      ok(!p.length, `${what}${p.length ? ` [${p.slice(0, 4).join("; ")}]` : ""}`);
    };
    agrees("nothing answered yet");
    let k = 0;
    for (let d = -25; d <= 0; d++) {
      goTo(day(d), d % 3 === 0 ? 0.01 : d % 3 === 1 ? 23.9 : 14); // just after and just before midnight too
      for (let i = 0; i < 12; i++)
        answer(o, log, labels[(k * 7) % labels.length], outcomes[(k++ * 3 + d + 25) % outcomes.length], 1 + (k % 90));
    }
    ok(
      labels.every((l) => new Set(log.filter((e) => e.q === o.id(l)).map((e) => e.outcome)).size === 3),
      "every question was answered right, wrong and skipped",
    );
    agrees(`${log.length} answers over 26 days`);
    goTo(TODAY, 15);
    const id = o.do("mock.start", { mockId: o.mock() });
    const items = o.do("mock.attempt", { attemptId: id }).items;
    items.forEach(
      (x, i) =>
        i !== 1 &&
        o.do("mock.save", {
          attemptId: id,
          items: [
            {
              questionId: x.question.id,
              visited: true,
              timeMs: 1000 * (i + 1),
              response: { choice: x.question.type === "mcq" ? [i % 2] : null, typed: null },
            },
          ],
        }),
    );
    o.do("mock.submit", { attemptId: id, times: {} });
    const at = Date.now();
    items.forEach(
      (x, i) =>
        i !== 1 &&
        log.push({
          q: x.question.id,
          ms: 1000 * (i + 1),
          at,
          mock: true,
          outcome: x.question.type === "mcq" ? (i % 2 ? "correct" : "incorrect") : "skipped",
        }),
    );
    agrees("…with a mock test");
    o.do("manage.suspendQuestion", { id: o.id("a2"), reason: "unclear" });
    const without = log.filter((e) => e.q !== o.id("a2")).length;
    ok(
      without < log.length && o.do("stats.summary", { today: TODAY }).totals.shown === without,
      "a suspended question's answers leave the totals",
    );
    agrees("…without a suspended question's answers");
    o.do("manage.restoreQuestion", { id: o.id("a2") });
    agrees("…with them again once it is back");
    o.do("manage.removeQuestion", { id: o.id("b3") });
    agrees("…a deleted question keeps its answers, but isn't a question or a mistake any more");
    o.do("question.resetPractice", { questionIds: [o.id("a1"), o.id("b1")] });
    const kept = log.filter((e) => e.mock || (e.q !== o.id("a1") && e.q !== o.id("b1")));
    log.splice(0, log.length, ...kept);
    agrees("…after resetting two questions (their mock answers stay)");
    sound(o, "after all of it");
    o.do("stats.clear");
    log.length = 0;
    agrees("…after Clear stats");
  }

  console.log("flows 3: plan numbers");
  {
    const o = world();
    const day0 = () => o.do("planner.days")!.days.find((d) => d.on_date === TODAY)!;
    const numbers = () => {
      const d = day0();
      return `${d.tasks_done}/${d.tasks_total} ${d.questions_done}/${d.questions_total} ${d.status}`;
    };
    ok(numbers() === "0/3 0/4 incomplete", "today: 0 of 3 tasks, 0 of 4 questions");
    o.do("plan.tickDay", { dayId: o.dayId(0), done: true });
    ok(numbers() === "3/3 0/4 partial", "every task ticked: still open, because of the questions");
    for (const q of ["a3", "a4", "b2", "b3"]) o.answer(q, "incorrect", 1, { day: TODAY });
    ok(numbers() === "3/3 4/4 done", "all four answered (right or wrong): the day is done");
    const st = o.do("dashboard.standing", { today: TODAY });
    ok(
      st.tasksTotal === 9 && st.tasksDone === 3 && st.openTasks === 3,
      "3 of 9 tasks done, 3 from earlier days still open",
    );
    const p = o.do("planner.pending", { today: TODAY })!;
    ok(p.tasks === 3 && p.questions === 3 && p.days.length === 2, "Pending: 3 tasks and 3 questions on 2 earlier days");
    const h = o.do("dashboard.week", { today: TODAY })[TODAY];
    ok(h.tasks === 3 && h.questions === 4, "Last 7 days: 3 tasks and 4 questions today");
    ok(o.do("mistakes.log").total === 4, "4 wrong on the day's page: 4 mistakes in the log");
    const m = o.do("planner.tasks", { search: "", when: "past", kind: null, today: TODAY, page: null, days: 5 })!;
    ok(
      m.counts.all === 9 && m.counts.past === 3 && m.counts.done === 3 && m.rows.length === 3,
      "Manage plan counts the same tasks",
    );
  }
});
