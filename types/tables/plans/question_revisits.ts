// Table `question_revisits`: one mistake's own Revisit date (state), set by a day's "mistakes" list in Edit plan → Change
// days with JSON (docs/PLANS.md §2c). It beats the date its day gives it (plan_day_revisits, or the default) only when it
// was chosen later than that day's choice and than the question's last tick.
// PRIMARY KEY (plan_id, question_id): one date per question in a plan.

import type { IsoDate, PlanId, QuestionId } from "@/types/tables/common";

export interface QuestionRevisitRow {
  plan_id: PlanId; // → plans.id (deleting the plan deletes this)
  question_id: QuestionId; // → questions.id (deleting the question deletes this)
  revisit_on: IsoDate | null; // null = off; else the date it is due
  chosen_at: number; // when it was chosen, compared with plan_day_revisits.chosen_at and tick times
}
