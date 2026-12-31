// check.ts section: day routines (lib/routineFile.ts, lib/prompts/routinePrompt.ts, lib/db/queries/routine.ts,
// docs/PLANS.md §6). Run: bun run check
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { QUERIES } from "@/lib/db/queries";
import type { RemovedRoutine, RoutineData } from "@/lib/db/queries/routine";
import { exampleRoutine, routinePrompt, type RoutinePromptInput } from "@/lib/prompts/routinePrompt";
import { PROMPT_LIMIT } from "@/lib/planLinks";
import {
  clipRange,
  clipTime,
  clockTime,
  firstOpenStep,
  groupAt,
  linkAt,
  parseClip,
  hoursMinutes,
  parseRoutineFile,
  parseStepKey,
  readSavedRoutine,
  parseTime,
  routineGroups,
  routineSummary,
  routineToFile,
  slotAt,
  slotsOf,
  stepKey,
  stepKeys,
} from "@/lib/routineFile";
import {
  FIRST_REMIND_MS,
  REPEAT_REMIND_MS,
  ROUTINE_REMIND_DAY_MAX,
  reminderForCurrentStep,
  waitingSince,
  reminderAt,
  routineLink,
  type RoutineRemindLog,
} from "@/lib/routineReminder";
import { at, bunSql, count, freshDb, ok, refuses, run, seed } from "@/scripts/checks/helpers";

const SAMPLE = readFileSync(join(import.meta.dir, "..", "..", "samples", "routines", "sample-routine.json"), "utf8");
const D = "2026-12-14";

/** The smallest routine that passes, with changes. */
const tiny = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    format: "orbit-routine",
    version: 1,
    title: "A day",
    quests: [{ id: "a", title: "Quest A", steps: [{ title: "Learn", how: "Do it." }] }],
    ...extra,
  });
const refusedWith = (text: string, part: string) => {
  const r = parseRoutineFile(text);
  return r.routine === null && r.errors.some((e) => e.toLowerCase().includes(part.toLowerCase()));
};

