// study-context.json and AGENTS.md in the export zip (lib/export/zip.ts): everything an AI chat or an agent needs to
// help the user plan their day or their whole schedule, in one file small enough to read, plus instructions that say
// what every file in the zip is for. progress.json is the whole database (for restoring) and far too long for that.
//
//   study-context.json  { format, version, about, as_of, plan, summary, today, pending, mistakes, days, activity, topics,
//                         mocks, questions }: one line per list item, so an agent can grep a question id or a date
//   AGENTS.md           the instructions (agentGuide): which file to read for what, what the context file leaves out
//                       and which table of progress.json holds it (LEFT_OUT), the app's rules, and how to hand changes
//                       back (a day patch for Edit plan's "Change days with JSON", lib/planEdit.ts parseDayPatch)
//
// Pure; the data comes from lib/db/queries/studyContext.ts. A product feature (AGENTS.md rule 9): the fields, the
// `about` text and the guide change together, and the guide's example reply must pass parseDayPatch
// and every table and column LEFT_OUT names must exist (scripts/checks/studyContext.ts). Nothing here may assume a
// particular exam. Export only: nothing imports it.

import { addDays, daysBetween, type IsoDate } from "@/lib/dates";
import type { MistakeFile } from "@/lib/mistakes";
import { DAY_KINDS, GROUP_LIMITS, LIMITS, PLAN_FORMAT, PLAN_VERSION } from "@/lib/planFile";
import { PROMPTS_DIR, type PromptEntry } from "@/lib/export/prompts";
import { clip } from "@/lib/planLinks";
import { STREAK_PART, bestStreak, streak, type HeroDay } from "@/lib/runway";
import type { Difficulty, PlanDayKind, PlanDayStatus, QuestionType, TopicRating } from "@/types/tables";

export const CONTEXT_FORMAT = "orbit-study-context";
export const CONTEXT_VERSION = 1;
export const CONTEXT_FILE = "study-context.json";
export const GUIDE_FILE = "AGENTS.md";
/** How much of a question's text the file keeps (the full text is in questions.json). */
export const CONTEXT_TEXT = 200;
/** How many submitted attempts per mock test the file lists, newest first. */
export const MOCK_ATTEMPTS = 5;

export interface ContextDay {
  date: IsoDate;
  title: string | null;
  kind: PlanDayKind;
  hours: number | null;
  note: string | null;
  status: PlanDayStatus | null; // plan_day_progress; null = nothing planned
  tasks: { text: string; done_on: IsoDate | null }[]; // the plan day it was ticked on; null = not done
  // result = the answer that ticked it on this day; done_on = the plan day that answer was given on
  questions: { id: string; result: "correct" | "incorrect" | null; done_on: IsoDate | null }[];
}

export interface ContextQuestion {
  id: string;
  topic_id: string;
  type: QuestionType;
  difficulty: Difficulty;
  marks: number;
  tags: string[];
  stem: string;
  right: number; // correct answers, practice and mocks
  wrong: number;
  skipped: number; // times shown and left unanswered
  last: "correct" | "incorrect" | null; // the latest counted answer (skips don't count)
  last_on: IsoDate | null;
  avg_ms: number | null; // average active time of its counted answers
}

export interface ContextInput {
  today: IsoDate; // the plan's today (the day ends at `dayEndsAt`, not midnight)
  time: string; // "HH:MM", India time
  dayEndsAt: number; // hour, 0–5
  lockHour: number; // today's plan can't change from this hour on; 24 = never
  todayLocked: boolean;
  revisitDays: number; // the setting revisit_days: mistakes come back this many days later unless a date is chosen
  plan: { name: string; description: string | null; starts_on: IsoDate; ends_on: IsoDate } | null;
  milestones: { name: string; date: IsoDate; note: string | null }[];
  days: ContextDay[]; // in date order
  topics: {
    id: string;
    name: string;
    subject: string;
    rating: TopicRating | null;
    tried: number; // questions answered at least once (not counting skips), practice and mocks
    right: number; // correct answers
    wrong: number;
    skipped: number; // times shown and left unanswered
  }[];
  /** What was done on each plan day (by the day's end, not midnight), in date order: only days with something done. */
  activity: {
    date: IsoDate;
    answered: number; // practice and mock answers, skips not counted
    right: number;
    wrong: number;
    skipped: number;
    ms: number; // active time on questions
    mock: number; // of the answers, how many were in mock tests
    tasks: number; // plan tasks ticked that day (on any plan day)
  }[];
  questions: ContextQuestion[]; // the practice bank: not retired, not suspended
  mocks: {
    name: string;
    minutes: number;
    questions: number;
    attempts: { date: IsoDate; score: number; max: number }[];
  }[];
  mistakes: MistakeFile | null;
}

