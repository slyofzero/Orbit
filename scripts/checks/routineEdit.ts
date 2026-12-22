// check.ts section: changing part of a saved day routine with JSON (lib/routineEdit.ts, lib/prompts/routineEditPrompt.ts,
// routine.checkEdit / applyEdit / undoEdit in lib/db/queries/routine.ts, docs/PLANS.md §5f). Run: bun run check
import { QUERIES } from "@/lib/db/queries";
import type { RoutineData } from "@/lib/db/queries/routine";
import { promptFiles } from "@/lib/export/prompts";
import { PROMPT_LIMIT } from "@/lib/planLinks";
import { exampleRoutineEdit, routineEditPrompt } from "@/lib/prompts/routineEditPrompt";
import { exampleRoutine, type RoutinePromptInput } from "@/lib/prompts/routinePrompt";
import { applyRoutineEdit, routineEditFile, type RoutineEditScope } from "@/lib/routineEdit";
import { parseRoutineFile, type Routine } from "@/lib/routineFile";
import { bunSql, freshDb, ok, seed } from "@/scripts/checks/helpers";

const D = "2026-12-14";
const AT = 1000;
const step = (title: string, extra: object = {}) => ({ title, how: `Do ${title}.`, ...extra });
const FILE = {
  format: "orbit-routine",
  version: 1,
  title: "A day",
  intro: "Hello",
  quests: [
    {
      id: "a",
      title: "Quest A",
      about: "About A",
      steps: [step("Learn", { minutes: 20, points: ["one"] }), step("Practise"), step("Talk")],
    },
    { id: "b", title: "Quest B", steps: [step("Do")] },
  ],
  schedule: [
    { start: "09:00", end: "09:20", quest: "a", step: 1 },
    { start: "09:20", end: "09:30", kind: "break", title: "Rest" },
    { start: "09:30", end: "10:00", quest: "a", step: 2 },
    { start: "10:00", end: "10:10", quest: "a", step: 3 },
    { start: "10:10", end: "11:00", quest: "b", step: 1 },
  ],
};
const base = parseRoutineFile(FILE).routine!;
const edit = (body: object) => ({ format: "orbit-routine-edit", version: 1, date: D, saved_at: AT, ...body });
const tryEdit = (body: object, done: string[] = [], r: Routine = base) =>
  applyRoutineEdit(edit(body), r, { date: D, savedAt: AT, done });
const good = (body: object, done: string[] = []) => {
  const r = tryEdit(body, done);
  if (!r.ok) throw new Error(r.errors.join(" "));
  return r.result;
};
const refusedWith = (body: object, part: string) => {
  const r = tryEdit(body);
  return !r.ok && r.errors.some((e) => e.includes(part));
};
const titles = (r: Routine, q = 0) => r.quests[q].steps.map((s) => s.title).join();
const work = (r: Routine) =>
  r.schedule
    .filter((s) => s.quest)
    .map((s) => `${s.quest}:${s.step}`)
    .join();
const tick = (r: { ticks: { from: string; to: string }[] }, from: string) => r.ticks.find((t) => t.from === from)?.to;