console.log("routine: the file");
{
  const ex = parseRoutineFile(JSON.stringify(exampleRoutine(D)), { date: D });
  ok(ex.routine !== null && ex.errors.length === 0 && ex.warnings.length === 0, "the prompt's example passes cleanly");
  ok(
    ex.routine!.schedule[0].quest === "eigen" && ex.routine!.schedule[0].step === 0,
    "a slot's step is numbered from 1 in the file and kept from 0",
  );
  const s = parseRoutineFile(SAMPLE, { date: D });
  ok(s.routine !== null && s.errors.length === 0, "the sample routine (samples/routines) passes");
  const sum = routineSummary(s.routine!);
  ok(
    sum.quests === 4 && sum.extra === 75 && sum.questions === 21,
    "summary: quests, extra minutes, distinct questions",
  );
  ok(
    JSON.stringify(parseRoutineFile(JSON.stringify(routineToFile(s.routine!))).routine) === JSON.stringify(s.routine),
    "routineToFile reads back the same routine",
  );
  ok(parseRoutineFile("```json\n" + tiny() + "\n```").routine !== null, "``` fences around the reply are ignored");
  ok(
    parseRoutineFile("Here is your routine:\n" + tiny() + "\nEnjoy!").routine !== null,
    "words around the JSON are ignored",
  );
  ok(refusedWith("not json at all {", "valid JSON"), "broken JSON is refused with a plain message");
  ok(refusedWith(tiny({ format: "orbit-plan" }), '"format"'), "another format is refused");
  ok(refusedWith(tiny({ version: 2 }), "version"), "another version is refused");
  ok(refusedWith(tiny({ title: "" }), '"title" is missing'), "a routine needs a title");
  ok(refusedWith(tiny({ quests: [] }), "no quests"), "a routine needs a quest");
  ok(
    refusedWith(
      tiny({
        quests: [
          { id: "a", title: "A", steps: [{ title: "x", how: "y" }] },
          { id: "a", title: "B", steps: [{ title: "x", how: "y" }] },
        ],
      }),
      "used by another quest",
    ),
    "two quests can't share an id",
  );
  ok(
    refusedWith(tiny({ quests: [{ id: "a b", title: "A", steps: [{ title: "x", how: "y" }] }] }), '"id"'),
    "a quest id has no spaces",
  );
  ok(refusedWith(tiny({ quests: [{ id: "a", title: "A", steps: [] }] }), "no steps"), "a quest needs a step");
  ok(
    refusedWith(tiny({ quests: [{ id: "a", title: "A", steps: [{ title: "x" }] }] }), '"how" is missing'),
    "a step needs its how",
  );
  ok(
    refusedWith(
      tiny({
        quests: [
          {
            id: "a",
            title: "A",
            steps: [{ title: "x", how: "y", links: [{ title: "t", url: "javascript:alert(1)" }] }],
          },
        ],
      }),
      "web address",
    ),
    "a link must be http(s)",
  );
  const withLink = (link: Record<string, unknown>) =>
    tiny({ quests: [{ id: "a", title: "A", steps: [{ title: "x", how: "y", links: [{ title: "t", ...link }] }] }] });
  ok(
    refusedWith(withLink({ url: "https://youtu.be/x", from: "9:00", to: "8:00" }), '"to" must come after'),
    "a video part ends after it starts",
  );
  ok(refusedWith(withLink({ url: "https://youtu.be/x", from: "nine" }), '"from"'), "a video time is M:SS");
  {
    const r = parseRoutineFile(withLink({ url: "https://youtu.be/x", from: "2:10", to: "1:02:05" })).routine;
    const l = r?.quests[0].steps[0].links[0];
    ok(
      l?.parts.length === 1 && l.parts[0].from === 130 && l.parts[0].to === 3725 && !l.parts[0].optional,
      "a link's plain from / to (before parts) is read as one part, in seconds",
    );
    const back = r && routineToFile(r).quests[0].steps[0].links?.[0];
    ok(back?.parts?.[0].from === "2:10" && back.parts[0].to === "1:02:05", "…and written back as parts");
    const none = parseRoutineFile(withLink({ url: "https://example.com/notes" })).routine;
    ok(none?.quests[0].steps[0].links[0].parts.length === 0, "a link without times has no parts");
    const multi = parseRoutineFile(
      withLink({
        url: "https://youtu.be/dQw4w9WgXcQ",
        parts: [
          { from: "18:58", to: "23:52", note: "three-valued logic" },
          { from: "13:45", to: "18:58", optional: true },
          { from: "1:48", to: "6:13" },
        ],
      }),
    ).routine?.quests[0].steps[0].links[0];
    ok(
      multi?.parts.map((p) => `${p.from}${p.optional ? "?" : ""}`).join() === "108,825?,1138" &&
        multi.parts[2].note === "three-valued logic",
      "parts are sorted by start, optional ones kept",
    );
    ok(
      refusedWith(
        withLink({ url: "https://youtu.be/x", parts: [{ from: "9:00", to: "8:00" }] }),
        '"to" must come after',
      ),
      "a part ends after it starts",
    );
    ok(
      refusedWith(withLink({ url: "https://youtu.be/x", parts: [{ to: "8:00" }] }), '"from" is missing'),
      "a part needs a start",
    );
    const same = (from: string, to: string, extra: Record<string, unknown> = {}) => ({
      title: `SQL/3 · ${from}`,
      url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      from,
      to,
      ...extra,
    });
    const merged = parseRoutineFile(
      tiny({
        quests: [
          {
            id: "a",
            title: "A",
            steps: [
              {
                title: "x",
                how: "y",
                links: [
                  same("18:58", "23:52", { note: "NULL logic" }),
                  { title: "Notes", url: "https://example.com/n" },
                  same("1:48", "6:13", { note: "UNION" }),
                  { title: "Same, short link", url: "https://youtu.be/dQw4w9WgXcQ", from: "1:48", to: "6:13" },
                ],
              },
            ],
          },
        ],
      }),
    ).routine?.quests[0].steps[0].links;
    ok(
      merged?.length === 2 &&
        merged[0].parts.length === 2 &&
        merged[0].parts[0].note === "UNION" &&
        merged[0].parts[1].note === "NULL logic" &&
        merged[0].title === "SQL/3 · 18:58" &&
        merged[1].url === "https://example.com/n",
      "links to the same video in a step become one link with all its parts (repeats dropped, notes kept)",
    );
    const saved = readSavedRoutine(
      JSON.parse(
        JSON.stringify({
          ...r,
          quests: [
            {
              ...r!.quests[0],
              steps: [
                {
                  ...r!.quests[0].steps[0],
                  links: [
                    { title: "a", url: "https://youtu.be/dQw4w9WgXcQ", from: 10, to: 20, note: null },
                    { title: "b", url: "https://youtu.be/dQw4w9WgXcQ", from: null, to: 90, note: "n" },
                  ],
                },
              ],
            },
          ],
        }),
      ),
    );
    const sl = saved.quests[0].steps[0].links;
    ok(
      sl.length === 1 && sl[0].parts.map((p) => `${p.from}-${p.to}`).join() === "0-90,10-20",
      "a routine saved before parts reads back with parts, merged by video",
    );
  }
  ok(
    parseClip("12:40") === 760 &&
      parseClip("1:02:05") === 3725 &&
      parseClip(95) === 95 &&
      parseClip("1:60:00") === null &&
      parseClip("12:61") === null &&
      parseClip("abc") === null,
    "video times: M:SS, H:MM:SS or seconds",
  );
  ok(clipTime(760) === "12:40" && clipTime(3725) === "1:02:05" && clipTime(5) === "0:05", "video times shown back");
  ok(
    clipRange(130, 1030) === "2:10 to 17:10 · 15 min" &&
      clipRange(130, null) === "from 2:10" &&
      clipRange(null, null) === "",
    "the part to watch, for the screen",
  );
  ok(
    linkAt("https://www.youtube.com/watch?v=abc&t=5s", 130) === "https://www.youtube.com/watch?v=abc&t=130s" &&
      linkAt("https://youtu.be/abc", 60) === "https://youtu.be/abc?t=60s" &&
      linkAt("https://www.youtube.com/results?search_query=x", 60) ===
        "https://www.youtube.com/results?search_query=x" &&
      linkAt("https://example.com/a", 60) === "https://example.com/a" &&
      linkAt("https://youtu.be/abc", null) === "https://youtu.be/abc",
    "a video link opens at its start; other links stay as they are",
  );
  ok(
    refusedWith(tiny({ quests: [{ id: "a", title: "A", steps: [{ title: "x", how: "y", minutes: -5 }] }] }), "minutes"),
    "minutes must be above 0",
  );
  ok(refusedWith(tiny({ schedule: [{ start: "9", end: "10:00", quest: "a" }] }), "HH:MM"), "a time is HH:MM");
  ok(
    refusedWith(tiny({ schedule: [{ start: "09:00", end: "10:00", quest: "b" }] }), "isn't in"),
    "a slot's quest must exist",
  );
  ok(
    refusedWith(tiny({ schedule: [{ start: "09:00", end: "10:00", quest: "a", step: 2 }] }), "from 1 to 1"),
    "a slot's step must exist",
  );
  ok(
    refusedWith(tiny({ schedule: [{ start: "09:00", end: "10:00", kind: "nap" }] }), '"kind"'),
    "an unknown slot kind is refused",
  );
  ok(
    refusedWith(tiny({ schedule: [{ start: "09:00", end: "10:00", kind: "event" }] }), "title"),
    "an event needs a title",
  );
  ok(refusedWith(tiny({ date: "14 Dec" }), '"date"'), "a date is YYYY-MM-DD");
  const far = parseRoutineFile(tiny({ date: "2026-12-15" }), { date: D });
  ok(
    far.routine !== null && far.warnings.some((w) => w.includes("2026-12-15")),
    "a routine for another date warns, and saves",
  );

  const night = parseRoutineFile(
    tiny({
      schedule: [
        { start: "23:00", end: "23:40", quest: "a" },
        { start: "23:40", end: "00:20", kind: "break", title: "Rest" },
        { start: "00:20", end: "01:00", kind: "free", title: "Free" },
      ],
    }),
  ).routine!;
  ok(
    night.schedule[1].end === 1460 && night.schedule[2].start === 1460 && night.schedule[2].end === 1500,
    "times after midnight count on past 24:00",
  );
  ok(clockTime(1460) === "00:20" && parseTime("24:30") === 1470 && parseTime("31:00") === null, "clock times");
  ok(
    hoursMinutes(45) === "45 min" && hoursMinutes(90) === "1 h 30 min" && hoursMinutes(120) === "2 h",
    "hours and minutes",
  );
  const lap = parseRoutineFile(
    tiny({
      schedule: [
        { start: "09:00", end: "10:00", quest: "a" },
        { start: "09:30", end: "10:30", kind: "break", title: "x" },
      ],
    }),
  );
  ok(
    lap.routine !== null && lap.warnings.some((w) => w.includes("before the one before it ends")),
    "overlapping slots warn",
  );
  const holes = parseRoutineFile(
    tiny({
      quests: [
        {
          id: "a",
          title: "A",
          steps: [
            { title: "x", how: "y" },
            { title: "z", how: "y" },
          ],
        },
      ],
      schedule: [{ start: "09:00", end: "10:00", quest: "a", step: 1 }],
    }),
  );
  ok(
    holes.warnings.some((w) => w.includes("no time slot")),
    "a step with no slot warns",
  );

  const unknown = parseRoutineFile(
    tiny({ quests: [{ id: "a", title: "A", steps: [{ title: "x", how: "y", questions: ["q_0", "q_x", "q_0"] }] }] }),
    { known: (id) => id === "q_0" },
  );
  ok(
    JSON.stringify(unknown.routine!.quests[0].steps[0].questions) === '["q_0"]' &&
      unknown.warnings.some((w) => w.includes("1 question id isn't")),
    "unknown question ids are dropped with a warning; repeats once",
  );
  const slash = parseRoutineFile(
    tiny({ quests: [{ id: "a", title: "A", steps: [{ title: "x", how: "$\frac{1}{2}$" }] }] }),
  );
  ok(
    slash.routine!.quests[0].steps[0].how === "$\\frac{1}{2}$" && slash.warnings.some((w) => w.includes("backslash")),
    "LaTeX backslashes JSON ate are put back",
  );

  const r = s.routine!;
  const done = new Set([stepKey("sql-core", 0), stepKey("sql-core", 1)]);
  ok(firstOpenStep(r.quests[0], done) === 2 && firstOpenStep(r.quests[1], done) === 0, "first open step");
  ok(stepKeys(r).length === sum.steps && stepKeys(r)[0] === "sql-core:0", "step keys");
  ok(slotsOf(r, "sql-core", 1).length === 2, "a step split over two slots");
  ok(
    slotAt(r.schedule, 13 * 60 + 10)?.quest === "sql-core" && slotAt(r.schedule, 12 * 60) === null,
    "the slot running now",
  );
}

