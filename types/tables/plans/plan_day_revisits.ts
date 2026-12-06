// Table `plan_day_revisits`: when a day's mistakes come back (state). No row = the default, 3 days later.
// Set with "Revisit" in the day's Mistake log. The mistakes are worked out from the answers, never stored.
// PRIMARY KEY (day_id): one date per day.

import type { IsoDate, PlanDayId } from "@/types/tables/common";

export interface PlanDayRevisitRow {
  day_id: PlanDayId; // → plan_days.id: the day the questions were got wrong on (deleting the day deletes this)
  revisit_on: IsoDate | null; // null = off; else the later date whose Mistake log shows them too; may be a rest day
  chosen_at: number; // when it was chosen: for a question on several days, the newest choice or tick decides
}