const ABOUT =
  "Everything needed to plan my studies, written by Orbit (a study planner) when I exported my data. " +
  "Dates are YYYY-MM-DD in India time; my day ends at as_of.day_ends_at the next morning, so late-night work counts for the day before. " +
  "'today' is the day in progress. 'pending' is unfinished work on past days: it stays on its own day and is never moved automatically. " +
  "'mistakes' are questions I got wrong on a day's practice page and have not got right since, with the date I plan to redo them. " +
  "'mistakes' don't include mistakes made only in topic practice or mock tests: those questions show status 'wrong' in 'questions'. " +
  "'days' is the whole plan; dates with no entry are rest days. A day's 'questions' are linked practice questions; 'result' is the answer that ticked it on that day (null = not done there yet). " +
  "'done_on' is the day a task or question was done, so a done_on later than the day's date means it was caught up late. " +
  "'activity' is what I actually did each day: questions answered (right, wrong, skipped), minutes on questions and tasks ticked. " +
  "'topics' and 'questions' count every answer, practice and mock tests. Look up any question id in 'questions' (one per line). " +
  "'questions' holds only the start of each question; the full text is in questions.json. " +
  "AGENTS.md says what this file leaves out, where to find it, and how to hand changes back to Orbit.";

const minutes = (ms: number | null) => (ms === null ? null : Math.round(ms / 6000) / 10);
const pct = (right: number, wrong: number) => (right + wrong ? Math.round((100 * right) / (right + wrong)) : null);

/** A day's state on the export date: done, missed (a past day left unfinished; exam days never count), today,
 *  upcoming, past (a past exam day) or rest (nothing planned). */
export function contextState(d: Pick<ContextDay, "date" | "kind" | "status">, today: IsoDate): string {
  if (d.status === null) return "rest";
  if (d.date === today) return d.status === "done" ? "done" : "today";
  if (d.date > today) return "upcoming";
  if (d.status === "done") return "done";
  return d.kind === "exam" ? "past" : "missed";
}

function dayOut(d: ContextDay, today: IsoDate) {
  const done = d.tasks.filter((t) => t.done_on).length + d.questions.filter((q) => q.result).length;
  const total = d.tasks.length + d.questions.length;
  return {
    date: d.date,
    state: contextState(d, today),
    ...(total ? { done: `${done}/${total}` } : {}),
    title: d.title,
    kind: d.kind,
    ...(d.hours !== null ? { hours: d.hours } : {}),
    ...(d.note ? { note: d.note } : {}),
    tasks: d.tasks.map((t) => ({
      text: t.text,
      done: t.done_on !== null,
      ...(t.done_on ? { done_on: t.done_on } : {}),
    })),
    questions: d.questions.map((q) => ({ id: q.id, result: q.result, ...(q.done_on ? { done_on: q.done_on } : {}) })),
  };
}