console.log("routine edit: the file");
{
  const scopes: RoutineEditScope[] = [
    { kind: "all" },
    { kind: "timeline" },
    { kind: "quest", quest: "a" },
    { kind: "step", quest: "a", step: 1 },
  ];
  ok(
    scopes.every((s) => {
      const r = applyRoutineEdit(JSON.stringify(routineEditFile(base, D, AT, s)), base, { date: D, savedAt: AT });
      return r.ok && r.result.summary.nothing && JSON.stringify(r.result.routine) === JSON.stringify(base);
    }),
    "every part downloaded and handed back untouched changes nothing",
  );

  const one = good({ quests: [{ id: "a", steps: [{ was: 1 }, { was: 2, how: "New way" }, { was: 3 }] }] });
  ok(
    one.routine.quests[0].steps[1].how === "New way" &&
      one.routine.quests[0].steps[0].points[0] === "one" &&
      JSON.stringify({ ...one.routine, quests: 0 }) === JSON.stringify({ ...base, quests: 0 }) &&
      JSON.stringify(one.routine.quests[1]) === JSON.stringify(base.quests[1]) &&
      one.summary.quests[0].changes.join() === "step 2 **Practise**: how to tackle it",
    "one field of one step changes; everything left out stays",
  );
  const cleared = good({
    intro: null,
    quests: [{ id: "a", about: null, steps: [{ was: 1, points: [], minutes: null }, { was: 2 }, { was: 3 }] }],
  });
  ok(
    cleared.routine.intro === null &&
      cleared.routine.quests[0].about === null &&
      cleared.routine.quests[0].steps[0].points.length === 0 &&
      cleared.routine.quests[0].steps[0].minutes === null,
    "null or [] clears a field",
  );

  const ins = good({ quests: [{ id: "a", steps: [step("Warm up"), { was: 1 }, { was: 2 }, { was: 3 }] }] });
  ok(
    titles(ins.routine) === "Warm up,Learn,Practise,Talk" &&
      tick(ins, "a:0") === "a:1" &&
      tick(ins, "a:2") === "a:3" &&
      tick(ins, "b:0") === "b:0" &&
      work(ins.routine) === "a:1,a:2,a:3,b:0" &&
      ins.summary.timeline === null,
    "a step added in front: ticks and time slots move with their steps",
  );
  const del = good({ quests: [{ id: "a", steps: [{ was: 3 }, { was: 2 }] }] }, ["a:0", "a:2"]);
  ok(
    titles(del.routine) === "Talk,Practise" &&
      tick(del, "a:0") === undefined &&
      tick(del, "a:2") === "a:0" &&
      work(del.routine) === "a:1,a:0,b:0" &&
      del.summary.ticksLost === 1 &&
      del.summary.quests[0].changes.join() === "steps in a new order,takes out step **Learn**" &&
      del.warnings.some((w) => w.includes("1 time slot of steps that are taken out goes too")),
    "steps reordered and one taken out: its tick and slot go, the others follow",
  );
  const byTitle = good({ quests: [{ id: "a", steps: [step("New"), { title: "Practise" }, { title: "Learn" }] }] });
  ok(
    tick(byTitle, "a:1") === "a:1" && tick(byTitle, "a:0") === "a:2" && tick(byTitle, "a:2") === undefined,
    'a list with no "was" at all: steps are matched by title',
  );

  const added = good({ quests: [{ id: "c", position: 2, title: "Quest C", steps: [step("Go")] }] });
  ok(
    added.routine.quests.map((q) => q.id).join() === "a,c,b" && added.summary.quests[0].state === "added",
    "a new quest goes in at its position",
  );
  ok(
    good({ quests: [{ id: "c", title: "C", steps: [step("Go")] }] })
      .routine.quests.map((q) => q.id)
      .join() === "a,b,c",
    "…or last without one",
  );
  const order = good({ quests: [{ id: "b", position: 1 }] });
  ok(
    order.routine.quests.map((q) => q.id).join() === "b,a" &&
      order.summary.day.join() === "quests in a new order" &&
      !order.summary.quests.length,
    "a quest moves by position",
  );
  ok(
    good({ quests: [{ id: "b" }, { id: "a" }] })
      .routine.quests.map((q) => q.id)
      .join() === "b,a",
    "a file that lists every quest sets their order",
  );
  const gone = good({ quests: [{ id: "a", delete: true }] }, ["a:1", "b:0"]);
  ok(
    gone.routine.quests.map((q) => q.id).join() === "b" &&
      work(gone.routine) === "b:0" &&
      gone.summary.ticksLost === 1 &&
      gone.summary.quests[0].state === "removed",
    "a quest is deleted with its slots and ticks",
  );

  const slots = good({ schedule: [{ start: "10:00", end: "10:30", quest: "a", step: 2 }] });
  ok(slots.routine.schedule.length === 1 && slots.summary.timeline?.before === 5, "a timeline given is the whole one");
  const stale = good({
    schedule: FILE.schedule,
    quests: [{ id: "a", steps: [step("Warm up"), { was: 1 }, { was: 2 }, { was: 3 }] }],
  });
  ok(
    work(stale.routine) === "a:1,a:2,a:3,b:0",
    "a timeline handed back untouched still follows its steps, not the old numbers",
  );

  ok(refusedWith({ date: "2026-12-15" }, "made for"), "an edit of another day is refused");
  ok(refusedWith({ saved_at: 999, title: "x" }, "has changed since"), "an edit of an older version is refused");
  ok(refusedWith({ format: "orbit-routine" }, "Plan again"), "a whole routine points at Plan again");
  ok(refusedWith({ format: "orbit-plan" }, '"format" must be'), "another format is refused");
  ok(refusedWith({ quests: [{ id: "zz", about: "x" }] }, "isn't in the routine"), "a mistyped quest id is refused");
  ok(refusedWith({ quests: [{ id: "zz", delete: true }] }, "isn't in the routine"), "…when deleting too");
  ok(refusedWith({ quests: [{ id: "a" }, { id: "a" }] }, "twice"), "a quest is listed once");
  ok(refusedWith({ quests: [{ id: "a", steps: [{ was: 9 }] }] }, "from 1 to 3"), '"was" must be a step there now');
  ok(refusedWith({ quests: [{ id: "a", steps: [{ was: 1 }, { was: 1 }] }] }, "used twice"), '"was" is used once');
  ok(refusedWith({ quests: [{ id: "a", steps: [] }] }, "no steps"), "a quest can't lose all its steps");
  ok(
    refusedWith({ quests: [{ id: "a", steps: [{ was: 1 }, { title: "Bare" }] }] }, '"how" is missing'),
    "a new step follows the routine's own rules",
  );
  ok(
    refusedWith(
      {
        quests: [
          { id: "a", delete: true },
          { id: "b", delete: true },
        ],
      },
      "no quests",
    ),
    "the last quest can't go",
  );
}

