// Group 5: long, random use. Each run plays somebody using Orbit for days: a few hundred actions picked by chance (the
// same ones every time: the chance is seeded), refused ones too. All along: the database must stay sound, the stats must
// match a separate count, going back must give exactly what was there, and progress.json must carry all of it.
// Longer: FLOW_RUNS=200 bun run check. One run again: FLOW_SEED=17 bun run check.
import { ok } from "@/scripts/checks/helpers";
import { statsProblems, type Entry } from "@/scripts/checks/flows/ledger";
import {
  changed,
  day,
  form,
  goTo,
  HOUR,
  newSession,
  planFile,
  problems,
  routineFile,
  snapshot,
  TODAY,
  wait,
  withClock,
  world,
  type Snapshot,
  type World,
} from "@/scripts/checks/flows/world";

const STEPS = 160;
const RUNS = Number(process.env.FLOW_RUNS ?? (process.env.FLOW_SEED ? 1 : 10));
const FIRST = Number(process.env.FLOW_SEED ?? 1);

/** Numbers by chance, the same for the same seed (mulberry32). */
function chance(seed: number) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    n: (max: number) => Math.floor(next() * max),
    of: <T>(l: readonly T[]): T | undefined => l[Math.floor(next() * l.length)],
    yes: (p: number) => next() < p,
  };
}