/** The study-context.json object. */
export function studyContextToFile(x: ContextInput) {
  const { today } = x;
  const days = x.days.map((d) => dayOut(d, today));
  const onDays = new Map<string, IsoDate[]>();
  for (const d of x.days) for (const q of d.questions) onDays.set(q.id, [...(onDays.get(q.id) ?? []), d.date]);

  const pending = x.days
    .filter((d) => contextState(d, today) === "missed")
    .map((d) => ({
      date: d.date,
      title: d.title,
      tasks: d.tasks.filter((t) => !t.done_on).map((t) => t.text),
      questions: d.questions.filter((q) => !q.result).map((q) => q.id),
    }))
    .filter((d) => d.tasks.length || d.questions.length);

  const topicOf = new Map(x.questions.map((q) => [q.id, q.topic_id]));
  const mistakes = (x.mistakes?.questions ?? []).map((m) => ({
    id: m.id,
    topic_id: topicOf.get(m.id) ?? null,
    days: m.days,
    revisit_on: m.revisit_on,
    status: m.status,
    times_wrong: m.times_wrong,
    times_right: m.times_right,
  }));

  const bank = new Map<string, { bank: number; fresh: number; wrongNow: number; ms: number[] }>();
  for (const q of x.questions) {
    const b = bank.get(q.topic_id) ?? { bank: 0, fresh: 0, wrongNow: 0, ms: [] };
    b.bank++;
    if (!q.last) b.fresh++;
    if (q.last === "incorrect") b.wrongNow++;
    if (q.avg_ms !== null) b.ms.push(q.avg_ms);
    bank.set(q.topic_id, b);
  }
  const topics = x.topics.map((t) => {
    const b = bank.get(t.id);
    const avg = b?.ms.length ? b.ms.reduce((s, n) => s + n, 0) / b.ms.length : null;
    return {
      id: t.id,
      subject: t.subject,
      name: t.name,
      i_feel: t.rating === "no_idea" ? "no idea" : (t.rating ?? "not rated"),
      bank: b?.bank ?? 0,
      never_tried: b?.fresh ?? 0,
      wrong_now: b?.wrongNow ?? 0,
      tried: t.tried,
      accuracy: pct(t.right, t.wrong),
      ...(t.skipped ? { skipped: t.skipped } : {}),
      ...(avg !== null ? { avg_min: minutes(avg) } : {}),
    };
  });

  const hero: HeroDay[] = x.days.map((d) => ({
    on_date: d.date,
    title: d.title,
    kind: d.kind,
    status: d.status,
    tasks_total: d.tasks.length,
    tasks_done: d.tasks.filter((t) => t.done_on).length,
    questions_total: d.questions.length,
    questions_done: d.questions.filter((q) => q.result).length,
  }));
  const todayRow = x.days.find((d) => d.date === today);
  const counts = { done: 0, missed: 0, upcoming: 0 };
  for (const d of days) if (d.state in counts) counts[d.state as keyof typeof counts]++;

  return {
    format: CONTEXT_FORMAT,
    version: CONTEXT_VERSION,
    about: ABOUT,
    as_of: {
      date: today,
      time_ist: x.time,
      day_ends_at: `${String(x.dayEndsAt).padStart(2, "0")}:00`,
      today_locks_at: x.lockHour >= 24 ? "never" : `${String(x.lockHour).padStart(2, "0")}:00`,
      first_changeable_date: x.todayLocked ? addDays(today, 1) : today,
      mistakes_come_back_after_days: x.revisitDays,
    },
    plan: x.plan
      ? {
          name: x.plan.name,
          ...(x.plan.description ? { description: x.plan.description } : {}),
          starts_on: x.plan.starts_on,
          ends_on: x.plan.ends_on,
          days_left: Math.max(0, daysBetween(today, x.plan.ends_on) + 1),
          milestones: x.milestones.map((m) => ({
            name: m.name,
            date: m.date,
            in_days: daysBetween(today, m.date),
            ...(m.note ? { note: m.note } : {}),
          })),
        }
      : null,
    summary: {
      planned_days: x.days.filter((d) => d.status !== null).length,
      days_done: counts.done,
      days_missed: counts.missed,
      days_upcoming: counts.upcoming,
      streak: streak(hero, today),
      best_streak: bestStreak(hero, today),
      streak_rule: `days in a row with at least ${Math.round(STREAK_PART * 100)}% done; rest days are skipped`,
      pending_tasks: pending.reduce((n, d) => n + d.tasks.length, 0),
      pending_questions: pending.reduce((n, d) => n + d.questions.length, 0),
      mistakes_still_wrong: mistakes.length,
      mistakes_due: mistakes.filter((m) => m.status === "overdue" || m.status === "today").length,
      bank_questions: x.questions.length,
      bank_never_tried: x.questions.filter((q) => !q.last).length,
    },
    today: todayRow ? dayOut(todayRow, today) : { date: today, state: "rest" },
    pending,
    mistakes,
    days,
    activity: x.activity.map((a) => ({
      date: a.date,
      answered: a.answered,
      right: a.right,
      wrong: a.wrong,
      ...(a.skipped ? { skipped: a.skipped } : {}),
      minutes: minutes(a.ms),
      ...(a.mock ? { in_mocks: a.mock } : {}),
      tasks_ticked: a.tasks,
    })),
    topics,
    mocks: x.mocks.map((m) => ({
      name: m.name,
      minutes: m.minutes,
      questions: m.questions,
      attempts: m.attempts.slice(0, MOCK_ATTEMPTS),
    })),
    questions: x.questions.map((q) => ({
      id: q.id,
      topic_id: q.topic_id,
      type: q.type,
      difficulty: q.difficulty,
      marks: q.marks,
      ...(q.tags.length ? { tags: q.tags } : {}),
      status: q.last === null ? "never tried" : q.last === "correct" ? "right" : "wrong",
      ...(q.right || q.wrong ? { right: q.right, wrong: q.wrong } : {}),
      ...(q.skipped ? { skipped: q.skipped } : {}),
      ...(q.last_on ? { last_on: q.last_on } : {}),
      ...(q.avg_ms !== null ? { avg_min: minutes(q.avg_ms) } : {}),
      ...(onDays.has(q.id) ? { on_days: onDays.get(q.id) } : {}),
      text: clip(q.stem, CONTEXT_TEXT),
    })),
  };
}
export type StudyContextFile = ReturnType<typeof studyContextToFile>;

