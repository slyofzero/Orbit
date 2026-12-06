// One-time repair that goes with schema version 2 (db/migrations/002-ticks-from-day-page.sql). Version 1 never ticked
// a day's questions when they were answered before that day. Old answers don't say which page they came from, so this
// only counts a practice answer given on the date just before the day, and not when that date had the same question
// itself: anything older is likelier an earlier round of a question the plan repeats for revision. It ticks with the
// latest such answer and only adds ticks. Runs when a version-1 database is upgraded and when a version-1 backup is
// restored (`backup.import`). Shipped with a migration: never edit it.

export const EARLY_TICKS_SQL = `
INSERT INTO plan_question_ticks (day_id, question_id, answer_id, done_at)
  SELECT l.day_id, l.question_id, a.id, a.recorded_at
  FROM plan_day_questions l
  JOIN plan_days d ON d.id = l.day_id
  JOIN question_answers a ON a.id = (
    SELECT x.id FROM question_answers x
    WHERE x.question_id = l.question_id AND x.attempt_id IS NULL AND x.outcome <> 'skipped'
      AND date(x.recorded_at / 1000, 'unixepoch', '+330 minutes') = date(d.on_date, '-1 day')
    ORDER BY x.recorded_at DESC, x.id DESC LIMIT 1)
  WHERE NOT EXISTS (SELECT 1 FROM plan_question_ticks k WHERE k.day_id = l.day_id AND k.question_id = l.question_id)
    AND NOT EXISTS (SELECT 1 FROM plan_day_questions l2 JOIN plan_days d2 ON d2.id = l2.day_id
                    WHERE l2.question_id = l.question_id AND d2.plan_id = d.plan_id
                      AND d2.on_date = date(d.on_date, '-1 day'));
`;