console.log("routine: groups on the day's practice page");
{
  const r = parseRoutineFile(
    tiny({
      quests: [
        {
          id: "a",
          title: "A",
          steps: [
            { title: "Learn", how: "x", questions: ["q1", "q2"] },
            { title: "Practise", how: "y", questions: ["q2", "q3"] },
            { title: "Read", how: "z" },
          ],
        },
        { id: "b", title: "B", steps: [{ title: "Do", how: "z", questions: ["q9"] }] },
      ],
    }),
  ).routine!;
  const day = ["q4", "q1", "q2", "q3", "q9", "q5"];
  const g = routineGroups(r, day);
  ok(g.ids.join() === "q1,q2,q3,q9,q4,q5", "every step's questions in turn, then the day's others");
  ok(
    g.groups.map((x) => `${x.key}|${x.title}|${x.start}|${x.size}`).join(";") ===
      "a:0|A · Learn|0|2;a:1|A · Practise|2|1;b:0|B · Do|3|1;null|Not in the routine|4|2",
    "a question two steps name goes in the first; a step without questions has no group",
  );
  const own = routineGroups(r, ["q4", "q2"]);
  ok(
    own.ids.join() === "q2,q4" && own.groups.map((x) => `${x.key}+${x.size}`).join() === "a:0+1,null+1",
    "only the day's own questions are grouped: a step's other ids (mistakes due) stay off the page",
  );
  {
    const named = parseRoutineFile(
      tiny({
        quests: [
          { id: "a", title: "A", steps: [{ title: "Practise", how: "x", group: "SQL joins", questions: ["q1"] }] },
        ],
      }),
    );
    ok(
      named.routine?.quests[0].steps[0].group === "SQL joins" &&
        routineGroups(named.routine!, ["q1"]).groups[0].title === "SQL joins" &&
        JSON.stringify(routineToFile(named.routine!)).includes('"group":"SQL joins"'),
      'a step\'s "group" names its group on the practice page, and is written back',
    );
    const long = parseRoutineFile(
      tiny({ quests: [{ id: "a", title: "A", steps: [{ title: "P", how: "x", group: "one two three four five" }] }] }),
    );
    ok(!long.routine && long.errors.some((e) => e.includes("at most 4 words")), "a group name over 4 words is refused");
    const left = parseRoutineFile(
      tiny({ quests: [{ id: "a", title: "A", steps: [{ title: "P", how: "x", questions: ["q1"] }] }] }),
      { linked: ["q1", "q2", "q3"] },
    );
    ok(
      !!left.routine && left.warnings.some((w) => w.includes("2 of the day's 3 questions aren't in any step")),
      "the day's questions no step names get a warning",
    );
  }
  const kept = routineGroups(r, day, (id) => id !== "q3");
  ok(
    kept.ids.join() === "q1,q2,q9,q4,q5" && !kept.groups.some((x) => x.key === "a:1"),
    "a deleted question is left out, and an emptied group goes",
  );
  ok(groupAt(g.groups, 3)?.key === "b:0" && groupAt(g.groups, 9) === null, "the group a question is in");
}

