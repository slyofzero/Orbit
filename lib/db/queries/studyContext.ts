// What study-context.json is made from (lib/studyContext.ts): the active plan with every day's tasks and linked
// questions and their ticks, the topics, the practice bank with its stats, mock scores and the Mistake log.
// Read by `backup.export` (lib/db/queries/backup.ts), so it is part of every Export progress and daily backup.

import { dayLock } from "@/lib/dashboard";
import { planClock, type IsoDate } from "@/lib/dates";
import { mistakeFile } from "@/lib/db/queries/mistakes";
import { settingsIn } from "@/lib/db/queries/settings";
import type { Sql, TableName } from "@/lib/db/sql";
import type { ContextDay, ContextInput, ContextQuestion } from "@/lib/studyContext";
import type { Difficulty, PlanDayKind, PlanDayStatus, QuestionType, TopicRating } from "@/types/tables";

/** Every table studyContextInput reads (for the query that calls it). */
export const CONTEXT_TABLES: readonly TableName[] = [
  "plans",
  "plan_days",
  "plan_day_progress",
  "plan_tasks",
  "plan_task_ticks",
  "plan_day_questions",
  "plan_question_ticks",
  "plan_day_revisits",
  "milestones",
  "questions",
  "question_answers",
  "question_stats",
  "question_tags",
  "tags",
  "topics",
  "topic_ratings",
  "subjects",
  "mocks",
  "mock_sections",
  "mock_items",
  "mock_attempts",
  "settings",
];

/** Most practice questions the file lists (the "every list has a LIMIT" rule: this one is just large). */
const MAX_QUESTIONS = 50_000;
const IST_MS = 330 * 60_000;
/** Time of day in India, "HH:MM" (display only: day logic uses planClock). */
const istTime = (now: number) => new Date(now + IST_MS).toISOString().slice(11, 16);
/** A timestamp column as an India-time date. */
const istDate = (col: string) => `date(${col} / 1000, 'unixepoch', '+330 minutes')`;