const input = (current: Routine | null): RoutinePromptInput => ({
  date: D,
  today: D,
  now: "13:05",
  dayEnd: 3,
  day: { title: "T", kind: "study", hours: 3, note: null, tasks: [{ text: "Read chapter 2", done: false }] },
  plan: null,
  recent: [],
  questions: [
    {
      id: "q_77",
      subject: "S",
      topic: "T",
      type: "nat",
      difficulty: "easy",
      marks: 1,
      text: "What is 2 + 2?",
      options: [],
      picture: false,
      result: null,
    },
  ],
  mistakes: [],
  upcoming: [],
  current,
  savedAt: current ? AT : null,
  style: "Short videos.",
});

console.log("routine edit: the prompt");
{
  const p = routineEditPrompt(input(base), { kind: "step", quest: "a", step: 1 });
  const carried = /format\)[^\n]*\n```json\n([\s\S]*?)\n```/.exec(p)?.[1] ?? "";
  ok(
    JSON.stringify(JSON.parse(carried)) ===
      JSON.stringify(routineEditFile(base, D, AT, { kind: "step", quest: "a", step: 1 })),
    "it carries the picked part",
  );
  ok(
    p.includes('Quest 2: "b" · Quest B') &&
      p.includes('09:30-10:00 "a" step 2') &&
      p.includes("What is 2 + 2?") &&
      p.includes("Read chapter 2") &&
      p.includes("Short videos.") &&
      p.includes('"saved_at": 1000'),
    "…and all it needs: the outline, timeline, questions, tasks, study style, version",
  );
  const example = /An example of the shape[^\n]*\n```json\n([\s\S]*?)\n```/.exec(p)?.[1] ?? "";
  const r = applyRoutineEdit(example, parseRoutineFile(exampleRoutine(D)).routine!, { date: D, savedAt: AT });
  ok(
    r.ok &&
      JSON.stringify(JSON.parse(example)) === JSON.stringify(exampleRoutineEdit(D, AT)) &&
      r.result.routine.quests.map((q) => q.id).join() === "eigen,recap,report" &&
      titles(r.result.routine) === "Learn,Worked example,Practise,Explain it out loud" &&
      r.result.routine.quests[0].steps[2].minutes === 35,
    "its example passes and does what the prompt says",
  );
  ok(!/\bGATE\b/.test(p), "nothing in it is about one exam");
  ok(routineEditPrompt(input(null), { kind: "all" }) === "", "no routine, no prompt");
  const x = input(base);
  x.questions = Array.from({ length: 300 }, (_, i) => ({ ...x.questions[0], id: `q_${i}`, text: "x".repeat(2000) }));
  const huge = routineEditPrompt(x, { kind: "all" });
  ok(huge.length <= PROMPT_LIMIT && huge.includes("q_299"), "too long: texts are shortened, no question is dropped");
  const files = (c: Routine | null) =>
    promptFiles({ today: D, patch: null, link: null, routine: input(c), mockEdit: null }).files;
  ok(
    "prompts/routine-edit.md" in files(base) && !("prompts/routine-edit.md" in files(null)),
    "the export zip has it when today has a routine",
  );
}