console.log("routine: the prompt");
{
  const input: RoutinePromptInput = {
    date: D,
    today: D,
    now: "13:05",
    style: "",
    dayEnd: 3,
    day: {
      title: "SQL",
      kind: "study",
      hours: 5,
      note: null,
      tasks: [
        { text: "Joins", done: false },
        { text: "Old", done: true },
      ],
    },
    questions: [
      {
        id: "q_77",
        subject: "DB",
        topic: "SQL",
        type: "mcq",
        difficulty: "easy",
        marks: 1,
        text: "Which join keeps every row of the left table? ![t](img:h1 50%)\n\n```sql\nSELECT * FROM a\n```",
        options: ["Inner join", "Left outer join"],
        picture: true,
        result: "wrong",
      },
    ],
    mistakes: [
      {
        id: "q_88",
        subject: "DS",
        topic: "Trees",
        type: "nat",
        difficulty: "hard",
        marks: 2,
        text: "Height of a tree",
        options: [],
        picture: false,
        result: "wrong",
      },
    ],
    upcoming: [
      { date: "2026-12-15", title: "Trees", kind: "study", hours: 4, tasks: ["AVL rotations"], topics: ["AVL (3)"] },
    ],
    plan: {
      name: "Data prep",
      description: "Getting ready for my finals",
      startsOn: "2026-12-01",
      endsOn: "2026-12-31",
      milestones: [{ name: "Finals", date: "2026-12-20", note: "Paper 1" }],
    },
    recent: [{ date: "2026-12-13", title: "Graphs", done: 2, tasks: 3 }],
    current: null,
  };
  const p = routinePrompt(input);
  ok(
    p.includes("MY PLAN: Data prep") &&
      p.includes("day 14 of 31") &&
      p.includes("Getting ready for my finals") &&
      p.includes("2026-12-20 · Finals (in 6 days) · Paper 1") &&
      p.includes("2026-12-13 · Graphs · tasks done: 2 of 3"),
    "the prompt says what the plan is for: its name, description, place in it, milestones, the days before",
  );
  ok(routinePrompt({ ...input, plan: null, recent: [] }).includes("I have no study plan"), "…or that there is no plan");
  {
    const styled = routinePrompt({ ...input, style: "  Prefer NPTEL lectures. Feynman technique after each topic.  " });
    ok(
      styled.includes("HOW I LIKE TO STUDY") &&
        styled.includes('"""\nPrefer NPTEL lectures. Feynman technique after each topic.\n"""') &&
        styled.includes("mine win") &&
        styled.indexOf("HOW I LIKE TO STUDY") < styled.indexOf("BEFORE YOU WRITE ANYTHING"),
      "the user's study style goes in, in their words, before the questions, and wins over the defaults",
    );
    ok(!p.includes("HOW I LIKE TO STUDY"), "…and nothing is said when there is none");
  }
  ok(
    p.includes("STUDY MATERIAL") &&
      p.includes("big picture") &&
      p.includes("transcript") &&
      p.includes('"from" and "to"') &&
      p.includes("ONE LINK PER VIDEO, NOT PER PART") &&
      p.includes('"optional": true') &&
      p.includes("Never guess an address or a time") &&
      p.includes("VIDEOS ARE REQUIRED") &&
      p.includes("never instead"),
    "it asks for researched material: three layers, exact parts of videos, no invented links",
  );
  ok(
    p.includes("one GROUP on my day's practice page") &&
      p.includes("AT MOST 4 WORDS") &&
      p.includes("Do not make a catch-all group") &&
      p.includes("EVERY question linked to the day goes in a step") &&
      p.includes("Mistakes due are not on that page") &&
      p.includes("never by its id"),
    "it says each step's questions are a group on the practice page, named by number, not id",
  );
  ok(
    p.includes(D) &&
      p.includes("13:05") &&
      p.includes("1. Joins") &&
      p.includes("[done] Old") &&
      p.includes("q_77") &&
      p.includes("q_88"),
    "the prompt carries the day: date, time now, tasks with ticks, questions, mistakes due",
  );
  ok(p.includes("has a picture you can't see") && p.includes("last answer: wrong"), "…and what the AI can't see");
  ok(
    p.includes("BEFORE YOU WRITE ANYTHING") && p.includes('"orbit-routine"'),
    "it asks about the day first and names the format",
  );
  ok(!/\bGATE\b/.test(p), "nothing in it is about one exam");
  ok(
    p.includes("keeps every row of the left table? [picture]") &&
      p.includes("SELECT * FROM a") &&
      p.includes("(A) Inner join") &&
      p.includes("(B) Left outer join") &&
      p.includes("Height of a tree") &&
      !p.includes("img:h1"),
    "every question goes in whole: its text (code kept, pictures named), its options",
  );
  ok(
    p.includes("2026-12-15 (Tue) · Trees") && p.includes("AVL rotations") && p.includes("AVL (3)"),
    "the next plan days, with what is left on them",
  );
  ok(p.includes("you don't need any file of mine"), "it says everything is in the message");
  ok(
    p.includes("IF YOU CAN SEE FILES") && p.includes("study-context.json") && p.includes("progress.json"),
    "…but an agent that can see an Orbit export is told to use it",
  );
  const huge = routinePrompt({
    ...input,
    questions: Array.from({ length: 300 }, (_, i) => ({ ...input.questions[0], id: `q_${i}`, text: "x".repeat(2000) })),
  });
  ok(
    huge.length <= PROMPT_LIMIT && huge.includes("q_299") && huge.includes("(cut)"),
    "too long: texts are shortened to fit, no question is dropped",
  );
  const again = routinePrompt({ ...input, current: parseRoutineFile(SAMPLE).routine });
  ok(
    again.includes("I ALREADY HAVE A ROUTINE") && again.includes("sql-core"),
    "with a routine saved, the prompt carries it to change",
  );
  const example = /An example of the shape[^\n]*\n```json\n([\s\S]*?)\n```/.exec(p)?.[1] ?? "";
  ok(parseRoutineFile(example).routine !== null, "the example inside the prompt passes");
}

