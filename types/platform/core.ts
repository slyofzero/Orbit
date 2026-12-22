// The shared core tables of the Orbit platform database (db/platform/core.sql): what every app uses.
// Same rules as types/tables/ (one type per table, field names are the column names, arrays and booleans as the app
// sees them). A table that didn't change is re-exported from there. Why it looks like this: docs/PLATFORM_DATABASE.md.
//
//   apps ──┬── app_setups                                   (state: turned on, onboarded)
//          ├─< item_kinds ──< items ──┬─< item_tags >── tags
//          │                          ├─< item_files >── files
//          │                          └─< item_links >── items
//          ├─< plans ──┬─< plan_days ── plan_day_progress    (state: counts + status per day)
//          │           └─< milestones
//          └─< tasks ──┬── task_ticks                        (state: ticked by hand)
//                      └── task_steps                        (state: done by its steps, written by its app)

import type { IsoDate, PlanDayStatus, PlanId } from "@/types/tables/common";

export type { DayRoutineRow, DayRoutineTickRow } from "@/types/tables/routines";
export type { SettingRow } from "@/types/tables/settings";

/** `exam`, later `documents`, `assignments`… → apps.id */
export type AppId = string;
/** Opaque, prefixed by what it is (`mk_…`, `pk_…`) → items.id; the app's own table has the same id. */
export type ItemId = string;
/** `tg_…` → tags.id */
export type TagId = string;
/** `tk_…` → tasks.id */
export type TaskId = string;
/** `<plan id>@<date>`, never stored: made from the two → plan_days.id */
export type DayId = string;
/** `ms_…` → milestones.id */
export type MilestoneId = string;
/** SHA-256 based name of a file → files.hash */
export type FileHash = string;

// Table `apps`: the apps this Orbit has (content). Each app's own .sql file adds its row.
// PRIMARY KEY (id)
export interface AppRow {
  id: AppId; // PRIMARY KEY: also the app's route
  name: string;
  position: number;
}

// Table `app_setups`: the apps the user turned on (state). No row = off.
// PRIMARY KEY (app_id)
export interface AppSetupRow {
  app_id: AppId; // → apps.id
  turned_on_at: number;
  onboarded_at: number | null; // null = its own onboarding is not finished
}

// Table `item_kinds`: the kinds of item each app has (content). Added by the app's own .sql file.
// PRIMARY KEY (app_id, kind)
export interface ItemKindRow {
  app_id: AppId; // → apps.id
  kind: string;
  name: string; // in words, e.g. "Mock test"
}

// Table `items`: one row per thing an app holds that can be found, tagged, linked or planned (content). The details are
// in the app's own table, under the same id.
// PRIMARY KEY (id)
export interface ItemRow {
  id: ItemId; // PRIMARY KEY
  app_id: AppId; // with kind → item_kinds; neither can change
  kind: string;
  name: string;
  position: number; // REAL: order among its kind
  legacy_id: string | null; // v2 ID, never shown in the UI
  created_at: number;
  updated_at: number;
  retired_at: number | null; // set = hidden, kept for history
}

// Table `tags`: tag names, shared by every app (content).
// PRIMARY KEY (id). UNIQUE (name), ignoring case.
export interface TagRow {
  id: TagId; // PRIMARY KEY
  name: string;
}

// Table `item_tags`: which tags an item has (content).
// PRIMARY KEY (item_id, tag_id)
export interface ItemTagRow {
  item_id: ItemId; // → items.id
  tag_id: TagId; // → tags.id
}

// Table `item_links`: two items that go together, across apps (content). Kept once, whichever side it was made from.
// PRIMARY KEY (from_id, to_id)
export interface ItemLinkRow {
  from_id: ItemId; // → items.id
  to_id: ItemId; // → items.id
  added_at: number;
}