/** JSON with one line per top-level field and per list item: far shorter than pretty-printing, still easy to read,
 *  and an agent can grep a question id or a date and get the whole entry. Parses back to the same object. */
export function contextText(file: object): string {
  const lines = Object.entries(file).map(([k, v]) => {
    const key = JSON.stringify(k);
    if (!Array.isArray(v) || !v.length) return `  ${key}: ${JSON.stringify(v)}`;
    return `  ${key}: [\n${v.map((item) => `    ${JSON.stringify(item)}`).join(",\n")}\n  ]`;
  });
  return `{\n${lines.join(",\n")}\n}\n`;
}

/** A small valid day patch for the guide, dated from the first date that can change. */
export function exampleContextPatch(from: IsoDate) {
  return {
    format: PLAN_FORMAT,
    version: PLAN_VERSION,
    days: [
      {
        date: from,
        title: "Catch up and revise",
        kind: "study",
        hours: 3,
        tasks: ["Finish the pending exercises from last week", "Redo the mistakes due today"],
        questions: ["question-id-1", "question-id-2"],
      },
    ],
  };
}

/** What study-context.json leaves out and where an agent finds it: the file and, in progress.json, the tables with the
 *  columns to read. The check makes sure every table and column named here exists, so the guide can't drift. */
export const LEFT_OUT: {
  what: string;
  file: "questions.json" | "progress.json" | null;
  tables?: Record<string, string[]>;
  note?: string;
  /** a part the user can leave out of progress.json (lib/backup.ts BACKUP_PARTS): the row then points elsewhere */
  part?: "routines";
}[] = [
  {
    what: "A question in full: its whole text, options, the correct answer, the explanation, starter code",
    file: "questions.json",
    note: "Look it up by `id`.",
  },
  {
    what: "Mock-only questions (not in the practice bank) and which questions each mock holds",
    file: "questions.json",
    note: "Its `mocks` list.",
  },
  {
    what: "Every single answer: when it was given, right / wrong / skipped, the time spent, practice or which mock attempt",
    file: "progress.json",
    tables: { question_answers: ["question_id", "recorded_at", "outcome", "time_ms", "attempt_id"] },
    note: "The context file has per-question totals and the per-day `activity` log instead.",
  },
  {
    what: "The exact time a task or linked question was ticked (the context file has the day: `done_on`)",
    file: "progress.json",
    tables: {
      plan_task_ticks: ["task_id", "done_at"],
      plan_tasks: ["id", "day_id", "body"],
      plan_question_ticks: ["day_id", "question_id", "answer_id", "done_at"],
      plan_days: ["id", "on_date"],
    },
  },
  {
    what: "Mock attempts beyond the latest 5 submitted ones, abandoned or failed attempts, and each attempt's questions",
    file: "progress.json",
    tables: {
      mock_attempts: ["id", "mock_id", "status", "started_at", "score", "max_score"],
      mock_attempt_items: ["attempt_id", "question_id", "visited"],
    },
  },
  {
    what: "Day routines (a day broken into quests, steps and a timeline, pasted from an AI chat) and their ticked steps",
    part: "routines",
    file: "progress.json",
    tables: { day_routines: ["on_date", "routine", "saved_at"], day_routine_ticks: ["on_date", "step", "done_at"] },
    note: "`routine` is JSON text; `step` is `<quest id>:<step index from 0>`.",
  },
  {
    what: "Suspended questions (paused by the user: left out of the bank and of their days, and they can't be linked)",
    file: "progress.json",
    tables: { questions: ["id", "suspended_at", "suspend_reason"] },
  },
  {
    what: "Mistakes made only in topic practice or mock tests (`mistakes` covers a plan day's own practice page only)",
    file: null,
    note: "Use `questions` with status wrong.",
  },
];