/** One run. Returns what went wrong (empty = nothing), how often each kind of action did something, and how many kinds there are. */
function play(seed: number): { wrong: string[]; done: Map<string, number>; all: number } {
  const c = chance(seed);
  const o: World = world();
  let log: Entry[] = [];
  let today = 0; // days after TODAY
  const wrong: string[] = [];
  const done = new Map<string, number>();
  const points = new Map<number, { data: Snapshot; log: Entry[] }>(); // what each restore point must bring back
  const ids = (q: string) => o.rows<{ id: string }>(`SELECT ${q}`).map((r) => r.id);
  const question = () => c.of(ids("id FROM v_questions WHERE retired_at IS NULL"));
  const practice = () =>
    c.of(ids("id FROM v_questions WHERE retired_at IS NULL AND suspended_at IS NULL AND pool = 'practice'"));
  const anyDay = () => c.of(ids("d.id AS id FROM v_days d JOIN v_active_plan p ON p.id = d.plan_id"));
  const now = () => ({ today: day(today), hour: HOUR });
  const outcome = () => c.of(["correct", "correct", "incorrect", "skipped"] as const)!;
  const mock = () => c.of(o.do("manage.mocks"))?.id;
  const open = () => ids("id FROM mock_attempts WHERE status = 'in_progress'")[0];
  const note = (q: string, x: Entry["outcome"], ms: number, m = false) =>
    log.push({ q, outcome: x, ms, at: Date.now(), mock: m });

  /** What a person can do; true = it did something, false = nothing to do it with, or refused. */
  const actions: Record<string, () => unknown> = {
    answer: () => {
      const q = question();
      if (!q) return false;
      const [x, ms] = [outcome(), c.n(90_000)];
      const on = c.of([{}, { day: day(today) }, { day: day(today - 1) }, { catchUp: day(6) }])!;
      if (!o.do("question.record", { answers: [{ questionId: q, outcome: x, timeMs: ms }], ...on })) return false;
      note(q, x, ms);
      return true;
    },
    "answer the day": () => {
      const list = o
        .do("question.day", { date: day(today), today: day(today) })
        .items.filter((i) => !i.question.suspended_at);
      if (!list.length) return false;
      const answers = list.map((i) => ({ questionId: i.question.id, outcome: outcome(), timeMs: c.n(5000) }));
      o.do("question.record", { answers, day: day(today) });
      for (const a of answers) note(a.questionId, a.outcome, a.timeMs);
      return true;
    },
    "tick a task": () => {
      const t = c.of(ids("id FROM v_day_tasks"));
      return !!t && (o.do("plan.tickTask", { taskId: t, done: c.yes(0.7) }), true);
    },
    "tick a day": () => {
      const d = anyDay();
      return !!d && (o.do("plan.tickDay", { dayId: d, done: c.yes(0.7) }), true);
    },
    "edit a day": () => {
      const d = anyDay();
      if (!d) return false;
      const e = o.do("plan.editDay", { dayId: d })!;
      const tasks = [
        ...e.tasks.filter(() => c.yes(0.7)),
        ...(c.yes(0.5) ? [{ id: null, body: `Task ${c.n(99)}` }] : []),
      ];
      const questions = [
        ...e.questions.map((q) => q.id).filter(() => c.yes(0.7)),
        ...(c.yes(0.5) ? [question()!] : []),
      ].filter(Boolean);
      if (c.yes(0.5)) questions.reverse();
      return o.do("plan.saveDay", {
        ...now(),
        dayId: d,
        form: {
          title: `Day ${c.n(99)}`,
          kind: c.of(["study", "light", "crunch"] as const)!,
          hours: String(c.n(9)),
          note: "",
          tasks,
          questions,
        },
      }).ok;
    },
    "add a day": () => o.do("plan.addDay", { date: day(today + c.n(12)) }).ok,
    "delete a day": () => {
      const d = anyDay();
      return !!d && o.do("plan.deleteDay", { ...now(), dayId: d }).ok;
    },
    "change days with JSON": () =>
      o.do("plan.applyPatch", {
        ...now(),
        text: JSON.stringify({
          days: [
            {
              date: day(today + c.n(10)),
              title: "By JSON",
              kind: "study",
              tasks: ["Read", `Do ${c.n(9)}`],
              questions: [practice(), practice()].filter(Boolean),
              ...(c.yes(0.5)
                ? {
                    pending: o
                      .do("planner.pending", { today: day(today) })!
                      .days.flatMap((d) => d.questions.map((q) => q.id))
                      .slice(0, 2),
                  }
                : {}),
            },
          ],
        }),
      }).ok,
    "link questions": () =>
      o.do("plan.applyLinks", {
        ...now(),
        text: JSON.stringify({
          days: [0, 1, 2].map((n) => ({
            date: day(today + n),
            groups: [{ name: "Set one", questions: [practice()] }],
            questions: [practice()],
          })),
        }),
      }).ok,
    "unlink a day": () => {
      const d = anyDay();
      const r = d ? o.do("plan.unlinkDay", { ...now(), dayId: d }) : null;
      if (!r?.ok) return false;
      if (c.yes(0.6)) o.do("plan.relinkDay", { ...now(), ...r });
      return true;
    },
    "load a plan": () =>
      o.do("plan.import", {
        text: JSON.stringify({
          ...planFile(
            (l) =>
              o.rows<{ id: string }>("SELECT id FROM questions WHERE stem LIKE ?", `Question ${l}%`)[0]?.id ?? "q_gone",
          ),
          name: `Plan ${c.n(99)}`,
        }),
      }).ok,
    milestone: () => o.do("milestone.add", { form: { name: `M${c.n(99)}`, date: day(c.n(15)), note: "" } }).ok,
    "reset milestones": () => o.do("milestone.reset").ok,
    routine: () =>
      o.do("routine.save", {
        date: day(today),
        text: JSON.stringify(
          routineFile(
            (l) =>
              o.rows<{ id: string }>("SELECT id FROM questions WHERE stem LIKE ?", `Question ${l}%`)[0]?.id ?? "q_gone",
            day(today),
          ),
        ),
      }).ok,
    "tick a routine step": () =>
      o.do("routine.tick", { date: day(today), step: c.of(["learn:0", "learn:1", "review:0"])!, done: c.yes(0.7) }).ok,
    "remove a routine": () => {
      const r = o.do("routine.remove", { date: day(today) });
      return !!r && (c.yes(0.5) ? o.do("routine.restore", r) : true);
    },
    bookmark: () => {
      const q = question();
      return !!q && o.do("bookmark.save", { id: q, note: c.yes(0.5) ? "why" : null }).ok;
    },
    unbookmark: () => {
      const q = c.of(o.do("bookmark.list"));
      return !!q && o.do("bookmark.remove", { id: q.id }).ok;
    },
    suspend: () => {
      const q = question();
      return !!q && o.do("manage.suspendQuestion", { id: q, reason: c.of(["wrong", "other"] as const)! }).ok;
    },
    "bring back": () => {
      const q = c.of(ids("question_id AS id FROM question_suspensions"));
      return !!q && o.do("manage.restoreQuestion", { id: q }).ok;
    },
    "delete a question": () => {
      const q = c.yes(0.5) ? question() : undefined;
      return !!q && (o.do("manage.removeQuestion", { id: q }), true);
    },
    "add a question": () =>
      o.do("manage.saveQuestion", {
        id: null,
        form: form(o, {
          text: `New ${c.n(500)}`,
          tags: c.yes(0.5) ? "new" : "",
          difficulty: c.of(["easy", "medium", "hard"] as const)!,
        }),
        target: c.yes(0.3) && mock() ? { mockId: mock()!, sectionId: null, newSection: `S${c.n(99)}` } : null,
      }).ok,
    "edit a question": () => {
      const q = c.of(
        ids(
          "q.id AS id FROM v_questions q JOIN question_mcq m ON m.question_id = q.id WHERE q.retired_at IS NULL AND q.pool = 'practice'",
        ),
      );
      return (
        !!q &&
        o.do("manage.saveQuestion", {
          id: q,
          form: form(o, {
            text: `Edited ${c.n(500)}`,
            topicId: o.topic(c.of(["Vectors", "Matrices", "Sorting"])!),
            difficulty: "hard",
          }),
          target: null,
        }).ok
      );
    },
    "start a test": () => {
      const m = mock();
      return (
        !!m &&
        !open() &&
        o.n(
          "SELECT count(*) FROM mock_items i JOIN mock_sections s ON s.id = i.section_id JOIN v_questions q ON q.id = i.question_id WHERE q.suspended_at IS NULL AND s.mock_id = ?",
          m,
        ) > 0 &&
        !!o.do("mock.start", { mockId: m })
      );
    },
    "short test": () => {
      const m = open() ? null : o.do("mock.build", { kind: c.of(["quick", "weak"] as const)! });
      return !!m && !!o.do("mock.start", { mockId: m });
    },
    "answer in a test": () => {
      const a = open();
      if (!a) return false;
      const items = o.do("mock.attempt", { attemptId: a }).items.filter(() => c.yes(0.5));
      return o.do("mock.save", {
        attemptId: a,
        items: items.map((i) => ({
          questionId: i.question.id,
          visited: true,
          marked: c.yes(0.2),
          timeMs: c.n(60_000),
          response:
            i.question.type === "mcq" || i.question.type === "msq"
              ? { choice: c.yes(0.8) ? [c.n(2)] : null, typed: null }
              : { choice: null, typed: c.of(["10", "7", "Rank", "", "nonsense"])! },
        })),
      });
    },
    "submit a test": () => {
      const a = open();
      if (!a) return false;
      const items = o.do("mock.attempt", { attemptId: a }).items;
      o.do("mock.submit", { attemptId: a, times: {} });
      const marked = new Map(o.do("mock.attempt", { attemptId: a }).items.map((i) => [i.question.id, i]));
      const at = Date.now() - 1; // the submit's own moment: reading it back moved the clock on
      for (const i of items) {
        if (!i.item.visited) continue;
        const given = i.item.choice !== null || i.item.typed !== null;
        const right = (marked.get(i.question.id)!.item.marks ?? 0) > 0;
        log.push({
          q: i.question.id,
          ms: i.item.time_ms,
          at,
          mock: true,
          outcome: !given || i.question.type === "code" ? "skipped" : right ? "correct" : "incorrect",
        });
      }
      return true;
    },
    "quit a test": () => {
      const a = open();
      return !!a && c.yes(0.3) && o.do("mock.end", { attemptId: a, status: "abandoned", times: {} });
    },
    "delete a mock": () => {
      const m = c.yes(0.2) ? mock() : undefined;
      return !!m && o.do("manage.removeMock", { id: m }).ok;
    },
    "add a mock": () => o.do("manage.addMock", { name: `Paper ${c.n(99)}`, minutes: "30" }).ok,
    "reset practice": () => {
      const q = question();
      if (!q || !c.yes(0.4)) return false;
      o.do("question.resetPractice", { questionIds: [q] });
      log = log.filter((e) => e.mock || e.q !== q);
      return true;
    },
    "clear stats": () => c.yes(0.1) && (o.do("stats.clear"), (log = []), true),
    "when mistakes come back": () => {
      const d = anyDay();
      return !!d && d.slice(-10) < day(14) && o.do("mistakes.revisit", { dayId: d, on: c.yes(0.8) ? day(15) : null });
    },
    "a pile of mistakes comes back": () => {
      const ids = o.do("mistakes.log").days.flatMap((d) => d.questions.map((q) => q.id));
      return (
        ids.length > 0 &&
        o.do("mistakes.bringBack", { dates: ids.map((id) => ({ id, on: c.yes(0.8) ? day(c.n(20)) : null })) })
      );
    },
    "a setting": () =>
      o.do(
        "settings.set",
        c.of([
          { key: "revisit_days", value: String(1 + c.n(9)) },
          { key: "name", value: `N${c.n(9)}` },
          { key: "lock_hour", value: c.of(["", "24", "6"])! },
        ])!,
      ).ok,
    "rate a topic": () =>
      !!o.do("manage.rateTopic", { id: o.topic("Vectors"), rating: c.of(["know", "shaky", "no_idea"] as const)! }),
    "the next day": () => today < 12 && c.yes(0.4) && (today++, goTo(day(today), 8 + c.n(12)), true),
  };
  const names = Object.keys(actions);
  let last = "";
  const fail = (step: number, what: string) => wrong.push(`seed ${seed}, step ${step} (${last}): ${what}`);

  for (let step = 1; step <= STEPS && !wrong.length; step++) {
    wait(c.n(200_000));
    const before = { data: snapshot(o), log: [...log] };
    const top = o.n("SELECT coalesce(max(id), 0) FROM restore_points");
    if (c.yes(0.04) && points.size) {
      last = "going back";
      const p = c.of(o.do("restore.list").points);
      if (p && points.has(p.id)) {
        const want = points.get(p.id)!;
        const r = o.do("restore.rollback", { id: p.id });
        const off = changed(want.data, snapshot(o));
        if (!r.ok || off.length) fail(step, `not what was there: ${off.join(" ")}`);
        log = [...want.log];
        done.set(last, (done.get(last) ?? 0) + 1);
      }
    } else {
      last = c.of(names)!;
      try {
        if (actions[last]()) done.set(last, (done.get(last) ?? 0) + 1);
      } catch (e) {
        fail(step, String(e));
        break;
      }
    }
    // the first new restore point holds what was there before this step
    const made = o.rows<{ id: number; kind: string }>(
      "SELECT id, kind FROM restore_points WHERE id > ? ORDER BY id",
      top,
    )[0];
    if (made) points.set(made.id, before);
    if (step % 8 === 0 || step === STEPS) {
      for (const p of [...problems(o), ...statsProblems(o, log, day(today))]) fail(step, p);
    }
  }
  if (!wrong.length) {
    last = "progress.json";
    const file = o.progress();
    const there = newSession(file);
    if (there.progress() !== file) fail(STEPS, "exporting it again gives another file");
    for (const p of [
      ...problems(there),
      ...statsProblems(Object.setPrototypeOf(there, Object.getPrototypeOf(o)) as World, log, day(today)),
    ])
      fail(STEPS, `in a new session: ${p}`);
  }
  return { wrong, done, all: names.length };
}

console.log(`flows 5: ${RUNS} random runs of ${STEPS} actions`);
withClock(() => {
  const total = new Map<string, number>();
  let kinds = 0;
  for (let seed = FIRST; seed < FIRST + RUNS; seed++) {
    goTo(TODAY);
    const { wrong, done, all } = play(seed);
    kinds = all;
    for (const [k, n] of done) total.set(k, (total.get(k) ?? 0) + n);
    ok(
      !wrong.length,
      `run ${seed}: sound all along, stats right, carried over${wrong.length ? ` [${wrong.slice(0, 4).join("; ")}]` : ""}`,
    );
  }
  if (RUNS >= 10) {
    ok(
      total.size === kinds + 1,
      `every kind of action really happened (${total.size}, ${[...total.values()].reduce((a, b) => a + b, 0)} in all)`,
    );
  }
  if (process.env.FLOW_COUNTS) console.log(Object.fromEntries(total));
});