// Table `files`: one row per distinct picture, PDF or other file, stored once however many things use it (content).
// PRIMARY KEY (hash)
export interface FileRow {
  hash: FileHash; // PRIMARY KEY: content hash; the name used in img:<hash>
  mime: string; // 'image/png', 'application/pdf', …
  size: number; // bytes
  width: number | null; // pictures only
  height: number | null;
  added_at: number;
  bytes: Uint8Array; // last on purpose: listing files never loads them
}

// Table `item_files`: the files attached to an item (content).
// PRIMARY KEY (item_id, hash)
export interface ItemFileRow {
  item_id: ItemId; // → items.id
  hash: FileHash; // → files.hash
  name: string; // the file name the user sees
  position: number;
}

// Table `plans`: one row per plan (content). Dates inside it with no plan_days row are rest days.
// PRIMARY KEY (id). At most one row per app has is_active = 1.
export interface PlanRow {
  id: PlanId; // PRIMARY KEY
  app_id: AppId; // → apps.id
  name: string;
  description: string | null;
  starts_on: IsoDate;
  ends_on: IsoDate; // >= starts_on
  is_active: boolean;
  created_at: number;
  updated_at: number;
  original_milestones: { name: string; short: string | null; date: IsoDate; note: string | null }[] | null;
}

// Table `plan_days`: one row per date that has something planned (content). It has no id of its own.
// PRIMARY KEY (plan_id, on_date)
export interface PlanDayRow {
  plan_id: PlanId; // → plans.id
  on_date: IsoDate; // between plans.starts_on and plans.ends_on
  title: string | null;
  note: string | null;
  hours: number | null; // null = not given
  id: DayId; // generated: plan_id@on_date
}

// Table `milestones`: the dates a plan counts down to (content).
// PRIMARY KEY (id)
export interface MilestoneRow {
  id: MilestoneId; // PRIMARY KEY
  plan_id: PlanId; // → plans.id
  name: string;
  short: string | null; // calendar tag; null = use name
  on_date: IsoDate; // may be outside the plan
  note: string | null;
}

// Table `tasks`: everything to do, from every app (content). Read them through the view v_tasks (TaskView).
// PRIMARY KEY (id)
export interface TaskRow {
  id: TaskId; // PRIMARY KEY
  app_id: AppId; // → apps.id
  plan_id: PlanId | null; // → plans.id; null = stands alone
  on_date: IsoDate | null; // null = no date yet; with a plan, one of its days
  position: number; // REAL: order within the day
  body: string; // markdown + LaTeX
  item_id: ItemId | null; // → items.id: what it is about
  created_at: number;
  updated_at: number;
  day_id: DayId | null; // generated → plan_days.id; null = on no plan's day
}

// Table `task_ticks`: tasks ticked by hand (state). Refused for a task with steps.
// PRIMARY KEY (task_id)
export interface TaskTickRow {
  task_id: TaskId; // → tasks.id
  done_at: number;
}

// Table `task_steps`: how far a task made of steps is (state, cache). Written only by its app's triggers.
// PRIMARY KEY (task_id)
export interface TaskStepsRow {
  task_id: TaskId; // → tasks.id
  total: number; // 0 = nothing in it now
  done: number;
  done_at: number | null; // when the last step was done; set exactly when all are
}

// Table `plan_day_progress`: counts and status per plan day (state, cache kept by triggers).
// PRIMARY KEY (plan_id, on_date)
export interface PlanDayProgressRow {
  plan_id: PlanId;
  on_date: IsoDate;
  tasks_total: number; // tasks without steps
  tasks_done: number;
  steps_total: number; // the steps of the others
  steps_done: number;
  status: PlanDayStatus | null; // null = nothing to do that day
  done_at: number | null;
}

/** A row of the view `v_tasks`: a task and how far it is, whatever its app. */
export interface TaskView extends TaskRow {
  steps_total: number | null; // null = an ordinary task, ticked by hand
  steps_done: number | null;
  done_at: number | null; // null = not done
}