/** A LEFT_OUT row's "Where" cell. */
function whereText(x: (typeof LEFT_OUT)[number]): string {
  const tables = Object.entries(x.tables ?? {})
    .map(([t, cols]) => `\`tables.${t}\` (${cols.join(", ")})`)
    .join("; ");
  const at = [x.file ? `\`${x.file}\`` : "", tables].filter(Boolean).join(": ");
  return [at, x.note ?? ""].filter(Boolean).join(". ");
}

/** A LEFT_OUT row's "Where" cell in this export: the routines row follows where the user put them. */
function whereIn(x: (typeof LEFT_OUT)[number], g: GuideInput): string {
  if (x.part !== "routines") return whereText(x);
  const at = [
    g.files.routines
      ? "`routines.json`: `days`, one entry per date with its `routine` and its `ticked` steps (`<quest id>:<step index from 0>`)"
      : "",
    g.routinesInProgress ? whereText(x) : "",
  ].filter(Boolean);
  return at.length ? at.join(". Also in ") : "Not in this export: the user left routines out.";
}

/** What the guide says about the zip: which files are in it, and the context file's dates. */
export interface GuideInput {
  files: {
    context: boolean;
    plan: boolean;
    mistakes: boolean;
    questions: boolean;
    stats: boolean;
    routines: boolean;
    courses?: boolean;
  };
  routinesInProgress: boolean; // progress.json holds the day routines
  today: IsoDate | null; // as_of.date of study-context.json
  firstChangeable: IsoDate | null;
  plan: { starts_on: IsoDate; ends_on: IsoDate } | null;
  prompts?: PromptEntry[]; // the prompts/ folder (lib/export/prompts.ts); none = not in this export
}

/** AGENTS.md: the instructions an AI chat or an agent reads first. */
export function agentGuide(g: GuideInput): string {
  const from = g.firstChangeable ?? g.today ?? "YYYY-MM-DD";
  const files = [
    g.files.context
      ? `| \`${CONTEXT_FILE}\` | **Start here for any planning.** The plan, today, pending work, mistakes, every day with its tasks and linked questions, what was actually done each day, topics, mock scores and the question bank, in one compact file. |`
      : "",
    g.files.plan
      ? "| `plan.json` | The plan as an `orbit-plan` file (the format Orbit imports). Only for copying or rebuilding the plan; it has no progress. |"
      : "",
    g.files.mistakes
      ? `| \`mistakes.json\` | The Mistake log on its own. Already inside \`${CONTEXT_FILE}\` ("mistakes"); read it only if you were given nothing else. |`
      : "",
    g.files.questions
      ? `| \`questions.json\` | The full question bank (full text, options, answers, explanations). Open it only to look up one question in full, for example to explain it; never read it whole. |`
      : "",
    g.files.stats
      ? `| \`stats.json\` | What Orbit's Stats page shows: accuracy, time and strength per subject and topic, the strongest and weakest topics, the last 14 days. Its \`about\` field says what each number means. ${g.files.context ? `Read it for a fuller picture of how each topic is going than \`topics\` in \`${CONTEXT_FILE}\`.` : ""} |`
      : "",
    g.files.routines
      ? "| `routines.json` | The day routines (each day broken into quests, steps and a timeline) with the steps ticked on each. Read it to see how the user actually splits a day. |"
      : "",
    g.files.courses
      ? "| `courses.json`, `courses/files/` | The Courses app: the courses the user takes or teaches, with their answers, private notes and PDFs. For restoring Orbit; read it only when the user asks about a course. |"
      : "",
    g.prompts?.length
      ? `| \`${PROMPTS_DIR}/\` | Every AI prompt Orbit gives, one \`.md\` file per task, with the \`.json\` files some of them need. See **AI prompts** below. |`
      : "",
    "| `progress.json` | The whole database, for restoring Orbit. **Never load it whole** (it is very long) and never edit it. It holds what the other files leave out (see below): pull out only the table you need. |",
  ].filter(Boolean);

  return `# Orbit export: instructions for AI agents

This folder is an export from **Orbit**, a personal study planner that runs in the browser. Its owner (the user) wants your help to plan their day or their whole study schedule. Read this file first.

## Files

| File | What it is for |
| --- | --- |
${files.join("\n")}
${
  g.files.context
    ? `
