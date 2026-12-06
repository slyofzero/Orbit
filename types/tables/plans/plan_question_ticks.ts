// Table `plan_question_ticks`: linked questions that got done (state). No row = not done.
// Written automatically, never by hand: when a question gets a correct or incorrect answer
// (skipped doesn't count) on a plan day's own practice page, its link on that day is ticked,
// whether the day is past, today or in the future (`question.record`). Answers given anywhere
// else (the Practice tab, mocks, another day's page) don't tick it.
// PRIMARY KEY (day_id, question_id): matches plan_day_questions.

import type { PlanDayId, QuestionId } from "@/types/tables/common";

export interface PlanQuestionTickRow {
  day_id: PlanDayId; // → plan_day_questions (deleting the link deletes the tick)
  question_id: QuestionId;
  answer_id: number; // → question_answers.id: the answer that ticked it (correct or not)
  done_at: number; // = that answer's recorded_at
}
