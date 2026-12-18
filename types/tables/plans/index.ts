// The plan tables. Content = what the plan says; state = what the user did.
//
//   plans ──< plan_days ──┬─< plan_tasks ──── plan_task_ticks          (state: 0/1 per task)
//                         ├─< plan_day_questions >── questions
//                         │        └──────── plan_question_ticks       (state: 0/1 per link)
//                         ├── plan_day_revisits                        (state: when its mistakes come back)
//                         ├─< plan_day_pending >── questions           (state: earlier undone work caught up here)
//                         └── plan_day_progress                        (state: counts + status per day)
//   plans ──< question_revisits >── questions                          (state: one mistake's own Revisit date)
//   plans ──< milestones                                                (dates the plan counts down to)
//
// Streaks and pending work are derived from these tables, never stored. Unfinished work stays on its own day
// (no carry-over). Rules: docs/PLANS.md.

export type { PlanRow } from "@/types/tables/plans/plans";
export type { PlanDayRow } from "@/types/tables/plans/plan_days";
export type { PlanTaskRow } from "@/types/tables/plans/plan_tasks";
export type { PlanDayQuestionRow } from "@/types/tables/plans/plan_day_questions";
export type { PlanTaskTickRow } from "@/types/tables/plans/plan_task_ticks";
export type { PlanQuestionTickRow } from "@/types/tables/plans/plan_question_ticks";
export type { PlanDayRevisitRow } from "@/types/tables/plans/plan_day_revisits";
export type { QuestionRevisitRow } from "@/types/tables/plans/question_revisits";
export type { PlanDayPendingRow } from "@/types/tables/plans/plan_day_pending";
export type { PlanDayProgressRow } from "@/types/tables/plans/plan_day_progress";
export type { MilestoneRow } from "@/types/tables/plans/milestones";