## Reading ${CONTEXT_FILE}

Each list item is on its own line, so you can search the file for a question id or a date and get the whole entry. Read every section except \`questions\` first; then look questions up by id (or by \`topic_id\`) as you need them. Its \`about\` field repeats the key meanings.

- \`as_of\`: when it was exported${g.today ? ` (${g.today})` : ""}. Treat this as "today" unless the user says otherwise; if they say the date has moved on, work from their date.
- \`plan\`: name, description (the user's own words about their goal), dates, \`days_left\`, \`milestones\` (dates the plan counts down to, \`in_days\` from \`as_of\`).
- \`summary\`: counts at a glance: days done and missed, the current and best streak, pending work, mistakes due, untried questions.
- \`today\`: the day in progress, the same shape as an entry of \`days\`.
- \`pending\`: unfinished tasks and question ids on past days, oldest first.
- \`mistakes\`: questions still wrong, with \`revisit_on\` (when the user plans to redo them) and \`status\` (overdue, today, upcoming, off). Only mistakes made on a plan day's own practice page; a question got wrong in topic practice or a mock shows status wrong in \`questions\` instead.
- \`days\`: every planned day. \`state\` is done, missed, today, upcoming, past (a past exam day) or rest. \`done\` is items done / items planned. \`tasks\` have \`text\` and \`done\`; \`questions\` have \`id\` and \`result\` (null = not done on that day). \`done_on\` is the day it was done: later than the day's own date means it was caught up late.
- \`activity\`: what the user actually did each day (only days with something done): questions \`answered\`, \`right\`, \`wrong\`, \`skipped\`, \`minutes\` on questions, \`in_mocks\`, \`tasks_ticked\`. Use it to see how much they really get through, not just what was planned.
- \`topics\`: per topic: how the user says they feel (\`i_feel\`), questions in the bank, \`never_tried\`, \`wrong_now\` (latest answer wrong), \`accuracy\` (% of answers right), \`skipped\`, \`avg_min\` (minutes per question).
- \`mocks\`: mock tests with their latest submitted scores.
- \`questions\`: the practice bank. \`status\` is never tried, right or wrong (the latest answer), \`skipped\` the times it was left unanswered, \`on_days\` the dates it is linked to, \`text\` only the start of the question.

## What ${CONTEXT_FILE} leaves out, and where to find it

| Left out | Where |
| --- | --- |
${LEFT_OUT.map((x) => `| ${x.what} | ${whereIn(x, g)} |`).join("\n")}

**Reading \`progress.json\`.** It is one long line of JSON: \`{ "format": "orbit-backup", …, "tables": { "<table>": [ {row}, … ] } }\`. Pull out only the table you need with a tool, for example \`jq '.tables.question_answers' progress.json\`, or in Python \`json.load(open("progress.json"))["tables"]["question_answers"]\`. Times are Unix milliseconds: add 5 h 30 min for India time, and remember a day ends at \`as_of.day_ends_at\` the next morning. Ids match the ones in ${CONTEXT_FILE}. If you can't run code (a plain chat), ask the user for what you need instead of reading the file.
`
    : ""
}
## How Orbit works (so your advice fits the app)

