// Group 2: actions one after another, where the second meets what the first left behind.
import { ok } from "@/scripts/checks/helpers";
import {
  BANK,
  changed,
  clockNow,
  day,
  form,
  goTo,
  HOUR,
  newSession,
  planFile,
  snapshot,
  sound,
  TODAY,
  wait,
  withClock,
  world,
  type World,
} from "@/scripts/checks/flows/world";

const patch = (o: World, days: object[], now = clockNow) =>
  o.do("plan.applyPatch", { ...now, text: JSON.stringify({ days }) });
const labels = (o: World, n: number) =>
  o
    .links(n)
    .map((q) => q.stem!.slice(9) + (q.done ? "*" : ""))
    .join(" ");
const saveQuestions = (o: World, n: number, ids: string[]) =>
  o.do("plan.saveDay", {
    ...clockNow,
    dayId: o.dayId(n),
    form: { title: "Day", kind: "study", hours: "", note: "", tasks: o.tasks(n), questions: ids },
  });

withClock(() => {
  console.log("flows 2: answers and plan edits together");
  {
    const o = world();
    o.answer("a3", "correct", 1, { day: TODAY });
    o.answer("b2", "incorrect", 1, { day: TODAY });
    saveQuestions(o, 0, ["b2", "c1", "a3"].map(o.id));
    ok(labels(o, 0) === "b2* c1 a3*", "editing a day keeps the ticks of the questions that stay, in the new order");
    saveQuestions(o, 0, [o.id("c1")]);
    saveQuestions(o, 0, ["c1", "a3"].map(o.id));
    ok(labels(o, 0) === "c1 a3", "a question taken off and put back starts unticked");
    ok(
      o.do("stats.history", { questionId: o.id("a3") }).entries.length === 1,
      "…but its answer is still in its history",
    );
    sound(o, "after three edits");
  }
  {
    const o = world();
    saveQuestions(o, 1, [o.id("a3")]);
    o.answer("a3", "correct", 1, { day: TODAY });
    ok(
      labels(o, 0).startsWith("a3*") && labels(o, 1) === "a3",
      "a question on two days is ticked only on the day it was answered on",
    );
    o.answer("a3", "incorrect", 1, { day: day(1) });
    ok(
      labels(o, 1) === "a3*" && o.do("mistakes.log").total === 1,
      "…then on the other; wrong the second time, it is one mistake",
    );
    o.answer("a3", "correct");
    ok(o.do("mistakes.log").total === 0, "…and right anywhere takes it out of the log");
    sound(o, "after a question on two days");
  }
  {
    const o = world();
    o.answer("a3", "correct", 1, { day: TODAY });
    const ticked = snapshot(o);
    const r = o.do("plan.unlinkDay", { ...clockNow, dayId: o.dayId(0) });
    if (!r.ok) throw new Error(r.error);
    o.do("plan.relinkDay", { ...clockNow, ...r });
    ok(
      labels(o, 0) === "a3* a4 b2 b3" &&
        changed(ticked, snapshot(o)).filter((t) => t !== "tasks" && !t.startsWith("practice_set") && t !== "task_steps")
          .length === 0,
      "unlink a day, then undo: links, groups and ticks are back",
    );
    ok(o.do("question.day", { date: TODAY, today: TODAY }).items.length === 4, "…and its practice page shows all four");
  }
  {
    const o = world();
    o.answer("a3", "correct", 1, { day: TODAY });
    o.do("manage.suspendQuestion", { id: o.id("a3"), reason: "wrong" });
    saveQuestions(o, 0, ["b3", "a4"].map(o.id));
    o.do("manage.restoreQuestion", { id: o.id("a3") });
    ok(
      labels(o, 0).includes("a3*") && o.links(0).length === 3,
      "suspend a ticked question, edit the day, bring it back: it returns, still ticked",
    );
    o.do("manage.suspendQuestion", { id: o.id("a4"), reason: "wrong" });
    o.do("plan.deleteDay", { ...clockNow, dayId: o.dayId(0) });
    ok(
      o.do("manage.restoreQuestion", { id: o.id("a4") }).ok,
      "…and coming back to a day that was deleted since is fine",
    );
    sound(o, "after suspending around edits");
  }
  {
    const o = world();
    o.do("plan.tickTask", { taskId: o.tasks(0)[1].id, done: true });
    patch(o, [{ date: TODAY, title: "P", kind: "study", tasks: ["Write it down", "Revise"] }]);
    ok(
      o
        .tasks(0)
        .map((t) => `${t.body}${t.done ? "*" : ""}`)
        .join() === "Write it down,Revise*" && o.links(0).length === 4,
      "a JSON edit without questions keeps the links, and a task's tick follows its text",
    );
    const bad = patch(o, [
      { date: TODAY, title: "Q", kind: "study", tasks: ["x"] },
      { date: day(2), title: "R", kind: "nonsense", tasks: [] },
    ]);
    ok(!bad.ok && o.agenda(0).day!.title === "P", "one bad day in the file: none of it is saved");
  }

  console.log("flows 2: mistakes and unfinished work over several days");
  {
    const o = world();
    o.do("settings.set", { key: "revisit_days", value: "2" });
    o.answer("a3", "incorrect", 1, { day: TODAY });
    const due = (n: number) => o.do("mistakes.due", { today: day(n) });
    ok(due(1) === 0 && due(2) === 1, "a mistake comes back after the 2 days chosen in Settings");
    o.do("settings.set", { key: "revisit_days", value: "5" });
    ok(due(4) === 0 && due(5) === 1, "…changing the setting moves it");
    o.do("mistakes.revisit", { dayId: o.dayId(0), on: day(1) });
    ok(
      due(1) === 1 && o.do("mistakes.day", { date: day(1) }).length === 1,
      "…a date chosen for the day wins over the setting",
    );
    goTo(day(1));
    ok(
      o.do("mistakes.sitting", { date: day(1), since: Date.now(), due: true }).items.length === 1,
      "…and that day's redo has it",
    );
    o.answer("a3", "incorrect");
    ok(due(1) === 1, "wrong again: still due");
    o.answer("a3", "correct");
    ok(due(1) === 0 && o.do("mistakes.log").total === 0, "right: gone from the log");
    sound(o, "after redoing a mistake");
  }
  {
    const o = world();
    patch(o, [{ date: day(6), title: "Catch up", kind: "buffer", tasks: [], pending: [o.id("a1"), o.id("b1")] }]);
    ok(o.do("catchUp.day", { date: day(6) }).left === 2, "two unfinished questions put on a catch-up day");
    goTo(day(6));
    o.answer("a1", "skipped", 1, { catchUp: day(6) });
    o.answer("b1", "correct", 1, { catchUp: day(6) });
    const c = o.do("catchUp.day", { date: day(6) });
    ok(
      c.left === 1 && c.done === 1 && labels(o, -1) === "b1*",
      "answering one there ticks it on its own old day; a skip doesn't",
    );
    ok(o.do("planner.pending", { today: TODAY })!.questions === 2, "…and it leaves Pending");
    sound(o, "after catching up");
  }

  console.log("flows 2: the bank changes under answers, plans and tests");
  {
    const o = world();
    o.answer("a1", "correct", 1000);
    const f = form(o, {
      text: "Question a1",
      options: ["one", "two", "three", "four"],
      picked: [3],
      marks: "1",
      negativeMarks: "0.33",
      topicId: o.topic("Matrices"),
    });
    o.do("manage.saveQuestion", { id: o.id("a1"), form: f, target: null });
    const s = o.do("stats.summary", { today: TODAY });
    ok(
      s.topics.find((t) => t.name === "Matrices")!.correct === 1 &&
        s.topics.find((t) => t.name === "Vectors")!.correct === 0,
      "moving an answered question to another topic moves its stats",
    );
    const id = o.do("mock.start", { mockId: o.mock() });
    o.do("mock.save", {
      attemptId: id,
      items: [{ questionId: o.id("a1"), response: { choice: [3], typed: null }, visited: true }],
    });
    ok(
      o.do("mock.submit", { attemptId: id, times: {} }).score === 1,
      "a corrected answer is the one the next test marks by",
    );
    ok(o.do("stats.history", { questionId: o.id("a1") }).entries.length === 2, "…and the old answers stay");
  }
  {
    const o = world();
    const id = o.do("mock.start", { mockId: o.mock() });
    o.do("mock.save", {
      attemptId: id,
      items: [{ questionId: o.id("m1"), response: { choice: [1], typed: null }, visited: true }],
    });
    o.do("manage.suspendQuestion", { id: o.id("m2"), reason: "wrong" });
    o.do("manage.removeQuestion", { id: o.id("m3") });
    o.do("manage.removeSection", { id: o.do("manage.mock", { id: o.mock() })!.sections[1].id });
    ok(
      o.do("mock.attempt", { attemptId: id }).items.length === 6,
      "a test in progress keeps its questions while its mock is changed",
    );
    o.do("manage.removeMock", { id: o.mock() });
    ok(o.do("mock.open")?.id === id, "…even when the mock is deleted");
    const r = o.do("mock.submit", { attemptId: id, times: {} });
    ok(
      r.score === 1 && o.do("dashboard.mocks")[0].name === "Paper 1" && !o.do("manage.mocks").length,
      "…and it can be submitted; the result stays on the dashboard",
    );
    ok(
      !o.do("stats.questions", {}).rows.some((q) => q.stem === "Question m3"),
      "…a deleted question isn't listed in Stats",
    );
    sound(o, "after deleting a mock mid-test");
  }
  {
    const o = world();
    const open = o.do("mock.start", { mockId: o.mock() });
    o.answer("a3", "correct", 1, { day: TODAY });
    o.do("stats.clear");
    ok(
      o.do("mock.open")?.id === open && labels(o, 0) === "a3 a4 b2 b3",
      "Clear stats: the open test stays, ticked questions are unticked",
    );
    sound(o, "after Clear stats");
  }
  {
    const o = world();
    o.answer("a1", "correct", 1, { day: day(-2) });
    o.do("manage.emptyBank", { bank: "practice" });
    ok(
      o.do("practice.counts").practice === 0 && o.do("stats.summary", { today: TODAY }).totals.correct === 1,
      "emptying Practice keeps the stats",
    );
    ok(
      o.links(-2).length === 1 && o.links(-2)[0].done && !o.links(0).length,
      "…and a finished question on a past day; unfinished ones leave the plan",
    );
    const again = o.do("pack.import", { text: JSON.stringify(BANK), fileName: "again.json", fileHash: "again" });
    ok(
      again.ok && again.practice === 9 && again.existing === 6 && o.do("practice.counts").practice === 9,
      "…and the same bank can be loaded again",
    );
    sound(o, "after emptying and loading again");
  }
  {
    const o = world();
    const again = o.do("pack.import", { text: JSON.stringify(BANK), fileName: "copy.json", fileHash: "copy" });
    ok(
      again.ok && again.total === 0 && again.existing === 15 && o.n("SELECT count(*) FROM questions") === 15,
      "loading the same questions again adds no second copies",
    );
    o.do("bookmark.save", { id: o.id("a1"), note: "n" });
    o.do("manage.suspendQuestion", { id: o.id("a1"), reason: "wrong" });
    ok(
      o.do("bookmark.list")[0].suspended && o.do("mock.audit", { mockId: o.mock() }).items.length === 6,
      "a suspended question keeps its bookmark and its place in the mock",
    );
    ok(
      o.do("mock.attempt", { attemptId: o.do("mock.start", { mockId: o.mock() }) }).items.length === 5,
      "…but a new test leaves it out",
    );
    ok(o.do("routine.get", { date: TODAY })!.routine.quests.length === 2, "…and the routine still opens");
    sound(o, "after bookmarks and suspensions");
  }
  {
    const o = world();
    o.do("manage.suspendQuestion", { id: o.id("a4"), reason: "wrong" });
    o.do("manage.removeQuestion", { id: o.id("a3") });
    const r = o.do("routine.get", { date: TODAY })!;
    ok(
      r.questions[o.id("a4")].suspended && Object.keys(r.questions).length === 1,
      "the routine marks a suspended question and drops a deleted one",
    );
    const before = o.do("routine.tick", { date: TODAY, step: "learn:1", done: true });
    ok(before.ok && o.do("routine.get", { date: TODAY })!.done.length === 1, "…and its step can still be ticked");
  }

  console.log("flows 2: two plans, and going back");
  {
    const o = world();
    o.do("plan.tickDay", { dayId: o.dayId(0), done: true });
    o.answer("a3", "incorrect", 1, { day: TODAY });
    const first = snapshot(o);
    wait(120_000);
    o.do("plan.import", { text: JSON.stringify({ ...planFile(o.id), name: "Second" }) });
    ok(
      o.agenda(0).tasks.every((t) => !t.done) && o.do("mistakes.log").total === 0,
      "a new plan starts unticked, with no mistakes of its own",
    );
    ok(o.do("stats.summary", { today: TODAY }).totals.incorrect === 1, "…while the stats stay");
    const back = newSession(o.progress());
    ok(
      back.n("SELECT count(*) FROM plans") === 2 &&
        back.n("SELECT count(*) FROM task_ticks") === 3 &&
        back.do("plan.editDays")!.plan.name === "Second",
      "progress.json carries both plans, the old one's ticks and which is active",
    );
    o.do("restore.rollback", { id: o.do("restore.newest")!.id });
    ok(!changed(first, snapshot(o)).length, "going back brings the first plan back exactly");
  }
  {
    const o = world();
    const states = [snapshot(o)];
    for (const name of ["One", "Two", "Three"]) {
      wait(120_000);
      o.do("plan.saveDetails", { name, description: "" });
      o.answer("a1", "correct");
      states.push(snapshot(o));
    }
    const points = o
      .do("restore.list")
      .points.filter((p) => p.label.includes("details"))
      .reverse();
    const at = (n: number) => {
      o.do("restore.rollback", { id: points[n].id });
      return !changed(states[n], snapshot(o)).length;
    };
    ok(points.length === 3 && at(0) && at(2) && at(1), "jumping between three restore points gives each one exactly");
    o.do("restore.rollback", { id: o.do("restore.list").latest!.id });
    ok(!changed(states[3], snapshot(o)).length, "…and Back to latest loses nothing");
    sound(o, "after going back and forth");
  }

  console.log("flows 2: all or nothing");
  {
    const o = world();
    const before = snapshot(o);
    let threw = false;
    try {
      o.do("question.record", {
        answers: [
          { questionId: o.id("a1"), outcome: "correct", timeMs: 1 },
          { questionId: "q_gone", outcome: "correct", timeMs: 1 },
        ],
      });
    } catch {
      threw = true;
    }
    ok(threw && !changed(before, snapshot(o)).length, "an action that fails half-way saves nothing");
    const bad = JSON.parse(o.progress()) as { tables: Record<string, Record<string, unknown>[]> };
    bad.tables.question_answers = [
      { id: 1, question_id: "q_gone", recorded_at: 1, outcome: "correct", time_ms: 1, attempt_id: null },
    ];
    let refused = false;
    try {
      refused = !o.do("backup.import", { text: JSON.stringify(bad) }).ok;
    } catch {
      refused = true;
    }
    ok(
      refused && !changed(before, snapshot(o)).length,
      "a progress.json with a broken row leaves everything as it was",
    );
    ok(HOUR < 9 && o.do("plan.addDay", { date: day(2) }).ok, "…and Orbit goes on working");
  }
});