console.log("routine edit: storage");
{
  const db = freshDb();
  const s = bunSql(db);
  seed(db, 4);
  const Q = QUERIES;
  const get = () => Q["routine.get"].run(s, { date: D }) as RoutineData;
  ok(!Q["routine.applyEdit"].run(s, { text: "{}", date: D }).ok, "a day with no routine has nothing to edit");
  Q["routine.save"].run(s, { text: JSON.stringify(FILE), date: D });
  for (const k of ["a:0", "a:1", "b:0"]) Q["routine.tick"].run(s, { date: D, step: k, done: true });
  const before = JSON.stringify(get());
  const v = get().savedAt;
  ok(Q["routine.promptData"].run(s, { date: D }).savedAt === v, "the prompt's data names the saved version");
  const text = JSON.stringify({
    ...edit({
      quests: [{ id: "a", steps: [step("Warm up", { questions: ["q_1", "q_nope"] }), { was: 2 }, { was: 3 }] }],
    }),
    saved_at: v,
  });
  const c = Q["routine.checkEdit"].run(s, { text, date: D });
  ok(
    c.ok && c.summary.ticksLost === 1 && c.warnings.some((w) => w.includes("1 question id isn't")),
    "check: ticks lost and unknown question ids are said",
  );
  ok(JSON.stringify(get()) === before, "check saves nothing");
  const r = Q["routine.applyEdit"].run(s, { text, date: D });
  ok(
    r.ok && get().done.join() === "a:1,b:0" && titles(get().routine) === "Warm up,Practise,Talk" && get().savedAt > v,
    "apply: the taken out step's tick goes, the rest stay on their steps, and it is a new version",
  );
  ok(!Q["routine.applyEdit"].run(s, { text, date: D }).ok, "the same edit can't be applied twice");
  if (r.ok) {
    ok(Q["routine.undoEdit"].run(s, { previous: r.previous, savedAt: r.savedAt }), "undo");
    ok(JSON.stringify(get()) === before, "…puts the routine, its version and its ticks back");
    ok(
      !Q["routine.undoEdit"].run(s, { previous: r.previous, savedAt: r.savedAt }),
      "undo leaves a newer routine alone",
    );
  }
  // ticks that swap places don't overwrite each other
  Q["routine.tick"].run(s, { date: D, step: "b:0", done: false });
  Q["routine.applyEdit"].run(s, {
    text: JSON.stringify({
      ...edit({ quests: [{ id: "a", steps: [{ was: 3 }, { was: 2 }, { was: 1 }] }] }),
      saved_at: v,
    }),
    date: D,
  });
  ok(
    get().done.join() === "a:1,a:2" && titles(get().routine) === "Talk,Practise,Learn",
    "ticks follow a reversed quest",
  );
}