console.log("routine: storage");
{
  const db = freshDb();
  const s = bunSql(db);
  seed(db, 4);
  const Q = QUERIES;
  const file = (questions: string[], extraStep = false) =>
    tiny({
      quests: [
        {
          id: "a",
          title: "A",
          steps: [
            { title: "Learn", how: "x", questions },
            { title: "Practise", how: "y" },
            ...(extraStep ? [{ title: "More", how: "z" }] : []),
          ],
        },
        { id: "b", title: "B", steps: [{ title: "Do", how: "z" }] },
      ],
    });

  ok(Q["routine.get"].run(s, { date: D }) === null, "no routine yet");
  const checked = Q["routine.check"].run(s, { text: file(["q_2", "q_9", "q_0"]), date: D });
  ok(checked.routine !== null && checked.warnings.some((w) => w.includes("1 question id")), "check: unknown ids warn");
  const saved = Q["routine.save"].run(s, { text: file(["q_2", "q_9", "q_0"]), date: D });
  ok(saved.ok, "save");
  ok(!Q["routine.save"].run(s, { text: "{", date: D }).ok, "a broken file is refused by the worker too");
  ok(refuses(db, "INSERT INTO day_routines VALUES ('2026-12-15', 'not json', 0)"), "the table only takes JSON");

  run(
    db,
    `INSERT INTO new_answers(question_id, recorded_at, outcome) VALUES ('q_2', ${at(D, -2)}, 'correct'), ('q_0', ${at(D, 10)}, 'incorrect')`,
  );
  let g = Q["routine.get"].run(s, { date: D }) as RoutineData;
  ok(
    JSON.stringify(g.routine.quests[0].steps[0].questions) === '["q_2","q_0"]' && Object.keys(g.questions).length === 2,
    "get: the routine and its questions",
  );
  ok(
    g.questions.q_0.result === "incorrect" && g.questions.q_2.result === null,
    "a tile's result counts answers from the day on only",
  );

  ok(Q["routine.tick"].run(s, { date: D, step: "a:1", done: true }).ok, "tick a step");
  ok(Q["routine.tick"].run(s, { date: D, step: "b:0", done: true }).ok, "tick another");
  ok(!Q["routine.tick"].run(s, { date: D, step: "zz:0", done: true }).ok, "a step that isn't there can't be ticked");
  Q["routine.tick"].run(s, { date: D, step: "a:1", done: true });
  g = Q["routine.get"].run(s, { date: D }) as RoutineData;
  ok(JSON.stringify(g.done) === '["a:1","b:0"]', "ticks are read back, once each");

  // replace: quest b gone, quest a keeps step 2
  const re = Q["routine.save"].run(s, {
    text: tiny({
      quests: [
        {
          id: "a",
          title: "A2",
          steps: [
            { title: "L", how: "x" },
            { title: "P", how: "y" },
          ],
        },
      ],
    }),
    date: D,
  });
  ok(re.ok && re.kept === 1, "replacing keeps ticks on steps still there");
  g = Q["routine.get"].run(s, { date: D }) as RoutineData;
  ok(JSON.stringify(g.done) === '["a:1"]' && g.routine.quests[0].title === "A2", "…and drops the others");

  Q["routine.save"].run(s, { text: file(["q_3", "q_1"]), date: D });
  ok(Q["question.day"].run(s, { date: D, today: D }).topic === null, "no plan day: no practice page, routine or not");

  // remove and undo
  Q["routine.tick"].run(s, { date: D, step: "b:0", done: true });
  const gone = Q["routine.remove"].run(s, { date: D }) as RemovedRoutine;
  ok(
    gone &&
      Q["routine.get"].run(s, { date: D }) === null &&
      count(db, "SELECT count(*) AS n FROM day_routine_ticks") === 0,
    "remove takes the routine and its ticks",
  );
  ok(Q["routine.restore"].run(s, gone), "undo");
  g = Q["routine.get"].run(s, { date: D }) as RoutineData;
  ok(g && g.done.includes("b:0"), "…brings both back");
  ok(!Q["routine.restore"].run(s, gone), "undo doesn't overwrite a routine saved since");

  ok(
    JSON.stringify(Q["routine.dates"].run(s, { from: "2026-12-01", to: "2026-12-31" })) === `["${D}"]`,
    "which dates have a routine",
  );

  // the prompt's data: a plan day, its tasks, its questions
  run(
    db,
    `INSERT INTO new_plans(id, name, description, starts_on, ends_on, is_active, created_at, updated_at) VALUES ('pl_1', 'P', 'For my finals', '2026-12-01', '2026-12-31', 1, 0, 0);
     INSERT INTO new_milestones(plan_id, name, on_date) VALUES ('pl_1', 'Old quiz', '2026-12-02'), ('pl_1', 'Finals', '2026-12-20');
     INSERT INTO v_days(plan_id, on_date, title, kind, hours) VALUES ('pl_1', '2026-12-12', 'Graphs', 'study', 3);
     INSERT INTO v_day_tasks(id, day_id, position, body) VALUES (4, 'pl_1@2026-12-12', 1, 'BFS'), (5, 'pl_1@2026-12-12', 2, 'DFS');
     INSERT INTO task_ticks VALUES (4, 0);
     INSERT INTO v_days(plan_id, on_date, title, kind, hours) VALUES ('pl_1', '${D}', 'SQL day', 'study', 4);
     INSERT INTO v_day_tasks(id, day_id, position, body) VALUES (1, 'pl_1@${D}', 1, 'Joins'), (2, 'pl_1@${D}', 2, 'Nesting');
     INSERT INTO task_ticks VALUES (2, 0);
     INSERT INTO v_day_questions (day_id, question_id, position) VALUES ('pl_1@${D}', 'q_1', 1), ('pl_1@${D}', 'q_0', 2);
     INSERT INTO v_days(plan_id, on_date, title, kind, hours) VALUES ('pl_1', '2026-12-16', 'Trees', 'study', 3);
     INSERT INTO v_day_tasks(id, day_id, position, body) VALUES (3, 'pl_1@2026-12-16', 1, 'AVL');
     INSERT INTO v_day_questions (day_id, question_id, position) VALUES ('pl_1@2026-12-16', 'q_3', 1);`,
  );
  const pd = Q["routine.promptData"].run(s, { date: D });
  ok(
    pd.day?.title === "SQL day" &&
      pd.day.tasks.map((t) => `${t.text}:${t.done}`).join() === "Joins:false,Nesting:true" &&
      pd.questions.map((q) => `${q.id}:${q.result}:${q.options.length}`).join() === "q_1:null:4,q_0:wrong:4" &&
      pd.current?.quests[0].id === "a",
    "prompt data: the plan day, tasks with ticks, questions with their last answer, the saved routine",
  );
  ok(
    pd.plan?.name === "P" &&
      pd.plan.description === "For my finals" &&
      pd.plan.milestones.map((m) => m.name).join() === "Finals" &&
      pd.recent.map((d) => `${d.title}:${d.done}/${d.tasks}`).join() === "Graphs:1/2",
    "prompt data: the plan, its milestones ahead, the days before",
  );
  ok(pd.style === "", "prompt data: no study style yet");
  Q["settings.set"].run(s, { key: "routine_style", value: "  Short videos first.\nThen problems.  " });
  ok(
    Q["routine.promptData"].run(s, { date: D }).style === "Short videos first.\nThen problems.",
    "prompt data: the study style setting, trimmed, line breaks kept",
  );
  ok(
    !Q["settings.set"].run(s, { key: "routine_style", value: "x".repeat(3001) }).ok,
    "a study style over 3000 characters is refused",
  );
  {
    const day = Q["question.day"].run(s, { date: D, today: D });
    ok(
      day.items.map((x) => x.question.id).join() === "q_1,q_0" &&
        JSON.stringify(day.groups) ===
          '[{"key":"a:0","title":"A · Learn","start":0,"size":1},{"key":null,"title":"Not in the routine","start":1,"size":1}]',
      "the day's practice page: only the day's own questions, in the routine's groups, then the rest",
    );
    const info = (Q["routine.get"].run(s, { date: D }) as RoutineData).questions;
    ok(info.q_1.linked && !info.q_3.linked, "the routine view knows which of a step's questions are the day's own");
    const leftOut = Q["routine.check"].run(s, { text: file(["q_1"]), date: D });
    ok(
      leftOut.warnings.some((w) => w.includes("1 of the day's 2 questions isn't in any step")),
      "check: the day's linked questions no step names get a warning",
    );
    const plain = Q["question.day"].run(s, { date: "2026-12-16", today: D });
    ok(
      plain.items.map((x) => x.question.id).join() === "q_3" && plain.groups.length === 0,
      "a day without a routine is one plain run",
    );
    const parsed = parseStepKey("mistakes:1");
    ok(
      parsed?.quest === "mistakes" &&
        parsed.step === 1 &&
        parseStepKey("a:b:0")?.quest === "a:b" &&
        parseStepKey("bad") === null &&
        parseStepKey("a:-1") === null &&
        parseStepKey(":0") === null,
      "parseStepKey splits <quest>:<step> cleanly",
    );
    const exact = Q["routine.sitting"].run(s, { date: D, quest: "a", step: 0 });
    ok(
      exact.topic?.name === "Learn" && exact.items.map((x) => x.question.id).join() === "q_3,q_1",
      "routine.sitting opens the exact question IDs listed on a routine step (linked or not)",
    );
    const onlyOther = Q["routine.sitting"].run(s, { date: D, quest: "a", step: 0, only: "other" });
    ok(
      onlyOther.items.map((x) => x.question.id).join() === "q_3",
      "routine.sitting with only=other opens just the non-linked questions of that step",
    );
    const missing = Q["routine.sitting"].run(s, { date: D, quest: "nope", step: 0 });
    ok(missing.topic === null && missing.items.length === 0, "routine.sitting returns empty for a missing step");
  }
  ok(Q["routine.promptData"].run(s, { date: "2026-12-20" }).day === null, "a date the plan doesn't have has no day");
  ok(
    pd.upcoming.length === 1 &&
      pd.upcoming[0].date === "2026-12-16" &&
      pd.upcoming[0].tasks.join() === "AVL" &&
      pd.upcoming[0].topics.join() === "Topic (1)",
    "prompt data: the next plan days, with tasks left and question topics",
  );
  ok(pd.questions[0].text === "word1 common stem", "prompt data: a question's whole text");

  // backup: the routine and its ticks travel
  const text = Q["backup.export"].run(s, undefined as never).text;
  const b = freshDb();
  ok(Q["backup.import"].run(bunSql(b), { text }).ok, "a backup with a routine restores");
  const back = Q["routine.get"].run(bunSql(b), { date: D }) as RoutineData;
  ok(back?.routine.quests.length === 2 && back.done.includes("b:0"), "…with its ticks");
  const light = Q["routine.timeline"].run(bunSql(b), { date: D });
  ok(
    JSON.stringify(light) === JSON.stringify({ routine: back.routine, done: back.done }) &&
      Q["routine.timeline"].run(bunSql(b), { date: "2030-01-01" }) === null,
    "routine.timeline: the same routine and ticks, null without one",
  );
}