/** The context file's data at `now`, or null when there is neither a plan nor a question to plan with. */
export function studyContextInput(sql: Sql, now: number): ContextInput | null {
  const s = settingsIn(sql);
  const dayEndsAt = Number(s.day_ends_at);
  const lockHour = Number(s.lock_hour);
  const { today, hour } = planClock(now, dayEndsAt);

  const plan = sql.get<{ id: string; name: string; description: string | null; starts_on: IsoDate; ends_on: IsoDate }>(
    "SELECT id, name, description, starts_on, ends_on FROM plans WHERE is_active = 1",
  );

  const days: ContextDay[] = [];
  let milestones: ContextInput["milestones"] = [];
  if (plan) {
    const byId = new Map<number, ContextDay>();
    for (const d of sql.all<{
      id: number;
      on_date: IsoDate;
      title: string | null;
      kind: PlanDayKind;
      hours: number | null;
      note: string | null;
      status: PlanDayStatus | null;
    }>(
      `SELECT d.id, d.on_date, d.title, d.kind, d.hours, d.note, p.status
       FROM plan_days d LEFT JOIN plan_day_progress p ON p.day_id = d.id
       WHERE d.plan_id = ? ORDER BY d.on_date LIMIT 2000`,
      [plan.id],
    )) {
      const day: ContextDay = {
        date: d.on_date,
        title: d.title,
        kind: d.kind,
        hours: d.hours,
        note: d.note,
        status: d.status ?? null,
        tasks: [],
        questions: [],
      };
      byId.set(d.id, day);
      days.push(day);
    }
    for (const t of sql.all<{ day_id: number; body: string; done: number }>(
      `SELECT t.day_id, t.body, k.task_id IS NOT NULL AS done
       FROM plan_tasks t JOIN plan_days d ON d.id = t.day_id LEFT JOIN plan_task_ticks k ON k.task_id = t.id
       WHERE d.plan_id = ? ORDER BY t.position, t.id LIMIT 50000`,
      [plan.id],
    ))
      byId.get(t.day_id)?.tasks.push({ text: t.body, done: t.done === 1 });
    for (const l of sql.all<{ day_id: number; question_id: string; outcome: "correct" | "incorrect" | null }>(
      `SELECT l.day_id, l.question_id, a.outcome
       FROM plan_day_questions l JOIN plan_days d ON d.id = l.day_id
       LEFT JOIN plan_question_ticks k ON k.day_id = l.day_id AND k.question_id = l.question_id
       LEFT JOIN question_answers a ON a.id = k.answer_id
       WHERE d.plan_id = ? ORDER BY l.position, l.question_id LIMIT 200000`,
      [plan.id],
    ))
      byId.get(l.day_id)?.questions.push({ id: l.question_id, result: l.outcome ?? null });
    milestones = sql.all<{ name: string; date: IsoDate; note: string | null }>(
      "SELECT name, on_date AS date, note FROM milestones WHERE plan_id = ? ORDER BY on_date LIMIT 100",
      [plan.id],
    );
  }

  const topics = sql.all<{
    id: string;
    name: string;
    subject: string;
    rating: TopicRating | null;
    tried: number;
    right: number;
    wrong: number;
  }>(
    `SELECT t.id, t.name, s.name AS subject, r.rating,
            coalesce((SELECT count(*) FROM questions q JOIN question_stats st ON st.question_id = q.id
                      WHERE q.topic_id = t.id AND q.retired_at IS NULL AND st.correct + st.incorrect > 0), 0) AS tried,
            coalesce((SELECT sum(st.correct) FROM questions q JOIN question_stats st ON st.question_id = q.id
                      WHERE q.topic_id = t.id AND q.retired_at IS NULL), 0) AS "right",
            coalesce((SELECT sum(st.incorrect) FROM questions q JOIN question_stats st ON st.question_id = q.id
                      WHERE q.topic_id = t.id AND q.retired_at IS NULL), 0) AS wrong
     FROM topics t JOIN subjects s ON s.id = t.subject_id LEFT JOIN topic_ratings r ON r.topic_id = t.id
     WHERE t.retired_at IS NULL ORDER BY s.position, s.name, t.position, t.name LIMIT 5000`,
  );

  const questions = sql
    .all<{
      id: string;
      topic_id: string;
      type: QuestionType;
      difficulty: Difficulty;
      marks: number;
      tags: string | null;
      stem: string;
      right: number;
      wrong: number;
      last: "correct" | "incorrect" | null;
      last_on: IsoDate | null;
      avg_ms: number | null;
    }>(
      `SELECT q.id, q.topic_id, q.type, q.difficulty, q.marks, substr(q.stem, 1, 1000) AS stem,
              (SELECT group_concat(g.name, ',') FROM question_tags qt JOIN tags g ON g.id = qt.tag_id
               WHERE qt.question_id = q.id) AS tags,
              coalesce(st.correct, 0) AS "right", coalesce(st.incorrect, 0) AS wrong,
              (SELECT a.outcome FROM question_answers a WHERE a.question_id = q.id AND a.outcome <> 'skipped'
               ORDER BY a.recorded_at DESC, a.id DESC LIMIT 1) AS last,
              (SELECT ${istDate("max(a.recorded_at)")} FROM question_answers a
               WHERE a.question_id = q.id AND a.outcome <> 'skipped') AS last_on,
              (SELECT avg(a.time_ms) FROM question_answers a
               WHERE a.question_id = q.id AND a.outcome <> 'skipped' AND a.time_ms > 0) AS avg_ms
       FROM questions q LEFT JOIN topics t ON t.id = q.topic_id LEFT JOIN subjects s ON s.id = t.subject_id
       LEFT JOIN question_stats st ON st.question_id = q.id
       WHERE q.pool = 'practice' AND q.retired_at IS NULL AND q.suspended_at IS NULL
       ORDER BY s.position, s.name, t.position, t.name, q.rowid LIMIT ${MAX_QUESTIONS}`,
    )
    .map(
      (q): ContextQuestion => ({
        ...q,
        tags: q.tags ? q.tags.split(",") : [],
        last: q.last ?? null,
        last_on: q.last_on ?? null,
      }),
    );

  if (!plan && !questions.length) return null;

  const mocks = sql
    .all<{ id: string; name: string; minutes: number; questions: number }>(
      `SELECT m.id, m.name, m.minutes,
              (SELECT count(*) FROM mock_items i JOIN mock_sections ms ON ms.id = i.section_id WHERE ms.mock_id = m.id)
                AS questions
       FROM mocks m WHERE m.retired_at IS NULL ORDER BY m.position, m.name LIMIT 500`,
    )
    .map((m) => ({
      name: m.name,
      minutes: m.minutes,
      questions: m.questions,
      attempts: sql.all<{ date: IsoDate; score: number; max: number }>(
        `SELECT ${istDate("started_at")} AS date, score, max_score AS max FROM mock_attempts
         WHERE mock_id = ? AND status = 'submitted' AND score IS NOT NULL ORDER BY started_at DESC LIMIT 5`,
        [m.id],
      ),
    }));

  return {
    today,
    time: istTime(now),
    dayEndsAt,
    lockHour,
    todayLocked: dayLock(today, today, hour, lockHour) === "locked",
    plan: plan
      ? { name: plan.name, description: plan.description, starts_on: plan.starts_on, ends_on: plan.ends_on }
      : null,
    milestones,
    days,
    topics,
    questions,
    mocks,
    mistakes: plan ? mistakeFile(sql, today) : null,
  };
}
