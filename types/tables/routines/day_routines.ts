// Table `day_routines`: a day broken into quests and a timeline (content the user pasted). docs/PLANS.md §6.
// One per date, any date, plan or not. Written by an AI chat from the Routine view's prompt and checked by
// lib/routineFile.ts before it is saved.
// PRIMARY KEY (on_date)

import type { IsoDate } from "@/types/tables/common";

export interface DayRoutineRow {
  on_date: IsoDate; // PRIMARY KEY: the day it is for
  routine: string; // the checked routine as JSON text (lib/routineFile.ts Routine); read it with parseRoutineFile
  saved_at: number; // when it was last pasted
}