console.log("routine: reminders");
{
  const r = parseRoutineFile(
    tiny({
      schedule: [
        { start: "14:00", end: "14:25", quest: "a", step: 1 },
        { start: "14:25", end: "14:35", kind: "break" },
        { start: "23:50", end: "00:30", kind: "event", title: "Call" },
      ],
    }),
  ).routine!;
  const none = new Set<string>();
  const on = (now: number, done = none) => reminderAt(r, done, D, now);
  ok(on(839) === null && on(875) === null, "nothing before the first slot or between slots");
  const first = on(840)!;
  ok(first.text === "Now: **Learn** · Quest A, until 14:25" && first.fresh, "a step's slot names the step and quest");
  ok(on(850)!.key === first.key && !on(850)!.fresh, "later in the slot: the same reminder, no sound");
  ok(on(840, new Set(["a:0"])) === null, "a step already ticked isn't announced");
  ok(on(865)!.text === "Now: **Break**, until 14:35" && on(865)!.key !== first.key, "a break is announced too");
  ok(on(24 * 60 + 5)!.text === "Now: **Call**, until 00:30", "a slot past midnight still belongs to the day");
  const open = (href: string, today = D) => routineLink(new URL(href, "http://x").searchParams, today);
  ok(JSON.stringify(open(first.href)) === '{"start":{"quest":"a","step":0}}', "its address opens that step");
  ok(open(on(865)!.href)?.start === null, "a break's address opens the routine");
  ok(
    open(first.href, "2026-12-15") === null && open("/today?tab=mistakes") === null,
    "another day's address does nothing",
  );
}

