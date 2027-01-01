// Group 1: every single action, once, on a full Orbit. For each one: exactly the tables it should change changed (and no
// other), the change can be read back, the database is still sound, and going back to the restore point it made puts
// everything back as it was. Then the same for actions Orbit must refuse: nothing may change at all.
import { QUERIES } from "@/lib/db/queries";
import { emptyForm } from "@/lib/manage";
import { ok } from "@/scripts/checks/helpers";
import {
  BANK,
  changed,
  clockNow,
  day,
  form,
  planFile,
  problems,
  routineFile,
  snapshot,
  TODAY,
  wait,
  withClock,
  World,
  world,
} from "@/scripts/checks/flows/world";

const seen = new Set<string>();
class Watched extends World {}
{
  const run = World.prototype.do;
  Watched.prototype.do = function (this: World, name: string, ...args: unknown[]) {
    seen.add(name);
    return (run as (...a: unknown[]) => unknown).call(this, name, ...args);
  } as typeof run;
}
const fresh = (): World => Object.setPrototypeOf(world(), Watched.prototype) as World;

type Check = (o: World, r: never) => unknown;
/** One action. `tables`: exactly what it may change. `setup` runs before, and isn't part of it. */
function does(
  label: string,
  tables: string,
  action: (o: World) => unknown,
  check: Check,
  setup?: (o: World) => unknown,
) {
  const o = fresh();
  const given = setup?.(o);
  const before = snapshot(o);
  const points = o.n("SELECT coalesce(max(id), 0) FROM restore_points");
  wait(120_000); // so it isn't one job with the set-up (restore points of steps right after another are shared)
  const r = (action as (o: World, given: unknown) => unknown)(o, given);
  const did = changed(before, snapshot(o));
  const want = tables.split(" ").filter(Boolean).sort();
  const bad = problems(o);
  const good = check(o, r as never);
  ok(
    did.sort().join() === want.join() && good && !bad.length,
    `${label}${did.join() === want.join() ? "" : ` [changed ${did.join(" ")}]`}${good ? "" : " [can't be read back]"}${bad.length ? ` [${bad.join("; ")}]` : ""}`,
  );
  const point = o.rows<{ id: number }>("SELECT id FROM restore_points WHERE id > ? ORDER BY id", points)[0]; // the first: an action of two steps makes two
  if (!point) return;
  const back = o.do("restore.rollback", { id: point.id });
  const left = changed(before, snapshot(o));
  ok(
    back.ok && !left.length && !problems(o).length,
    `…and going back undoes it${left.length ? ` [still different: ${left.join(" ")}]` : ""}`,
  );
}
/** An action Orbit must refuse, with an answer or an error: nothing changes and no restore point is kept. */
function refuses(label: string, action: (o: World) => unknown, setup?: (o: World) => unknown) {
  const o = fresh();
  setup?.(o);
  const before = snapshot(o);
  const points = o.n("SELECT count(*) FROM restore_points");
  let said = false;
  try {
    const r = action(o) as { ok?: boolean; moved?: boolean } | null | false;
    said = !r || r.ok === false || r.moved === false;
  } catch {
    said = true;
  }
  const did = changed(before, snapshot(o));
  ok(
    said && !did.length && o.n("SELECT count(*) FROM restore_points") === points,
    `refused: ${label}${said ? "" : " [it was accepted]"}${did.length ? ` [changed ${did.join(" ")}]` : ""}`,
  );
}
const ofQuestion = (o: World, label: string) =>
  o.rows("SELECT 1 FROM questions WHERE stem = ?", `Question ${label}`).length
    ? o.do("manage.question", { id: o.id(label) })
    : null;
const DETAIL = "question_mcq question_msq question_nat question_str question_code";
/** A day's linked questions (a day that keeps some of its group), and the same with whole groups coming or going. */
const STEPS = "practice_set_questions task_steps plan_day_progress";
const DAY = `tasks practice_sets ${STEPS}`;

