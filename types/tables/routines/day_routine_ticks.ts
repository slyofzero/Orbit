// Table `day_routine_ticks`: the routine's steps ticked off (state). docs/PLANS.md §6.
// A row = that step is done. Removing the routine removes its ticks.
// PRIMARY KEY (on_date, step)

import type { IsoDate } from "@/types/tables/common";

export interface DayRoutineTickRow {
  on_date: IsoDate; // → day_routines.on_date
  step: string; // "<quest id>:<step index from 0>" (lib/routineFile.ts stepKey)
  done_at: number;
}
