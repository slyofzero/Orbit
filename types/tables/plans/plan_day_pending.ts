// Table `plan_day_pending`: a question left undone on an earlier day, put on this day to catch up (state), set by a day's
// "pending" list in Edit plan → Change days with JSON (docs/PLANS.md §2c). It stays linked to its own day and doesn't count
// on this one; answering it on this day's catch-up page (/practice/day?date=&pending=1) ticks it on its own day.
// PRIMARY KEY (day_id, question_id). A question is on one day's list at most (kept so by the patch).

import type { PlanDayId, QuestionId } from "@/types/tables/common";

export interface PlanDayPendingRow {
  day_id: PlanDayId; // → plan_days.id: the day it is caught up on
  question_id: QuestionId; // → questions.id
  position: number; // REAL, same as plan_day_questions.position
}
