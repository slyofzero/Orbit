// check.ts section: planFile. Run: bun run check
import { parseDayPatch } from "@/lib/planEdit";
import { examplePatch, patchPrompt } from "@/lib/prompts/patchPrompt";
import { parsePlanFile, planSummary, planToFile } from "@/lib/planFile";
import { examplePlan, planPrompt } from "@/lib/prompts/planPrompt";
import { QUERIES, type QueryDef } from "@/lib/db/queries";
import { transaction } from "@/lib/db/sql";
import { ok, freshDb, bunSql, seed } from "@/scripts/checks/helpers";

console.log("plan file (lib/planFile.ts) and its AI prompt");
{
  const base = { format: "orbit-plan", version: 1, name: "P" };
  const parse = (o: unknown) => parsePlanFile(typeof o === "string" ? o : JSON.stringify(o));
  const r1 = parse({
    ...base,
    milestones: [{ name: "Exam", date: "2026-12-10" }],
    days: [
      { from: "2026-11-30", to: "2026-12-06", weekdays: ["mon", "wed"], title: "Range", tasks: ["a", "b"] },
      { date: "2026-12-02", title: "Single wins", kind: "exam", hours: 1.5 },
      { from: "2026-12-07", to: "2026-12-08", title: "Later range", questions: ["q1", "q1", "q2"] },
    ],
  });
  ok(r1.plan !== null && r1.errors.length === 0, "a valid file is accepted");
  ok(
    JSON.stringify(r1.plan!.days.map((d) => d.date)) === '["2026-11-30","2026-12-02","2026-12-07","2026-12-08"]',
    "ranges expand, weekdays filter (mon, wed)",
  );
  ok(
    r1.plan!.days[1].title === "Single wins" && r1.plan!.days[1].kind === "exam" && r1.plan!.days[1].hours === 1.5,
    "a single date beats a range",
  );
  ok(
    r1.plan!.starts_on === "2026-11-30" && r1.plan!.ends_on === "2026-12-08",
    "plan dates default to the first / last day",
  );
  ok(
    JSON.stringify(r1.plan!.days[2].questions) === '["q1","q2"]' && r1.plan!.days[0].kind === "study",
    "question ids deduped; kind defaults to study",
  );
  const bad = parse({
    format: "something-else",
    days: [
      { date: "2026-02-30", title: "x" },
      { from: "2026-12-05", to: "2026-12-01", title: "x" },
      { date: "2026-12-01" },
      { date: "2026-12-01", title: "x", kind: "party" },
      { from: "2026-12-01", to: "2026-12-03", weekdays: ["funday"], title: "x" },
      { date: "2026-12-04", weekdays: ["mon"], title: "x" },
      { date: "2026-12-05", title: "x", tasks: Array(21).fill("t") },
    ],
  });
  ok(bad.plan === null && bad.errors.length >= 8, "a bad file is refused with one message per problem");
  ok(
    bad.errors.some((e) => e.includes('"name"')) &&
      bad.errors.some((e) => e.includes("2026-02-30")) &&
      bad.errors.some((e) => e.includes("party")),
    "…messages name the field and the value",
  );
  ok(
    parse({
      ...base,
      days: [
        { date: "2026-12-01", title: "a" },
        { date: "2026-12-01", title: "b" },
      ],
    }).errors.some((e) => e.includes("already planned")),
    "the same single date twice is refused",
  );
  ok(
    parse({ ...base, starts_on: "2026-12-05", days: [{ date: "2026-12-01", title: "a" }] }).errors.some((e) =>
      e.includes("outside"),
    ),
    "a day outside starts_on…ends_on is refused",
  );
  ok(
    parse("not json").errors[0].includes("valid JSON") && parse("[1]").plan === null,
    "not JSON / not an object is refused",
  );
  const fenced = "```json\n" + JSON.stringify({ ...base, days: [{ date: "2026-12-01", title: "a" }] }) + "\n```";
  ok(parse(fenced).plan !== null, "a file wrapped in ``` fences (as AI chats reply) is read");
  // JSON source with a correct "\\frac" and a broken single "\frac" (JSON reads that as a form feed + "rac")
  const broken = parse(
    '{"format":"orbit-plan","name":"P","days":[{"date":"2026-12-01","title":"ok $\\\\frac{a}{b}$, broken $\\frac{1}{2}$"}]}',
  );
  ok(
    broken.plan!.days[0].title === "ok $\\frac{a}{b}$, broken $\\frac{1}{2}$" &&
      broken.warnings.some((w) => w.includes("backslash")),
    "JSON-broken LaTeX backslashes are repaired, with a warning",
  );
  ok(
    parse({ name: "P", days: [{ date: "2026-12-01", title: "a" }] }).warnings.some((w) => w.includes('"format"')),
    "a missing format is only a warning",
  );
  const today = "2026-11-20";
  const ex = parsePlanFile(JSON.stringify(examplePlan(today)));
  ok(
    ex.plan !== null && ex.errors.length === 0 && ex.warnings.length === 0,
    "the prompt's example passes the importer with no warnings",
  );
  const prompt = planPrompt(today);
  ok(
    prompt.includes(JSON.stringify(examplePlan(today), null, 2)) && prompt.includes(today),
    "the prompt contains the example and today's date",
  );
  ok(!/\b(GATE|JEE|NEET|UPSC|SAT|GRE)\b/.test(prompt), "the prompt names no particular exam");
  const s = planSummary(ex.plan!);
  ok(s.milestones === 2 && s.days > 15 && s.tasks > 30, "planSummary counts days, tasks and milestones");

  // the import query, against the real schema
  const d = freshDb();
  const s2 = bunSql(d);
  const imp = (text: string) =>
    transaction(s2, () => (QUERIES["plan.import"] as unknown as QueryDef<unknown, unknown>).run(s2, { text })) as {
      ok: boolean;
      days?: number;
      tasks?: number;
      links?: number;
      warnings: string[];
      errors?: string[];
    };
  const before = (d.query("SELECT count(*) AS n FROM plans").get() as { n: number }).n;
  const no = imp(JSON.stringify({ format: "orbit-plan", days: [] }));
  ok(
    !no.ok && (d.query("SELECT count(*) AS n FROM plans").get() as { n: number }).n === before,
    "plan.import: a refused file writes nothing",
  );
  const yes = imp(JSON.stringify(examplePlan(today)));
  const rows = (t: string) => (d.query(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n;
  ok(
    yes.ok &&
      rows("plans") === 1 &&
      rows("plan_days") === yes.days &&
      rows("plan_tasks") === yes.tasks &&
      rows("milestones") === 2,
    "plan.import: plan, days, tasks and milestones are written",
  );
  ok(rows("plan_day_progress") === yes.days, "…and day progress is set up by the triggers");
  const linked = imp(
    JSON.stringify({
      format: "orbit-plan",
      name: "Links",
      days: [{ date: "2026-12-01", title: "x", questions: ["nope"] }],
    }),
  );
  ok(
    linked.ok && linked.links === 0 && linked.warnings.some((w) => w.includes("aren't in your question bank")),
    "plan.import: unknown question ids are skipped with a warning",
  );
  ok(
    (d.query("SELECT count(*) AS n FROM plans WHERE is_active = 1").get() as { n: number }).n === 1,
    "plan.import: the new plan is the only active one",
  );
  ok(d.query("PRAGMA foreign_key_check").all().length === 0, "plan.import: no foreign key violations");
}

console.log("plan.applyPatch (Edit plan: update days from JSON)");
{
  const d = freshDb();
  const s = bunSql(d);
  const q = (name: string, p: unknown) =>
    transaction(s, () => (QUERIES[name as "plan.import"] as unknown as QueryDef<unknown, unknown>).run(s, p)) as {
      ok?: boolean;
      errors?: string[];
      warnings?: string[];
      updated?: number;
      added?: number;
    };
  const base = { format: "orbit-plan", name: "Keep me", milestones: [{ name: "Exam", date: "2026-12-30" }] };
  q("plan.import", {
    text: JSON.stringify({
      ...base,
      starts_on: "2026-11-20",
      ends_on: "2026-12-31",
      days: [
        { date: "2026-12-01", title: "One", tasks: ["a", "b"] },
        { date: "2026-12-02", title: "Two", tasks: ["c"] },
        { date: "2026-12-03", title: "Three", tasks: ["d"] },
      ],
    }),
  });
  d.exec("INSERT INTO plan_task_ticks (task_id, done_at) SELECT id, 1 FROM plan_tasks WHERE body = 'a'");
  const clock = { today: "2026-11-25", hour: 10 };
  const patch = JSON.stringify({
    name: "Ignored",
    days: [
      { date: "2026-12-01", title: "One v2", tasks: ["a", "new"] },
      { date: "2026-12-05", title: "Added", tasks: ["x"] },
      { date: "2026-11-20", title: "Locked", tasks: ["z"] },
      { date: "2027-02-01", title: "Outside", tasks: ["z"] },
    ],
  });
  const r = q("plan.applyPatch", { ...clock, text: patch });
  const body = (date: string) =>
    (
      d
        .query(
          "SELECT t.body FROM plan_tasks t JOIN plan_days p ON p.id = t.day_id WHERE p.on_date = ? ORDER BY t.position",
        )
        .all(date) as { body: string }[]
    ).map((x) => x.body);
  ok(r.ok && r.updated === 1 && r.added === 1, "only the listed open dates change (1 updated, 1 added)");
  ok(
    r.warnings?.some((w) => w.includes("outside")) && r.warnings?.some((w) => w.includes("locked")),
    "dates outside the plan and locked dates are skipped with warnings",
  );
  ok(body("2026-12-01").join() === "a,new", "the updated day has the file's tasks");
  ok(body("2026-12-02").join() === "c" && body("2026-12-03").join() === "d", "days not in the file are untouched");
  ok(
    (d.query("SELECT count(*) AS n FROM plan_task_ticks").get() as { n: number }).n === 1,
    "a task whose text stays keeps its tick",
  );
  ok(
    (d.query("SELECT name FROM plans").get() as { name: string }).name === "Keep me" &&
      (d.query("SELECT count(*) AS n FROM milestones").get() as { n: number }).n === 1,
    "the plan's name and milestones are untouched",
  );
  const bad = q("plan.applyPatch", { ...clock, text: '{"days":[{"date":"2026-12-01"}]}' });
  ok(bad.ok === false && !!bad.errors?.length, "a bad patch is refused and writes nothing");
}

console.log("plan.applyPatch: linked questions (add, unlink, keep)");
{
  const d = freshDb();
  seed(d, 4);
  const s = bunSql(d);
  type R = {
    ok?: boolean;
    warnings?: string[];
    linked?: number;
    unlinked?: number;
    links?: { date: string; added: number; removed: number }[];
  };
  const q = (name: string, p: unknown) =>
    transaction(s, () => (QUERIES[name as "plan.import"] as unknown as QueryDef<unknown, unknown>).run(s, p)) as R;
  q("plan.import", {
    text: JSON.stringify({
      format: "orbit-plan",
      name: "Links",
      starts_on: "2026-12-01",
      ends_on: "2026-12-31",
      milestones: [{ name: "Exam", date: "2026-12-30" }],
      days: [
        { date: "2026-12-02", title: "Two", tasks: ["a"], questions: ["q_0", "q_1"] },
        { date: "2026-12-03", title: "Three", tasks: ["b"], questions: ["q_2"] },
      ],
    }),
  });
  const links = (date: string) =>
    (
      d
        .query(
          "SELECT l.question_id AS q FROM plan_day_questions l JOIN plan_days p ON p.id = l.day_id WHERE p.on_date = ? ORDER BY l.position",
        )
        .all(date) as { q: string }[]
    ).map((x) => x.q);
  const clock = { today: "2026-11-25", hour: 10 };
  const input = (QUERIES["plan.patchInput"] as unknown as QueryDef<unknown, unknown>).run(s, clock) as {
    days: { date: string; questions: string[] }[];
  };
  ok(
    input.days.find((x) => x.date === "2026-12-02")?.questions.join() === "q_0,q_1",
    "the patch prompt's input carries each open day's linked question ids",
  );
  const text = JSON.stringify({
    days: [
      { date: "2026-12-02", title: "Two", tasks: ["a"], questions: ["q_0", "q_3", "q_nope"] },
      { date: "2026-12-03", title: "Three v2", tasks: ["b"] },
    ],
  });
  const c = q("plan.checkPatch", { ...clock, text });
  ok(
    JSON.stringify(c.links) === '[{"date":"2026-12-02","added":1,"removed":1,"regrouped":0}]',
    "the check lists each day whose links change: 1 added, 1 unlinked",
  );
  ok(
    c.warnings?.some((w) => w.includes("q_nope")),
    "the check names an id that isn't in the practice bank, before anything is applied",
  );
  ok(links("2026-12-02").join() === "q_0,q_1", "checking writes nothing");
  const r = q("plan.applyPatch", { ...clock, text });
  ok(r.ok && r.linked === 1 && r.unlinked === 1, "apply reports 1 linked and 1 unlinked");
  ok(
    links("2026-12-02").join() === "q_0,q_3",
    "a day with a questions list links exactly that list (unknown id left out)",
  );
  ok(links("2026-12-03").join() === "q_2", "a day without a questions list keeps its links");
  q("plan.applyPatch", {
    ...clock,
    text: JSON.stringify({ days: [{ date: "2026-12-03", title: "x", questions: [] }] }),
  });
  ok(links("2026-12-03").length === 0, '"questions": [] unlinks every question of the day');
  const groups = (date: string) =>
    (
      d
        .query(
          "SELECT l.question_id AS q, l.group_name AS g FROM plan_day_questions l JOIN plan_days p ON p.id = l.day_id WHERE p.on_date = ? ORDER BY l.position",
        )
        .all(date) as { q: string; g: string | null }[]
    )
      .map((x) => `${x.q}:${x.g ?? "-"}`)
      .join();
  const gText = JSON.stringify({
    days: [
      {
        date: "2026-12-02",
        title: "Two",
        tasks: ["a"],
        groups: [{ name: "Warm up", questions: ["q_3"] }],
        questions: ["q_0"],
      },
    ],
  });
  const gc = q("plan.checkPatch", { ...clock, text: gText });
  ok(
    JSON.stringify(gc.links) === '[{"date":"2026-12-02","added":0,"removed":0,"regrouped":1}]',
    "the check counts a link that only moves into a group",
  );
  q("plan.applyPatch", { ...clock, text: gText });
  ok(
    groups("2026-12-02") === "q_3:Warm up,q_0:-",
    "a patch's groups are saved: grouped ids first, loose ids in no group",
  );
  const gInput = (QUERIES["plan.patchInput"] as unknown as QueryDef<unknown, unknown>).run(s, clock) as {
    days: { date: string; groupOf?: Record<string, string> }[];
  };
  ok(
    gInput.days.find((x) => x.date === "2026-12-02")?.groupOf?.q_3 === "Warm up",
    "the patch prompt's input carries each day's link groups",
  );
  q("plan.applyPatch", {
    ...clock,
    text: JSON.stringify({ days: [{ date: "2026-12-02", title: "Two v2", tasks: ["a"] }] }),
  });
  ok(groups("2026-12-02") === "q_3:Warm up,q_0:-", "a day listed without groups or questions keeps its groups");
  q("plan.applyPatch", {
    ...clock,
    text: JSON.stringify({ days: [{ date: "2026-12-02", title: "Two", questions: ["q_3", "q_0"] }] }),
  });
  ok(groups("2026-12-02") === "q_3:-,q_0:-", 'a plain "questions" list leaves every link in no group');
}

console.log("patch prompt (lib/prompts/patchPrompt.ts)");
{
  const today = "2026-11-20";
  const ex = parseDayPatch(JSON.stringify(examplePatch(today)));
  ok(ex.plan !== null && ex.errors.length === 0 && ex.warnings.length === 0, "the patch prompt's example passes");
  const p = patchPrompt(today, {
    plan: { name: "My plan", description: null, starts_on: "2026-11-01", ends_on: "2027-02-01" },
    days: [
      {
        date: "2026-11-22",
        title: "Day",
        kind: "study",
        hours: 2,
        note: null,
        tasks: ["Do a thing"],
        questions: ["q_abc"],
        mistakes: ["q_mis"],
        pending: ["q_pen"],
      },
    ],
    mistakes: [{ id: "q_mis", topic: "Sets", day: "2026-11-10", revisit_on: "2026-11-22" }],
    pending: [{ id: "q_pen", topic: "Logs", days: ["2026-11-12"] }],
  });
  ok(
    p.includes(JSON.stringify(examplePatch(today), null, 2)) && p.includes("Do a thing") && p.includes("My plan"),
    "the patch prompt has the example, the open days and the plan name",
  );
  ok(
    p.includes("q_abc") &&
      p.includes("to UNLINK a question") &&
      p.includes("to ADD a question") &&
      !/Leave out "questions"/.test(p),
    "the patch prompt shows each day's linked ids and how to add, unlink or move them",
  );
  ok(
    /"mistakes": \[\s*"q_mis"/.test(p) && /"pending": \[\s*"q_pen"/.test(p),
    "the patch prompt shows each day's mistakes and pending lists",
  );
  ok(
    p.includes('"wrong_on":"2026-11-10"') && p.includes('"undone_on":["2026-11-12"]') && p.includes('"pending": [id]'),
    "the patch prompt lists the Mistake log, the undone questions and the two fields",
  );
  const lists = parseDayPatch(
    '{"days":[{"date":"2026-12-01","title":"x","mistakes":["q_1"," q_1 "],"pending":[]},{"date":"2026-12-02","title":"y"}]}',
  );
  ok(
    lists.plan !== null &&
      !lists.warnings.length &&
      JSON.stringify(lists.plan.days[0].mistakes) === '["q_1"]' &&
      JSON.stringify(lists.plan.days[0].pending) === "[]" &&
      lists.plan.days[1].mistakes === undefined &&
      lists.plan.days[1].pending === undefined,
    'a patch reads a day\'s "mistakes" and "pending" (trimmed, each once); a day without them has none',
  );
  ok(
    parseDayPatch('{"days":[{"date":"2026-12-01","title":"x","pending":"q_1"}]}').errors.some((e) =>
      e.includes("days[0].pending must be a list"),
    ),
    "a pending list that isn't a list of ids is refused, naming the field",
  );
  const imported = parsePlanFile({
    format: "orbit-plan",
    name: "P",
    milestones: [{ name: "E", date: "2026-12-30" }],
    days: [{ date: "2026-12-01", title: "x", mistakes: ["q_1"] }],
  });
  ok(
    imported.plan !== null && imported.warnings.some((w) => w.includes('"mistakes" and "pending"')),
    "a plan import skips the lists with a warning (they only work in Edit plan)",
  );
  ok(!/bonus|carried/i.test(p), "the patch prompt says nothing about carried-over (bonus) work, which is gone");
  ok(!/\b(GATE|JEE|NEET|UPSC|SAT|GRE)\b/.test(p), "the patch prompt names no particular exam");
  const bare = parseDayPatch('{"days":[{"date":"2026-12-01","title":"x"}]}');
  ok(bare.plan !== null && !bare.warnings.length, 'a patch needs no "name", milestones or "format" noise');
}

console.log("plan file: an older export's bonus work and carried_before are skipped");
{
  const file = (days: unknown[], extra: object = {}) =>
    parsePlanFile({ format: "orbit-plan", name: "P", milestones: [{ name: "E", date: "2026-12-30" }], days, ...extra });
  const old = file(
    [
      { date: "2026-12-01", title: "One", tasks: ["a"], questions: ["q_1"] },
      {
        date: "2026-12-02",
        title: "Two",
        bonus: [
          { from: "2026-12-01", task: "a" },
          { from: "2026-12-01", question: "q_1" },
        ],
      },
    ],
    { carried_before: "2026-12-02" },
  );
  ok(
    old.plan !== null &&
      old.plan.days.length === 2 &&
      old.plan.days[0].tasks.length === 1 &&
      !("bonus" in old.plan.days[1]) &&
      !("carried_before" in old.plan),
    "an older export with bonus work still imports, its days intact (AGENTS.md rule 3)",
  );
  ok(
    old.warnings.filter((w) => w.includes("Pending")).length === 1 && old.warnings.some((w) => w.includes("1 day(s)")),
    "one warning says the carried-over part was skipped and points at the Pending tab",
  );
  const onlyMark = file([{ date: "2026-12-01", title: "x" }], { carried_before: "2026-12-01" });
  ok(onlyMark.plan !== null && onlyMark.warnings.some((w) => w.includes("Pending")), "carried_before alone also warns");
  const clean = file([{ date: "2026-12-01", title: "x" }]);
  ok(!clean.warnings.some((w) => w.includes("Pending")), "a new file gets no carry-over warning");
  ok(!("bonus" in planToFile(old.plan!).days[1]), "Export plan writes no bonus work");
}

console.log("plan file: link groups");
{
  const base = { format: "orbit-plan", version: 1, name: "P", milestones: [{ name: "Exam", date: "2026-12-10" }] };
  const r = parsePlanFile(
    JSON.stringify({
      ...base,
      days: [
        {
          date: "2026-12-02",
          title: "G",
          groups: [
            { name: "  SQL   joins ", questions: ["q1", "q2"] },
            { name: "One two three four five", questions: ["q3", "q1"] },
          ],
          questions: ["q2", "q4"],
        },
        { date: "2026-12-03", title: "Loose", questions: ["q5"] },
      ],
    }),
  );
  const g = r.plan?.days[0];
  ok(
    g?.questions.join() === "q1,q2,q3,q4" && g?.groupOf?.q1 === "SQL joins" && g?.groupOf?.q3 === "One two three four",
    "a day's groups link first, in order; an id in two places keeps its first; loose ids follow",
  );
  ok(g?.groupOf?.q4 === undefined && g?.hasQuestions === true, "loose ids are in no group");
  ok(
    r.plan?.days[1].groupOf === undefined && r.warnings.some((w) => w.includes("cut short")),
    "a day with no groups has none; a long group name is cut, with a warning",
  );
  ok(
    parsePlanFile(
      JSON.stringify({ ...base, days: [{ date: "2026-12-02", title: "G", groups: [{ questions: ["q"] }] }] }),
    ).errors.some((e) => e.includes('needs a "name"')),
    "a group with no name is refused",
  );
  const back = parsePlanFile(JSON.stringify(planToFile(r.plan!)));
  ok(
    back.plan?.days[0].questions.join() === "q1,q2,q3,q4" && back.plan?.days[0].groupOf?.q3 === "One two three four",
    "Export plan writes the groups and they read back the same",
  );
  const p = patchPrompt("2026-11-20", {
    plan: { name: "My plan", description: null, starts_on: "2026-11-01", ends_on: "2027-02-01" },
    days: [
      {
        date: "2026-11-22",
        title: "Day",
        kind: "study",
        hours: 2,
        note: null,
        tasks: [],
        questions: ["q_a", "q_b"],
        groupOf: { q_a: "Warm up" },
        mistakes: [],
        pending: [],
      },
    ],
    mistakes: [],
    pending: [],
  });
  ok(
    /"name": "Warm up"/.test(p) && /"questions": \[\s*"q_b"/.test(p) && p.includes("Groups are optional"),
    "the patch prompt shows each day's groups and loose ids, and says groups are optional",
  );
  const d = freshDb();
  seed(d, 2);
  const s = bunSql(d);
  transaction(s, () =>
    (QUERIES["plan.import"] as unknown as QueryDef<unknown, unknown>).run(s, {
      text: JSON.stringify({
        format: "orbit-plan",
        name: "G",
        starts_on: "2026-12-01",
        ends_on: "2026-12-31",
        milestones: [{ name: "Exam", date: "2026-12-30" }],
        days: [
          { date: "2026-12-02", title: "Two", groups: [{ name: "Warm up", questions: ["q_0"] }], questions: ["q_1"] },
        ],
      }),
    }),
  );
  ok(
    (
      d.query("SELECT question_id AS q, group_name AS g FROM plan_day_questions ORDER BY position").all() as {
        q: string;
        g: string | null;
      }[]
    )
      .map((x) => `${x.q}:${x.g ?? "-"}`)
      .join() === "q_0:Warm up,q_1:-",
    "Upload plan saves each day's groups",
  );
}
