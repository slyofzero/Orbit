// check.ts section: study context. Run: bun run check
import { examplePlan } from "@/lib/prompts/planPrompt";
import { exampleQuestions } from "@/lib/prompts/questionsPrompt";
import { QUERIES } from "@/lib/db/queries";
import { transaction } from "@/lib/db/sql";
import { addDays } from "@/lib/dates";
import { parseDayPatch } from "@/lib/planEdit";
import {
  CONTEXT_FILE,
  agentGuide,
  contextState,
  contextText,
  exampleContextPatch,
  type StudyContextFile,
} from "@/lib/studyContext";
import { at, bunSql, count, freshDb, ok, run } from "@/scripts/checks/helpers";

console.log("study context for AI agents (lib/studyContext.ts)");
{
  // pure rules
  const T = "2026-11-25";
  const st = (date: string, status: "done" | "partial" | "incomplete" | null, kind = "study") =>
    contextState({ date, status, kind: kind as never }, T);
  ok(
    st("2026-11-24", "partial") === "missed" &&
      st("2026-11-24", "incomplete", "exam") === "past" &&
      st("2026-11-24", "done") === "done" &&
      st(T, "partial") === "today" &&
      st(T, "done") === "done" &&
      st("2026-11-26", "incomplete") === "upcoming" &&
      st("2026-11-26", null) === "rest",
    "contextState: done, missed, past exam day, today, upcoming and rest",
  );
  const sample = { a: 1, list: [{ x: 1 }, { y: [2, 3] }], empty: [], obj: { z: "é" } };
  const text = contextText(sample);
  ok(JSON.stringify(JSON.parse(text)) === JSON.stringify(sample), "contextText: parses back to the same object");
  ok(
    text.split("\n").filter((l) => l.startsWith("    {")).length === 2,
    "…with one line per list item (so an agent can grep an id)",
  );

  // the guide's example reply passes Edit plan's checker (AGENTS.md rule 9)
  const patch = parseDayPatch(JSON.stringify(exampleContextPatch(T)));
  ok(
    patch.plan !== null && patch.errors.length === 0 && patch.plan.days[0].hasQuestions === true,
    "the guide's example day patch passes parseDayPatch, questions included",
  );
  const guide = agentGuide({
    files: { context: true, plan: true, mistakes: true, questions: false },
    today: T,
    firstChangeable: "2026-11-26",
    plan: { starts_on: "2026-11-21", ends_on: "2026-12-18" },
  });
  ok(
    guide.includes(CONTEXT_FILE) &&
      guide.includes("progress.json") &&
      !guide.includes("`questions.json` |") &&
      guide.includes("Change days with JSON") &&
      guide.includes('"date": "2026-11-26"'),
    "agentGuide: names the files there are, how to hand changes back, and dates the example from the first open day",
  );
  const blocks = [...guide.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]);
  ok(
    blocks.length === 1 && parseDayPatch(blocks[0]).errors.length === 0,
    "…and the JSON block in it passes as written",
  );
  ok(!/\bGATE\b/.test(guide), "…and assumes no particular exam");
  ok(
    !agentGuide({
      files: { context: false, plan: false, mistakes: false, questions: false },
      today: null,
      firstChangeable: null,
      plan: null,
    }).includes(`## Reading ${CONTEXT_FILE}`),
    "…without a context file, it doesn't describe one",
  );

  // from a real database
  const d = freshDb();
  const s = bunSql(d);
  const q = (name: string, p: unknown) =>
    transaction(s, () => (QUERIES as Record<string, { run: (s: unknown, p: unknown) => unknown }>)[name].run(s, p));
  const exportAt = (now: number) => (q("backup.export", { now }) as { context: StudyContextFile | null }).context;

  ok(exportAt(at(T)) === null, "no plan and no questions: no context file");

  q("pack.import", { text: JSON.stringify(exampleQuestions("topics")), fileName: "a.json", fileHash: "h1" });
  q("pack.import", { text: JSON.stringify(exampleQuestions("mocks")), fileName: "b.json", fileHash: "h2" });
  ok(exportAt(at(T))?.plan === null, "questions but no plan: a context file without a plan");

  const ids = (
    d.query("SELECT id FROM questions WHERE pool = 'practice' ORDER BY id LIMIT 3").all() as { id: string }[]
  ).map((r) => r.id);
  const plan = examplePlan("2026-11-20") as { days: { questions?: string[] }[] };
  plan.days[0].questions = ids.slice(0, 2); // the weekday study range: every weekday gets the two
  ok((q("plan.import", { text: JSON.stringify(plan) }) as { ok: boolean }).ok, "setup: a plan with linked questions");
  // Monday 23 Nov: one question right, one wrong, the first task ticked; 24 Nov untouched; today is Wed 25 Nov
  const mon = (d.query("SELECT id FROM plan_days WHERE on_date = '2026-11-23'").get() as { id: number }).id;
  const t0 = at("2026-11-23", 14);
  run(
    d,
    `INSERT INTO question_answers (question_id, recorded_at, outcome, time_ms) VALUES
       ('${ids[0]}', ${t0}, 'correct', 60000), ('${ids[1]}', ${t0}, 'incorrect', 120000)`,
  );
  run(
    d,
    `INSERT INTO plan_question_ticks SELECT ${mon}, question_id, id, recorded_at FROM question_answers
     WHERE question_id IN ('${ids[0]}', '${ids[1]}')`,
  );
  run(
    d,
    `INSERT INTO plan_task_ticks (task_id, done_at)
     SELECT id, ${t0} FROM plan_tasks WHERE day_id = ${mon} ORDER BY position LIMIT 1`,
  );
  run(
    d,
    `INSERT INTO topic_ratings (topic_id, rating, updated_at) SELECT topic_id, 'shaky', 0 FROM questions WHERE id = '${ids[1]}'`,
  );
  const mockId = (d.query("SELECT id FROM mocks LIMIT 1").get() as { id: string }).id;
  run(
    d,
    `INSERT INTO mock_attempts (id, mock_id, status, sections, minutes, started_at, ended_at, score, max_score)
     VALUES ('at_1', '${mockId}', 'submitted', '[{"name":"s"}]', 30, ${t0}, ${t0 + 1000}, 3, 5)`,
  );

  const c = exportAt(at(T, 12))!; // noon: today is locked (default lock hour 9 AM)
  ok(
    c.format === "orbit-study-context" && c.as_of.date === T && c.as_of.time_ist === "12:00",
    "as_of: the plan's today and the time in India",
  );
  ok(c.as_of.first_changeable_date === addDays(T, 1), "…past the lock hour, the first date to change is tomorrow");
  ok(exportAt(at(T, 8))!.as_of.first_changeable_date === T, "…before it, today");
  ok(exportAt(at(addDays(T, 1), 2))!.as_of.date === T, "…and at 2 AM it is still the day before (the day ends at 3)");

  ok(
    c.days.length === count(d, "SELECT count(*) AS n FROM plan_days") &&
      c.plan?.name === "Linear algebra in four weeks" &&
      c.plan.milestones.length === 2 &&
      c.plan.milestones[0].in_days === 7,
    "the plan: every day and the milestones, counted down from today",
  );
  const monday = c.days.find((x) => x.date === "2026-11-23")!;
  ok(
    monday.state === "missed" &&
      monday.done === "3/5" &&
      monday.questions.map((x) => `${x.id}:${x.result}`).join() === `${ids[0]}:correct,${ids[1]}:incorrect` &&
      monday.tasks[0].done &&
      !monday.tasks[1].done,
    "a day: its state, how much is done, its tasks with ticks and its linked questions with results, in order",
  );
  ok(c.today.date === T && c.today.state === "today" && "tasks" in c.today, "today: the day in progress");

  const pendingSql = count(
    d,
    `SELECT (SELECT count(*) FROM plan_tasks t JOIN plan_days p ON p.id = t.day_id
             WHERE p.on_date < '${T}' AND p.kind <> 'exam' AND t.id NOT IN (SELECT task_id FROM plan_task_ticks))
          + (SELECT count(*) FROM plan_day_questions l JOIN plan_days p ON p.id = l.day_id
             WHERE p.on_date < '${T}' AND p.kind <> 'exam'
               AND NOT EXISTS (SELECT 1 FROM plan_question_ticks k WHERE k.day_id = l.day_id AND k.question_id = l.question_id)) AS n`,
  );
  ok(
    c.summary.pending_tasks + c.summary.pending_questions === pendingSql &&
      c.pending.reduce((n, x) => n + x.tasks.length + x.questions.length, 0) === pendingSql &&
      c.pending[0].date === "2026-11-21",
    "pending: every undone task and question on past days, oldest day first, matching the summary",
  );
  ok(
    !c.pending.find((x) => x.date === "2026-11-23")?.questions.length,
    "…and a question answered on its day isn't pending",
  );

  ok(
    c.mistakes.length === 1 && c.mistakes[0].id === ids[1] && c.mistakes[0].days[0] === "2026-11-23",
    "mistakes: the question still wrong, with the day it belongs to",
  );
  const qs = new Map(c.questions.map((x) => [x.id, x]));
  ok(
    qs.get(ids[0])?.status === "right" &&
      qs.get(ids[1])?.status === "wrong" &&
      qs.get(ids[2])?.status === "never tried" &&
      qs.get(ids[1])?.avg_min === 2 &&
      (qs.get(ids[0])?.on_days?.length ?? 0) > 1,
    "questions: the latest result, minutes per answer and the days each is linked to",
  );
  ok(
    c.questions.length === count(d, "SELECT count(*) AS n FROM questions WHERE pool = 'practice'"),
    "…every practice question, no mock-only ones",
  );
  ok(
    c.questions.every((x) => x.text.length <= 200),
    "…each with only the start of its text",
  );
  const shaky = c.topics.find((x) => x.i_feel === "shaky");
  ok(
    shaky !== undefined && shaky.tried >= 1 && shaky.accuracy !== null,
    "topics: how I feel, how many tried and the accuracy",
  );
  ok(
    c.mocks.some((m) => m.attempts[0]?.score === 3 && m.attempts[0].max === 5 && m.attempts[0].date === "2026-11-23"),
    "mocks: the submitted scores",
  );
  ok(c.summary.streak === 0 && c.summary.days_missed >= 2, "summary: the streak and the missed days");
  ok(JSON.stringify(JSON.parse(contextText(c))) === JSON.stringify(c), "the whole file survives contextText and back");
}