console.log("routine reminder timing");
{
  const parsed = parseRoutineFile(SAMPLE);
  const r = parsed.routine!;
  const noon = Date.parse(`${D}T12:00:00+05:30`);
  const none = new Set<string>();
  const q = r.quests[0];
  const id = stepKey(q.id, 0);
  const ask = (
    now: number,
    o: Partial<NonNullable<Parameters<typeof reminderForCurrentStep>[4]>> = {},
    saved: Parameters<typeof reminderForCurrentStep>[3] = null,
  ) => reminderForCurrentStep(r, none, D, saved, { now, log: null, ...o });
  ok(ask(noon) === null, "nothing saved and nothing known: it doesn't fire at once");
  ok(ask(noon + FIRST_REMIND_MS - 1, { since: noon }) === null, "it waits its first 20 minutes");
  ok(ask(noon + FIRST_REMIND_MS, { since: noon })?.key === `${D} ${id} 1`, "…then reminds");
  const saved = { quest: q.id, step: 0, at: noon };
  ok(ask(noon + 60_000, { since: 0 }, saved) === null, "a step just picked waits from when it was picked");
  ok(ask(noon + FIRST_REMIND_MS, { since: noon + 60_000 }, saved) !== null, "…whatever else is known");
  ok(ask(noon + 60_000, { since: noon }, { ...saved, at: 0 }) === null, "a picked step without a time waits too");
  const log: RoutineRemindLog = { date: D, lastAt: noon, count: 1, stepKey: id, stepCount: 1 };
  ok(ask(noon + REPEAT_REMIND_MS - 1, { log, since: noon - 9e6 }) === null, "a repeat waits 25 minutes");
  ok(ask(noon + REPEAT_REMIND_MS, { log, since: noon - FIRST_REMIND_MS })?.text.startsWith("Still on"), "…and says so");
  ok(ask(noon + 9e6, { log: { ...log, count: ROUTINE_REMIND_DAY_MAX }, since: noon }) === null, "a day has a limit");
  ok(ask(noon + 9e6, { since: noon, pomodoro: true }) === null, "quiet while the Focus timer runs");
  ok(ask(noon + 9e6, { since: noon, onRoutineVisible: true }) === null, "quiet on the routine itself");
  const all = new Set(stepKeys(r));
  ok(reminderForCurrentStep(r, all, D, null, { now: noon, log: null, since: 0 }) === null, "nothing left, no reminder");

  const first = waitingSince(null, `${D} ${id}`, noon);
  ok(first.at === noon, "a step starts to wait when it is first seen");
  ok(waitingSince(first.text, `${D} ${id}`, noon + 5000).at === noon, "…a reload doesn't start it again");
  ok(waitingSince(first.text, `${D} other:1`, noon + 5000).at === noon + 5000, "…another step does");
  ok(waitingSince(first.text, `2026-12-15 ${id}`, noon + 9e7).at === noon + 9e7, "…and another day");
  ok(waitingSince("rubbish", `${D} ${id}`, noon).at === noon, "a damaged note starts again");
  ok(waitingSince(`${noon + 9e9} ${D} ${id}`, `${D} ${id}`, noon).at === noon, "…and one from the future");
}