withClock(() => {
  console.log("flows 1: one action at a time: the plan");
  does(
    "tick a task",
    "task_ticks plan_day_progress",
    (o) => o.do("plan.tickTask", { taskId: o.tasks(0)[1].id, done: true }),
    (o) =>
      o
        .tasks(0)
        .map((t) => t.done)
        .join() === "false,true,false" && o.agenda(0).day!.status === "partial",
  );
  does(
    "untick a task",
    "task_ticks plan_day_progress",
    (o) => o.do("plan.tickTask", { taskId: o.tasks(0)[1].id, done: false }),
    (o) => o.tasks(0).every((t) => !t.done) && o.agenda(0).day!.status === "incomplete",
    (o) => o.do("plan.tickTask", { taskId: o.tasks(0)[1].id, done: true }),
  );
  does(
    "tick a whole day",
    "task_ticks plan_day_progress",
    (o) => o.do("plan.tickDay", { dayId: o.dayId(0), done: true }),
    (o) => o.tasks(0).every((t) => t.done) && !o.links(0).some((q) => q.done) && !o.tasks(1)[0].done,
  );
  does(
    "untick a whole day",
    "task_ticks plan_day_progress",
    (o) => o.do("plan.tickDay", { dayId: o.dayId(0), done: false }),
    (o) => o.tasks(0).every((t) => !t.done),
    (o) => o.do("plan.tickDay", { dayId: o.dayId(0), done: true }),
  );
  does(
    "edit a day: title, type, hours, note, tasks and questions",
    `plans plan_days plan_day_kinds ${DAY}`,
    (o) => {
      const [a, , c] = o.tasks(0);
      return o.do("plan.saveDay", {
        ...clockNow,
        dayId: o.dayId(0),
        form: {
          title: "Edited",
          kind: "crunch",
          hours: "6.5",
          note: "New note",
          tasks: [
            { id: c.id, body: "Write it down" },
            { id: null, body: "Brand new" },
            { id: a.id, body: "Warm up, longer" },
          ],
          questions: [o.id("c3"), o.id("a3")],
        },
      });
    },
    (o) => {
      const d = o.agenda(0).day!;
      return (
        d.title === "Edited" &&
        d.kind === "crunch" &&
        d.hours === 6.5 &&
        d.note === "New note" &&
        o
          .tasks(0)
          .map((t) => t.body)
          .join("|") === "Write it down|Brand new|Warm up, longer" &&
        o
          .links(0)
          .map((q) => q.id)
          .join() === [o.id("c3"), o.id("a3")].join()
      );
    },
  );
  does(
    "add a day",
    "plan_days plan_day_kinds tasks plan_day_progress",
    (o) => o.do("plan.addDay", { date: day(4) }),
    (o) => o.agenda(4).day!.title === "New day" && o.tasks(4).length === 1,
  );
  does(
    "delete a day",
    `plan_days plan_day_kinds ${DAY}`,
    (o) => o.do("plan.deleteDay", { ...clockNow, dayId: o.dayId(1) }),
    (o) => o.agenda(1).day === null && o.do("plan.editDays")!.days.length === 6,
  );
  does(
    "rename the plan",
    "plans",
    (o) => o.do("plan.saveDetails", { name: "New name", description: "New words" }),
    (o) => o.do("plan.editDays")!.plan.name === "New name" && o.do("plan.editDays")!.plan.description === "New words",
  );
  does(
    "unlink one day's questions",
    DAY,
    (o) => o.do("plan.unlinkDay", { ...clockNow, dayId: o.dayId(0) }),
    (o) => !o.links(0).length && o.links(1).length === 2 && o.tasks(0).length === 3,
  );
  does(
    "undo of unlinking",
    DAY,
    (o) => {
      const r = o.do("plan.unlinkDay", { ...clockNow, dayId: o.dayId(1) });
      if (!r.ok) throw 0;
      o.do("plan.unlinkDay", { ...clockNow, dayId: o.dayId(0) });
      return o.do("plan.relinkDay", { ...clockNow, ...r });
    },
    (o) =>
      o
        .links(1)
        .map((q) => q.id)
        .join() === [o.id("c2"), o.id("c3")].join(),
  );
  does(
    "unlink every open day",
    DAY,
    (o) => o.do("plan.unlinkAll", clockNow),
    (o) => !o.links(0).length && !o.links(1).length && o.links(-1).length === 1,
  );
  does(
    "link questions with an AI's answer",
    DAY,
    (o) =>
      o.do("plan.applyLinks", {
        ...clockNow,
        text: JSON.stringify({
          days: [{ date: day(3), groups: [{ name: "Warm up", questions: [o.id("a1")] }], questions: [o.id("b3")] }],
        }),
      }),
    (o) =>
      o
        .links(3)
        .map((q) => q.id)
        .join() === [o.id("a1"), o.id("b3")].join() &&
      !o.links(0).length &&
      o.links(-2).length === 2,
  );
  does(
    "add questions to a locked day",
    STEPS,
    (o) => o.do("plan.addLinks", { ...clockNow, date: day(-1), text: JSON.stringify({ questions: [o.id("c3")] }) }),
    (o) =>
      o
        .links(-1)
        .map((q) => q.id)
        .join() === [o.id("b1"), o.id("c3")].join(),
  );
  does(
    "change days with JSON",
    `plans plan_days plan_day_kinds ${DAY} task_ticks`,
    (o) =>
      o.do("plan.applyPatch", {
        ...clockNow,
        text: JSON.stringify({
          days: [
            { date: day(0), title: "Patched", kind: "light", tasks: ["Revise", "Another"], questions: [o.id("b2")] },
            { date: day(8), title: "Extra", kind: "study", tasks: ["New day's task"] },
          ],
        }),
      }),
    (o) =>
      o.agenda(0).day!.title === "Patched" &&
      o
        .tasks(0)
        .map((t) => `${t.body}:${t.done}`)
        .join() === "Revise:true,Another:false" &&
      o.links(0).length === 1 &&
      o.agenda(8).day!.title === "Extra" &&
      o.agenda(1).day!.title === "Coding",
    (o) => o.do("plan.tickDay", { dayId: o.dayId(0), done: true }),
  );
  does(
    "load another plan",
    `plans plan_days plan_day_kinds milestones ${DAY}`,
    (o) => o.do("plan.import", { text: JSON.stringify({ ...planFile(o.id), name: "Second" }) }),
    (o) => o.do("plan.editDays")!.plan.name === "Second" && o.n("SELECT count(*) FROM plans") === 2,
  );

  console.log("flows 1: milestones, the routine and settings");
  const hero = (o: World) => o.do("dashboard.milestones");
  const ms = (name: string, date = day(9)) => ({ form: { name, date, note: "" } });
  does(
    "add a milestone",
    "milestones",
    (o) => o.do("milestone.add", ms("New one")),
    (o) =>
      hero(o)
        .map((m) => m.name)
        .join() === "Half way,New one,The exam",
  );
  does(
    "edit a milestone",
    "milestones",
    (o) => o.do("milestone.edit", { id: hero(o)[0].id, ...ms("Moved") }),
    (o) => hero(o)[0].name === "Moved" && hero(o)[0].on_date === day(9) && hero(o)[0].short === null,
  );
  does(
    "remove a milestone",
    "milestones",
    (o) => o.do("milestone.remove", { id: hero(o)[0].id }),
    (o) => hero(o).length === 1,
  );
  does(
    "undo of removing a milestone",
    "",
    (o) => o.do("milestone.undo", { rows: [o.do("milestone.remove", { id: hero(o)[0].id })!] }),
    (o) => hero(o)[0].name === "Half way",
  );
  does(
    "reset the milestones",
    "milestones",
    (o) => o.do("milestone.reset"),
    (o) =>
      hero(o)
        .map((m) => `${m.name}:${m.short}`)
        .join() === "Half way:Half,The exam:null",
    (o) => o.do("milestone.edit", { id: hero(o)[0].id, ...ms("Moved") }),
  );
  does(
    "undo of resetting the milestones",
    "",
    (o) => {
      const r = o.do("milestone.reset");
      if (!r.ok) throw 0;
      return o.do("milestone.restoreAll", { rows: r.before });
    },
    (o) => hero(o)[0].name === "Moved",
    (o) => o.do("milestone.edit", { id: hero(o)[0].id, ...ms("Moved") }),
  );

  const routine = (o: World, n = 0) => o.do("routine.get", { date: day(n) });
  does(
    "tick a routine step",
    "day_routine_ticks",
    (o) => o.do("routine.tick", { date: TODAY, step: "learn:1", done: true }),
    (o) => routine(o)!.done.length === 1,
  );
  does(
    "untick a routine step",
    "day_routine_ticks",
    (o) => o.do("routine.tick", { date: TODAY, step: routine(o)!.done[0], done: false }),
    (o) => routine(o)!.done.length === 0,
    (o) => o.do("routine.tick", { date: TODAY, step: "learn:1", done: true }),
  );
  does(
    "save a routine on another day",
    "day_routines",
    (o) => o.do("routine.save", { text: JSON.stringify(routineFile(o.id, day(1))), date: day(1) }),
    (o) =>
      routine(o, 1)!.routine.quests.length === 2 && o.do("routine.dates", { from: day(-9), to: day(9) }).length === 2,
  );
  const routineEdit = (o: World) =>
    JSON.stringify({
      format: "orbit-routine-edit",
      version: 1,
      date: TODAY,
      saved_at: routine(o)!.savedAt,
      title: "Edited day",
      quests: [
        { id: "learn", steps: [{ title: "New first step", how: "Begin." }, { was: 1, minutes: 45 }, { was: 2 }] },
      ],
    });
  does(
    "edit a routine",
    "day_routines day_routine_ticks",
    (o) => o.do("routine.applyEdit", { text: routineEdit(o), date: TODAY }),
    (o) =>
      routine(o)!.routine.title === "Edited day" &&
      routine(o)!
        .routine.quests[0].steps.map((s) => `${s.title}:${s.minutes}`)
        .join() === "New first step:null,Watch:45,Practise:30" &&
      routine(o)!.done.join() === "learn:2",
    (o) => o.do("routine.tick", { date: TODAY, step: "learn:1", done: true }),
  );
  does(
    "undo of editing a routine",
    "",
    (o) => {
      const r = o.do("routine.applyEdit", { text: routineEdit(o), date: TODAY });
      if (!r.ok) throw 0;
      return o.do("routine.undoEdit", r);
    },
    (o) => routine(o)!.routine.title === "A calm day",
  );
  does(
    "remove a routine",
    "day_routines day_routine_ticks",
    (o) => o.do("routine.remove", { date: TODAY }),
    (o) => routine(o) === null,
    (o) => o.do("routine.tick", { date: TODAY, step: "learn:1", done: true }),
  );
  does(
    "undo of removing a routine",
    "",
    (o) => o.do("routine.restore", o.do("routine.remove", { date: TODAY })!),
    (o) => routine(o)!.done.length === 1,
    (o) => o.do("routine.tick", { date: TODAY, step: "learn:1", done: true }),
  );
  does(
    "add focus timer time to a day",
    "settings",
    (o) => o.do("focus.addTime", { day: TODAY, ms: 900_000 }),
    (o) => JSON.parse(o.do("settings.all").focus_time)[TODAY] === 900_000,
  );
  does(
    "change a setting",
    "settings",
    (o) => o.do("settings.set", { key: "name", value: "Asha" }),
    (o) => o.do("settings.all").name === "Asha",
  );
  does(
    "change several settings",
    "settings",
    (o) => o.do("settings.setMany", { values: { lock_hour: "20", buddy: "on" } }),
    (o) => o.do("settings.all").lock_hour === "20" && o.do("settings.all").buddy === "on",
  );
  does(
    "put a setting back to its default",
    "settings",
    (o) => o.do("settings.set", { key: "buddy", value: "" }),
    (o) => o.do("settings.all").buddy === "off",
    (o) => o.do("settings.set", { key: "buddy", value: "on" }),
  );

  console.log("flows 1: answering questions");
  const answered = "question_answers question_stats";
  does(
    "answer a practice question",
    answered,
    (o) => o.answer("a1", "correct", 4000),
    (o) => {
      const h = o.do("stats.history", { questionId: o.id("a1") });
      return h.streak === 1 && h.question!.time_ms === 4000 && !o.links(-2)[0].done;
    },
  );
  does(
    "answer a question on its day's page",
    `${answered} practice_set_ticks task_steps plan_day_progress`,
    (o) => o.answer("a3", "incorrect", 4000, { day: TODAY }),
    (o) =>
      o.links(0).filter((q) => q.done).length === 1 &&
      o.agenda(0).questions.answered === 1 &&
      o.agenda(0).questions.correct === 0,
  );
  does(
    "skip a question on its day's page",
    answered,
    (o) => o.answer("a3", "skipped", 500, { day: TODAY }),
    (o) => !o.links(0).some((q) => q.done),
  );
  const strict = (o: World) => o.do("question.day", { date: TODAY, today: TODAY }).strict;
  does(
    "leave a day's strict practice without pausing",
    "settings",
    (o) => o.do("question.dayLeft", { date: TODAY }),
    (o) => strict(o).warnings === 1 && strict(o).submitted === null,
  );
  does(
    "submit a day's practice",
    "settings",
    (o) => o.do("question.daySubmit", { date: TODAY }),
    (o) => strict(o).submitted !== null,
  );
  does(
    "answer a submitted day's skipped questions",
    "settings",
    (o) => o.do("question.dayReopen", { date: TODAY }),
    (o) => strict(o).submitted === null,
    (o) => o.do("question.daySubmit", { date: TODAY }),
  );
  does(
    "reset practice progress",
    `${answered} practice_set_ticks task_steps plan_day_progress`,
    (o) => o.do("question.resetPractice", { questionIds: [o.id("a3")] }),
    (o) => !o.links(0).some((q) => q.done) && o.do("stats.history", { questionId: o.id("a1") }).streak === 1,
    (o) => (o.answer("a3", "correct", 1, { day: TODAY }), o.answer("a1", "correct")),
  );
  does(
    "clear stats",
    `${answered} practice_set_ticks task_steps plan_day_progress mock_attempts mock_attempt_items`,
    (o) => o.do("stats.clear"),
    (o) => o.do("stats.summary", { today: TODAY }).totals.shown === 0,
    (o) => {
      o.answer("a3", "correct", 1, { day: TODAY });
      o.do("mock.submit", { attemptId: o.do("mock.start", { mockId: o.mock() }), times: {} });
    },
  );
  does(
    "bookmark a question",
    "question_bookmarks",
    (o) => o.do("bookmark.save", { id: o.id("a1"), note: " why " }),
    (o) => o.do("bookmark.list")[0].note === "why",
  );
  does(
    "remove a bookmark",
    "question_bookmarks",
    (o) => o.do("bookmark.remove", { id: o.id("a1") }),
    (o) => !o.do("bookmark.list").length,
    (o) => o.do("bookmark.save", { id: o.id("a1"), note: null }),
  );
  does(
    "choose when mistakes come back",
    "plan_day_revisits",
    (o) => o.do("mistakes.revisit", { dayId: o.dayId(0), on: day(7) }),
    (o) =>
      o.do("mistakes.log").days[0].questions.length === 1 &&
      o.do("mistakes.due", { today: day(6) }) === 0 &&
      o.do("mistakes.due", { today: day(7) }) === 1,
    (o) => o.answer("a3", "incorrect", 1, { day: TODAY }),
  );
  does(
    "bring a pile of mistakes back on another day",
    "question_revisits",
    (o) =>
      o.do("mistakes.bringBack", {
        dates: [
          { id: o.id("a3"), on: day(4) },
          { id: o.id("a1"), on: day(4) },
        ],
      }),
    (o) =>
      o.do("mistakes.due", { today: day(3) }) === 0 &&
      o.do("mistakes.due", { today: day(4) }) === 1 &&
      o
        .do("mistakes.sitting", { date: TODAY, since: Date.now(), ids: [o.id("a1"), o.id("a3")] })
        .items.map((x) => x.question.id)
        .join() === o.id("a3"),
    (o) => o.answer("a3", "incorrect", 1, { day: TODAY }),
  );
  does(
    "submit a practice with questions never opened",
    answered,
    (o) => o.do("question.record", { answers: [{ questionId: o.id("a2"), outcome: "skipped", timeMs: 0 }] }),
    (o) => {
      const { totals } = o.do("stats.summary", { today: TODAY });
      const item = o.do("question.topic", { questionId: o.id("a2") }).items[0];
      return (
        totals.skipped === 1 && totals.shown === 0 && totals.time_ms === 0 && !item.lastOutcome && item.visits === 0
      );
    },
  );
  does(
    "rate a topic",
    "topic_ratings",
    (o) => o.do("manage.rateTopic", { id: o.topic("Vectors"), rating: "know" }),
    (o) => o.do("dashboard.standing", { today: TODAY }).known === 1,
  );

  console.log("flows 1: mock tests");
  const attempt = (o: World, id: string) => o.do("mock.attempt", { attemptId: id });
  const start = (o: World) => o.do("mock.start", { mockId: o.mock() });
  const open = (o: World) => o.rows<{ id: string }>("SELECT id FROM mock_attempts")[0].id;
  does(
    "start a mock test",
    "mock_attempts mock_attempt_items",
    start,
    (o, id: string) => attempt(o, id).items.length === 6 && o.do("mock.open")?.id === id,
  );
  does(
    "answer inside a mock test",
    "mock_attempts mock_attempt_items",
    (o) =>
      o.do("mock.save", {
        attemptId: open(o),
        current: 1,
        items: [
          {
            questionId: o.id("m2"),
            response: { choice: [1, 0], typed: null },
            visited: true,
            marked: true,
            timeMs: 900,
          },
        ],
      }),
    (o) => {
      const i = attempt(o, open(o)).items.find((x) => x.item.question_id === o.id("m2"))!.item;
      return i.choice!.join() === "0,1" && i.marked && i.visited && i.time_ms === 900;
    },
    start,
  );
  does(
    "a warning for leaving full screen",
    "mock_attempts",
    (o) => o.do("mock.warn", { attemptId: open(o), times: {} }),
    (o) => attempt(o, open(o)).attempt!.warnings === 1,
    start,
  );
  does(
    "submit a mock test",
    `mock_attempts mock_attempt_items ${answered}`,
    (o) => o.do("mock.submit", { attemptId: open(o), times: {} }),
    (o) => o.do("mock.open") === null && o.do("dashboard.mocks").length === 1,
    start,
  );
  does(
    "quit a mock test",
    "mock_attempts",
    (o) => o.do("mock.end", { attemptId: open(o), status: "abandoned", times: {} }),
    (o) => o.do("mock.open") === null && !o.do("dashboard.mocks").length,
    start,
  );
  does(
    "build a short test",
    "items mocks mock_sections mock_items",
    (o) => o.do("mock.build", { kind: "topic", topicId: o.topic("Vectors") }),
    (o, id: string) =>
      o.n("SELECT count(*) FROM mock_items i JOIN mock_sections s ON s.id = i.section_id WHERE s.mock_id = ?", id) ===
        4 && o.do("manage.mocks").length === 1,
  );

  console.log("flows 1: the question bank");
  does(
    "add a question",
    `questions question_mcq question_tags tags`,
    (o) => o.do("manage.saveQuestion", { id: null, form: form(o, { tags: "fresh" }), target: null }),
    (o, r: { id: string }) => o.do("manage.question", { id: r.id })!.question.stem === "A question typed in",
  );
  does(
    "edit a question",
    "questions question_mcq question_tags tags",
    (o) =>
      o.do("manage.saveQuestion", {
        id: o.id("a1"),
        form: form(o, {
          text: "Question a1",
          options: ["x", "y", "z"],
          picked: [2],
          tags: "changed",
          topicId: o.topic("Matrices"),
        }),
        target: null,
      }),
    (o) => {
      const q = ofQuestion(o, "a1")!;
      return q.question.topic_id === o.topic("Matrices") && JSON.stringify(q.detail).includes('"correct":2');
    },
  );
  does(
    "add a question to a mock test",
    "questions question_mcq items mock_sections mock_items",
    (o) =>
      o.do("manage.saveQuestion", {
        id: null,
        form: form(o),
        target: { mockId: o.mock(), sectionId: null, newSection: "Extra" },
      }),
    (o) => o.do("manage.mock", { id: o.mock() })!.sections.length === 3,
  );
  does(
    "delete an unanswered question",
    `questions question_mcq question_tags mock_items ${STEPS}`,
    (o) => o.do("manage.removeQuestion", { id: o.id("a1") }),
    (o, r: { retired: boolean }) =>
      !r.retired && !o.rows("SELECT 1 FROM questions WHERE stem = 'Question a1'").length && o.links(-2).length === 1,
  );
  does(
    "delete an answered question: it is only hidden",
    `questions mock_items ${STEPS}`,
    (o) => o.do("manage.removeQuestion", { id: o.id("a1") }),
    (o, r: { retired: boolean }) => r.retired && o.do("stats.summary", { today: TODAY }).totals.correct === 1,
    (o) => o.answer("a1", "correct"),
  );
  does(
    "suspend a question",
    `question_suspensions ${STEPS} practice_set_ticks`,
    (o) => o.do("manage.suspendQuestion", { id: o.id("a3"), reason: "wrong" }),
    (o) => o.links(0).length === 3 && o.do("stats.summary", { today: TODAY }).totals.shown === 0,
    (o) => o.answer("a3", "correct", 1, { day: TODAY }),
  );
  does(
    "bring a suspended question back",
    `question_suspensions ${STEPS} practice_set_ticks`,
    (o) => o.do("manage.restoreQuestion", { id: o.id("a3") }),
    (o) => o.links(0)[0].id === o.id("a3") && o.links(0)[0].done,
    (o) => (
      o.answer("a3", "correct", 1, { day: TODAY }),
      o.do("manage.suspendQuestion", { id: o.id("a3"), reason: "wrong" })
    ),
  );
  const bank2 = {
    ...BANK,
    name: "Second",
    mocks: [],
    questions: [{ ...BANK.questions[0], id: "z1", text: "Question z1", topic: "Limits" }],
  };
  does(
    "import more questions",
    "items question_banks topics questions question_mcq question_tags",
    (o) => o.do("pack.import", { text: JSON.stringify(bank2), fileName: "2.json", fileHash: "two" }),
    (o) => o.do("manage.packs").length === 2 && !!ofQuestion(o, "z1"),
  );
  does(
    "change questions with JSON",
    "questions question_mcq question_suspensions question_bookmarks question_tags tags practice_sets practice_set_questions tasks task_steps plan_day_progress",
    (o) =>
      o.do("questionEdit.apply", {
        text: JSON.stringify({
          format: "orbit-question-edit",
          version: 1,
          questions: [
            { id: o.id("a4"), text: "Question a4, better", tags: ["edited"], bookmarked: true, bookmark_note: "look" },
            { id: o.id("c2"), suspended: "irrelevant" },
            { id: o.id("b2"), delete: true },
            {
              subject: "Algebra",
              topic: "Vectors",
              type: "mcq",
              difficulty: "easy",
              marks: 1,
              text: "Question n1",
              options: ["a", "b"],
              answer: "A",
            },
          ],
        }),
      }),
    (o, r: { ok: boolean }) =>
      r.ok &&
      !!ofQuestion(o, "n1") &&
      o.do("bookmark.list")[0].note === "look" &&
      o.links(1).length === 1 &&
      o.links(0).length === 3,
  );
  does(
    "rename a pack",
    "items",
    (o) => o.do("manage.renamePack", { id: o.do("manage.packs")[0].id, name: "Renamed" }),
    (o) => o.do("manage.packs")[0].name === "Renamed",
  );
  does(
    "remove a pack",
    `items question_banks questions mocks mock_sections mock_items question_tags ${DETAIL} ${DAY}`,
    (o) => o.do("manage.removePack", { id: o.do("manage.packs")[0].id }),
    (o) => !o.do("manage.packs").length && o.do("practice.counts") !== null && o.tasks(0).length === 3,
  );
  does(
    "empty the programming bank",
    "questions question_code",
    (o) => o.do("manage.emptyBank", { bank: "programming" }),
    (o) => ofQuestion(o, "c1") === null && ofQuestion(o, "c2") !== null,
  );
  does(
    "delete the whole bank",
    `items question_banks questions mocks mock_sections mock_items question_tags tags topics subjects topic_ratings ${answered} ${DETAIL} ${DAY} practice_set_ticks`,
    (o) => o.do("manage.deleteAll"),
    (o) => o.n("SELECT count(*) FROM questions") === 0 && o.tasks(0).length === 3,
    (o) => (
      o.answer("a3", "correct", 1, { day: TODAY }),
      o.do("manage.rateTopic", { id: o.topic("Vectors"), rating: "know" })
    ),
  );

  console.log("flows 1: subjects, topics and mock editing");
  does(
    "rename a subject",
    "subjects",
    (o) => o.do("manage.renameSubject", { id: o.subject("Algebra"), name: "Maths" }),
    (o) => !!o.subject("Maths"),
  );
  does(
    "add a topic in a new subject",
    "subjects topics",
    (o) => o.do("manage.addTopic", { subjectId: null, newSubject: "Logic", name: "Proofs" }),
    (o) => !!o.topic("Proofs"),
  );
  does(
    "rename a topic",
    "topics",
    (o) => o.do("manage.renameTopic", { id: o.topic("Vectors"), name: "Arrows" }),
    (o) => ofQuestion(o, "a1")!.question.topic_id === o.topic("Arrows"),
  );
  does(
    "delete an empty topic",
    "topics",
    (o) => o.do("manage.removeTopic", { id: o.topic("Empty") }),
    (o) => !o.rows("SELECT 1 FROM topics WHERE name = 'Empty'").length,
    (o) => o.do("manage.addTopic", { subjectId: o.subject("Algebra"), newSubject: "", name: "Empty" }),
  );
  const paper = (o: World) => o.do("manage.mock", { id: o.mock() })!;
  const shape = (o: World) =>
    paper(o)
      .sections.map(
        (s) =>
          `${s.name}:${o
            .rows<{ stem: string }>(
              "SELECT q.stem FROM mock_items i JOIN questions q ON q.id = i.question_id WHERE i.section_id = ? ORDER BY i.position",
              s.id,
            )
            .map((x) => x.stem.slice(9))
            .join("")}`,
      )
      .join(" ");
  does(
    "add a mock test",
    "items mocks",
    (o) => o.do("manage.addMock", { name: "Paper 2", minutes: "30" }),
    (o) => o.do("manage.mocks").length === 2,
  );
  does(
    "edit a mock test",
    "items mocks",
    (o) =>
      o.do("manage.saveMock", { id: o.mock(), name: "Renamed", minutes: "90", instructions: "", fullScreen: false }),
    (o) => o.do("mock.audit", { mockId: o.mock("Renamed") }).mock!.minutes === 90,
  );
  does(
    "move a mock test up",
    "items",
    (o) => o.do("manage.moveMock", { id: o.mock("Paper 2"), dir: -1 }),
    (o) =>
      o
        .do("manage.mocks")
        .map((m) => m.name)
        .join() === "Paper 2,Paper 1",
    (o) => o.do("manage.addMock", { name: "Paper 2", minutes: "30" }),
  );
  does(
    "delete a mock test",
    "items mocks mock_sections mock_items questions question_mcq question_msq question_nat question_code",
    (o) => o.do("manage.removeMock", { id: o.mock() }),
    (o) =>
      !o.do("manage.mocks").length &&
      !!ofQuestion(o, "a1") &&
      !o.rows("SELECT 1 FROM questions WHERE pool = 'mock'").length,
  );
  does(
    "add a section",
    "items mock_sections",
    (o) => o.do("manage.addSection", { mockId: o.mock(), name: "Third" }),
    (o) => shape(o) === "Maths:m1m2a1 Coding:m3m4m5 Third:",
  );
  does(
    "rename a section",
    "items mock_sections",
    (o) => o.do("manage.renameSection", { id: paper(o).sections[0].id, name: "Numbers" }),
    (o) => paper(o).sections[0].name === "Numbers",
  );
  does(
    "move a section",
    "items mock_sections",
    (o) => o.do("manage.moveSection", { id: paper(o).sections[0].id, dir: 1 }),
    (o) => shape(o) === "Coding:m3m4m5 Maths:m1m2a1",
  );
  does(
    "delete a section",
    "items mock_sections mock_items questions question_mcq question_msq",
    (o) => o.do("manage.removeSection", { id: paper(o).sections[0].id }),
    (o) => shape(o) === "Coding:m3m4m5" && !!ofQuestion(o, "a1"),
  );
  does(
    "move a question in a section",
    "items mock_items",
    (o) => o.do("manage.moveItem", { sectionId: paper(o).sections[0].id, questionId: o.id("a1"), dir: -1 }),
    (o) => shape(o).startsWith("Maths:m1a1m2"),
  );
  does(
    "take a question out of a section",
    "items mock_items",
    (o) => o.do("manage.removeItem", { sectionId: paper(o).sections[0].id, questionId: o.id("a1") }),
    (o) => shape(o).startsWith("Maths:m1m2 ") && !!ofQuestion(o, "a1"),
  );
  does(
    "change a mock test with JSON",
    "items mocks questions question_mcq mock_items mock_sections question_code",
    (o) =>
      o.do("mockEdit.apply", {
        leftover: "delete",
        text: JSON.stringify({
          format: "orbit-mock-edit",
          version: 1,
          mocks: [
            {
              id: o.mock(),
              minutes: 45,
              sections: [
                { name: "Only", questions: [o.id("m4"), "new-1", o.id("a1"), o.id("m1"), o.id("m2"), o.id("m3")] },
              ],
            },
          ],
          questions: [{ id: o.id("m4"), text: "Question m4, better" }],
          new_questions: [
            {
              id: "new-1",
              subject: "Algebra",
              topic: "Vectors",
              type: "mcq",
              difficulty: "easy",
              marks: 1,
              text: "Question n9",
              options: ["a", "b"],
              answer: "A",
            },
          ],
        }),
      }),
    (o, r: { ok: boolean }) =>
      r.ok && paper(o).sections.length === 1 && o.do("mock.audit", { mockId: o.mock() }).items.length === 6,
  );

  console.log("flows 1: pictures, backups and starting over");
  const pic = { hash: `h${"a1".repeat(16)}`, bytes: new Uint8Array([1, 2, 3]), mime: "image/png" };
  does(
    "add a picture",
    "files",
    (o) => o.do("image.add", pic),
    (o) => o.do("image.get", { hash: pic.hash })!.bytes.length === 3,
  );
  does(
    "sweep an unused picture",
    "files",
    (o) => (wait(40 * 86_400_000), o.do("image.sweep", {})),
    (o) => o.do("image.get", { hash: pic.hash }) === null,
    (o) => o.do("image.add", pic),
  );
  does(
    "import progress.json over another Orbit",
    "settings",
    (o) => o.do("backup.import", { text: (o as World & { file: string }).file }),
    (o) => o.do("settings.all").name === "",
    (o) => {
      const f = o.progress();
      Object.assign(o, { file: f });
      o.do("backup.import", { text: f });
      o.do("settings.set", { key: "name", value: "Someone else" });
    },
  );
  does(
    "start fresh",
    `items question_banks questions mocks mock_sections mock_items question_tags tags topics subjects plans milestones day_routines settings plan_days plan_day_kinds ${DETAIL} ${DAY}`,
    (o) => o.do("app.startFresh"),
    (o) => o.n("SELECT count(*) FROM items") === 0 && !o.do("setup.status").hasPlan,
    (o) => o.do("settings.set", { key: "name", value: "Asha" }),
  );
  {
    const o = fresh();
    o.do("plan.saveDetails", { name: "Changed", description: "" });
    const now = snapshot(o);
    ok(
      o.do("restore.clear") > 0 && !o.do("restore.list").points.length && !changed(now, snapshot(o)).length,
      "delete all restore points: the data stays",
    );
  }

  console.log("flows 1: what Orbit refuses changes nothing");
  const f = (o: World, tasks: { id: string | null; body: string }[] = []) => ({
    title: "T",
    kind: "study" as const,
    hours: "",
    note: "",
    tasks,
    questions: [],
  });
  refuses("editing a past day", (o) => o.do("plan.saveDay", { ...clockNow, dayId: o.dayId(-1), form: f(o) }));
  refuses("editing today after it locks", (o) =>
    o.do("plan.saveDay", { today: TODAY, hour: 9, dayId: o.dayId(0), form: f(o) }),
  );
  refuses("a day without a title", (o) =>
    o.do("plan.saveDay", { ...clockNow, dayId: o.dayId(0), form: { ...f(o), title: " " } }),
  );
  refuses("a day of 25 hours", (o) =>
    o.do("plan.saveDay", { ...clockNow, dayId: o.dayId(0), form: { ...f(o), hours: "25" } }),
  );
  refuses("saving another day's task", (o) =>
    o.do("plan.saveDay", { ...clockNow, dayId: o.dayId(0), form: f(o, [{ id: o.tasks(1)[0].id, body: "x" }]) }),
  );
  refuses("deleting a past day", (o) => o.do("plan.deleteDay", { ...clockNow, dayId: o.dayId(-1) }));
  refuses("adding a day the plan has", (o) => o.do("plan.addDay", { date: TODAY }));
  refuses("adding a day outside the plan", (o) => o.do("plan.addDay", { date: day(99) }));
  refuses("a plan without a name", (o) => o.do("plan.saveDetails", { name: " ", description: "" }));
  refuses("unlinking a past day", (o) => o.do("plan.unlinkDay", { ...clockNow, dayId: o.dayId(-1) }));
  refuses("a plan file that isn't one", (o) => o.do("plan.import", { text: "{}" }));
  refuses("links from an answer that isn't JSON", (o) =>
    o.do("plan.applyLinks", { ...clockNow, text: "sorry, I can't" }),
  );
  refuses("a plan edit that isn't JSON", (o) => o.do("plan.applyPatch", { ...clockNow, text: "nope" }));
  refuses("a milestone without a date", (o) => o.do("milestone.add", { form: { name: "x", date: null, note: "" } }));
  refuses("a routine that isn't one", (o) => o.do("routine.save", { text: "[]", date: TODAY }));
  refuses("ticking a step that isn't there", (o) => o.do("routine.tick", { date: TODAY, step: "learn:9", done: true }));
  refuses("an old routine edit", (o) =>
    o.do("routine.applyEdit", {
      date: TODAY,
      text: JSON.stringify({ format: "orbit-routine-edit", version: 1, date: TODAY, saved_at: 5, title: "x" }),
    }),
  );
  refuses("a setting that doesn't exist", (o) => o.do("settings.set", { key: "nope", value: "1" }));
  refuses("a wrong value among several settings", (o) =>
    o.do("settings.setMany", { values: { name: "A", lock_hour: "99" } }),
  );
  refuses("an answer to a question that is gone", (o) =>
    o.do("question.record", { answers: [{ questionId: "q_gone", outcome: "correct", timeMs: 1 }] }),
  );
  refuses(
    "an answer to a suspended question",
    (o) => o.answer("a1", "correct"),
    (o) => o.do("manage.suspendQuestion", { id: o.id("a1"), reason: "other" }),
  );
  refuses("a second test while one is open", (o) => o.do("mock.start", { mockId: o.mock() }), start);
  refuses(
    "answering after submitting",
    (o) => o.do("mock.save", { attemptId: open(o), items: [{ questionId: o.id("m1"), visited: true }] }),
    (o) => o.do("mock.submit", { attemptId: start(o), times: {} }),
  );
  refuses("mistakes coming back on something that isn't a date", (o) =>
    o.do("mistakes.bringBack", { dates: [{ id: o.id("a1"), on: "soon" }] }),
  );
  refuses("mistakes coming back before their day", (o) => o.do("mistakes.revisit", { dayId: o.dayId(0), on: TODAY }));
  refuses("an empty question", (o) =>
    o.do("manage.saveQuestion", { id: null, form: emptyForm(o.topic("Vectors")), target: null }),
  );
  refuses(
    "the same question twice",
    (o) => o.do("manage.saveQuestion", { id: null, form: form(o), target: null }),
    (o) => o.do("manage.saveQuestion", { id: null, form: form(o), target: null }),
  );
  refuses("changing a question's type", (o) =>
    o.do("manage.saveQuestion", { id: o.id("a3"), form: form(o), target: null }),
  );
  refuses("a repeat of itself", (o) =>
    o.do("manage.suspendQuestion", { id: o.id("a1"), reason: "duplicate", of: o.id("a1") }),
  );
  refuses("a bookmark note of 1,001 characters", (o) =>
    o.do("bookmark.save", { id: o.id("a1"), note: "x".repeat(1001) }),
  );
  refuses("the same file twice", (o) =>
    o.do("pack.import", { text: JSON.stringify(BANK), fileName: "again.json", fileHash: "bank" }),
  );
  refuses("a question file that isn't one", (o) => o.do("pack.import", { text: "[]", fileName: null, fileHash: null }));
  refuses("a question edit of an unknown id", (o) =>
    o.do("questionEdit.apply", {
      text: JSON.stringify({ format: "orbit-question-edit", version: 1, questions: [{ id: "q_gone", text: "x" }] }),
    }),
  );
  refuses("a mock edit of an unknown mock", (o) =>
    o.do("mockEdit.apply", {
      text: JSON.stringify({ format: "orbit-mock-edit", version: 1, mocks: [{ id: "mk_gone", minutes: 5 }] }),
    }),
  );
  refuses("deleting a topic in use", (o) => o.do("manage.removeTopic", { id: o.topic("Vectors") }));
  refuses("two subjects with one name", (o) =>
    o.do("manage.renameSubject", { id: o.subject("Algebra"), name: "coding" }),
  );
  refuses("two topics with one name", (o) => o.do("manage.renameTopic", { id: o.topic("Vectors"), name: "matrices" }));
  refuses("a mock test of 0 minutes", (o) => o.do("manage.addMock", { name: "x", minutes: "0" }));
  refuses("a mock shorter than its section", (o) =>
    o.do("manage.saveMock", { id: o.mock(), name: "x", minutes: "10", instructions: "", fullScreen: true }),
  );
  refuses("two sections with one name", (o) => o.do("manage.addSection", { mockId: o.mock(), name: "maths" }));
  refuses("a text file as a picture", (o) =>
    o.do("image.add", { hash: `h${"0".repeat(32)}`, bytes: new Uint8Array([1]), mime: "text/plain" }),
  );
  refuses("a progress.json that is cut off", (o) => o.do("backup.import", { text: o.progress().slice(0, -20) }));
  refuses("a restore point that is gone", (o) => o.do("restore.rollback", { id: 999 }));

  const DEV = /^dev\./; // the developer pages' samples (scripts/checks/db.ts)
  const never = Object.entries(QUERIES)
    .filter(([n, d]) => d.kind === "write" && !DEV.test(n) && !seen.has(n))
    .map(([n]) => n);
  ok(!never.length, `every action the app can do is in this group${never.length ? `; not: ${never.join(", ")}` : ""}`);
});
