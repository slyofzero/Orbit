// Table `question_answers`: one row per attempt at a question (progress, not content).
// The row is written when the question is answered, or when it is left unanswered (practice: on moving
// on; a mock: one row per visited question, on submitting).
// Coming back to a skipped question, Try again and a later sitting each make a new row (docs/STATS.md).
// How these rows become stats: docs/STATS.md.
// Mock answers are written only when the attempt is submitted.
// PRIMARY KEY (id). Indexed by (question_id, recorded_at) and (attempt_id).

import type { AnswerOutcome, AttemptId, QuestionId } from "@/types/tables/common";

export interface QuestionAnswerRow {
  id: number; // PRIMARY KEY
  question_id: QuestionId; // → questions.id
  recorded_at: number; // when it was answered, or when it was left or the mock submitted (skipped)
  outcome: AnswerOutcome; // correct | incorrect | skipped
  time_ms: number; // ACTIVE time on this attempt (a mock: summed over all visits);
  // paused when the tab is hidden or the user is idle
  attempt_id: AttemptId | null; // → mock_attempts.id for a mock answer; null = practice
}