- Dates are \`YYYY-MM-DD\` in India time. A day ends in the early morning of the next day (\`as_of.day_ends_at\`), not at midnight.
- A day holds **tasks** (to-do items the user ticks) and **linked questions** (practice questions, ticked when answered on that day's practice page in Orbit). A day is done when everything on it is done.
- **Unfinished work is never moved.** It stays on its own day as pending. If the user wants to catch up, put that work on a later day yourself.
- The **streak** counts days in a row with at least ${Math.round(STREAK_PART * 100)}% done; rest days don't break it.
- A **mistake** comes back on its \`revisit_on\` date (unless the user picks one, \`as_of.mistakes_come_back_after_days\` after the day it was got wrong). Mistakes don't count towards a day being done.
- Past days, and today after \`as_of.today_locks_at\`, are locked: Orbit refuses changes to them. The first date you may change is \`as_of.first_changeable_date\`${g.firstChangeable ? ` (${g.firstChangeable})` : ""}.

## Helping the user

1. Ask what they need (today only, the next few days, or the whole schedule) and how much time they have, unless they already said.
2. Base every suggestion on the data: today's tasks and questions, pending work, mistakes due, upcoming milestones, and topics that are weak (low accuracy, many \`wrong_now\`, or \`i_feel\` shaky / no idea). Use \`avg_min\` to estimate how long questions will take, and \`activity\` to see how much the user really gets through in a day.
3. Keep the user's own plan and wording where you can; change as little as needed. Never invent question ids or dates: use only ids from \`questions\` and dates inside the plan.
4. Be honest when the plan doesn't fit the time left; offer a choice instead of quietly dropping topics.

## Handing changes back to Orbit

Editing these files changes nothing in Orbit. To change the plan, write a **day patch** and give it to the user to paste into Orbit: **Planner → Manage plan → Edit plan → Change days with JSON**. Orbit updates only the dates you list and keeps every other day.

\`\`\`json
${JSON.stringify(exampleContextPatch(from), null, 2)}
\`\`\`

- Each day: \`"date"\` (or a range: \`"from"\`, \`"to"\` and an optional \`"weekdays"\` list such as \`["mon", "wed"]\`), \`"title"\` (required, up to ${LIMITS.title} characters), \`"kind"\` (one of ${DAY_KINDS.join(", ")}; default study), \`"hours"\` (0 to 24), \`"tasks"\` (at most ${LIMITS.tasks}, each up to ${LIMITS.task} characters), \`"note"\` (up to ${LIMITS.note} characters) \`"groups"\` (optional: \`[{ "name": "…", "questions": [id, …] }]\`) and \`"questions"\` (question ids in no group; at most ${LIMITS.questions} ids in all).
- A day you list is **replaced**: give its full title, kind, hours, note and all its tasks, including the ones that stay. To keep a task's tick, repeat its text exactly.
- \`"groups"\` and \`"questions"\` set the day's linked questions in that order: the groups' ids first (a group is a short run that drills one thing, with a name of at most ${GROUP_LIMITS.words} words and never a catch-all), then the \`"questions"\` ids, in no group (the first is question 1 on the practice page). Groups are optional. Leave both out to keep the questions (and groups) already linked; write either and the day links exactly that.
- \`"mistakes"\` (ids from \`mistakes\`, each on a day after the day it was got wrong on) sets which mistakes come back on the day; a mistake taken off and put on no other day is no longer scheduled. \`"pending"\` (ids from \`pending\`, each on a day after the day it is undone on) sets which undone questions are caught up on the day; they stay on their own day, so never also put them in that day's \`"questions"\`. Both work like \`"questions"\`: leave the list out to keep the day's, and put each id on one day only.
- Only dates from \`as_of.first_changeable_date\` on${g.plan ? `, between ${g.plan.starts_on} and ${g.plan.ends_on}` : ""}. A date with no entry yet is added as a new day.
- Text may use Markdown and LaTeX between dollar signs; in JSON double every backslash (\`"$\\\\frac{a}{b}$"\`). Valid JSON only: double quotes, no comments, no trailing commas.
- Reply with the JSON in one code block so the user can copy it, after a short plain explanation of what changes.
${promptsSection(g.prompts ?? [])}`;
}

/** The "AI prompts" section: one row per file in prompts/, so an agent can find the prompt for a task. */
function promptsSection(list: PromptEntry[]): string {
  if (!list.length) return "";
  const rows = list.map(
    (e) =>
      `| \`${e.file}\` | ${e.task} | ${e.attach.length ? e.attach.map((f) => `\`${f}\``).join(", ") : "nothing"} | ${e.importTo} |`,
  );
  return `
## AI prompts (\`${PROMPTS_DIR}/\`)

Every AI prompt Orbit gives is in \`${PROMPTS_DIR}/\`, one file per task, the same text Orbit's copy buttons give (built from this export's data, so prompts with live data, such as the day patch or today's routine, are as of the export date). To do one of these tasks, open its file and follow the prompt under its header: it says what to ask the user, the exact JSON to write, and its rules. Give the user the JSON and say where it goes in Orbit (last column); never edit the other files to make a change. A user without an agent can paste the same file into any AI chat with its files attached.

| File | Task | Attach | The reply goes to |
| --- | --- | --- | --- |
${rows.join("\n")}

Fixing a single question and the "help me with this day" prompt are given per question / per day inside Orbit (question editor → **Fix question**; the copy button on a day in the Planner or on the Dashboard), so they aren't here.
`;
}
