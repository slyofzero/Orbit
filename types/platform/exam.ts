// The exam app's tables of the Orbit platform database (db/platform/exam.sql). See types/platform/core.ts for the rules.
//
//   subjects ──< topics ──< questions ──┬── question_mcq / _msq / _nat / _str / _code
//                  └── topic_ratings    ├─< question_tags, question_images
//   items ──┬── question_banks ──<──────┤── question_suspensions, question_bookmarks   (state)
//           └── mocks ──< mock_sections ──< mock_items
//                  └──< mock_attempts ──< mock_attempt_items ──> question_answers ── question_stats   (state)
//   tasks ── practice_sets ──< practice_set_questions ── practice_set_ticks            (ticks: state)
//   plan_days ──┬── plan_day_kinds
//               ├── plan_day_revisits   (state)
//               └─< plan_day_pending    (state)

import type { DayId, FileHash, ItemId, TagId, TaskId } from "@/types/platform/core";
import type {
  AnswerOutcome,
  AttemptId,
  Difficulty,
  IsoDate,
  PlanDayKind,
  PlanId,
  QuestionId,
  QuestionPool,
  QuestionType,
  TopicId,
} from "@/types/tables/common";

export type {
  MockAttemptItemRow,
  MockAttemptRow,
  QuestionCodeRow,
  QuestionMcqRow,
  QuestionMsqRow,
  QuestionNatRow,
  QuestionRevisitRow,
  QuestionStatRow,
  QuestionStrRow,
  SubjectRow,
  TopicRatingRow,
  TopicRow,
} from "@/types/tables";

/** `an_…` → question_answers.id */
export type AnswerId = string;
/** `sc_…` → mock_sections.id */
export type SectionId = string;

// Table `question_banks`: the file a bank of questions came from (content). Name and dates: its item (kind 'bank').
// PRIMARY KEY (id)
export interface QuestionBankRow {
  id: ItemId; // `pk_…` → items.id
  file_name: string | null;
  file_hash: string | null; // SHA-256 of the imported file
}

// Table `questions`: the fields every question has, whatever its type (content).
// PRIMARY KEY (id)
export interface QuestionRow {
  id: QuestionId; // PRIMARY KEY
  type: QuestionType;
  topic_id: TopicId; // → topics.id
  bank_id: ItemId | null; // → question_banks.id; null = added by hand
  pool: QuestionPool;
  marks: number;
  negative_marks: number;
  difficulty: Difficulty;
  stem: string;
  explanation: string | null;
  content_hash: string;
  legacy_id: string | null;
  created_at: number;
  updated_at: number;
  retired_at: number | null;
}

/** One plan day a suspended question was on, to put it back. */
export interface SuspendedLink {
  plan: PlanId;
  date: IsoDate;
  position: number;
  answer: AnswerId | null; // the answer that ticked it; null = not ticked
  done_at: number | null;
  group?: string | null; // its set's name on that day; null = the unnamed set
}

// Table `question_suspensions`: questions put aside until brought back (state). No row = in use.
// PRIMARY KEY (question_id)
export interface QuestionSuspensionRow {
  question_id: QuestionId; // → questions.id
  reason: string; // a SUSPEND_REASONS value (lib/suspend.ts)
  of_id: QuestionId | null; // reason "duplicate": the question it repeats
  links: SuspendedLink[] | null;
  suspended_at: number;
}

// Table `question_bookmarks`: questions the user marked (state). No row = not bookmarked.
// PRIMARY KEY (question_id)
export interface QuestionBookmarkRow {
  question_id: QuestionId; // → questions.id
  note: string | null; // 1 to 1000 characters
  bookmarked_at: number;
}

// Table `question_tags`: which tags a question has (content). The tags are the core's.
// PRIMARY KEY (question_id, tag_id)
export interface QuestionTagRow {
  question_id: QuestionId; // → questions.id
  tag_id: TagId; // → tags.id
}

// Table `question_images`: the pictures a question's text uses (content).
// PRIMARY KEY (question_id, hash)
export interface QuestionImageRow {
  question_id: QuestionId; // → questions.id
  hash: FileHash; // → files.hash
}

// Table `question_answers`: one row per question per sitting (state). docs/STATS.md.
// PRIMARY KEY (id)
export interface QuestionAnswerRow {
  id: AnswerId; // PRIMARY KEY
  question_id: QuestionId; // → questions.id
  recorded_at: number;
  outcome: AnswerOutcome;
  time_ms: number;
  attempt_id: AttemptId | null; // → mock_attempts.id; null = practice
}

// Table `mocks`: a mock test's rules (content). Name, order and dates: its item (kind 'mock').
// PRIMARY KEY (id)
export interface MockRow {
  id: ItemId; // `mk_…` → items.id
  bank_id: ItemId | null; // → question_banks.id; null = made by hand
  instructions: string | null;
  minutes: number;
  full_screen: boolean;
}

// Table `mock_sections`: the sections of a mock (content).
// PRIMARY KEY (id)
export interface MockSectionRow {
  id: SectionId; // PRIMARY KEY
  mock_id: ItemId; // → mocks.id
  name: string;
  position: number;
  minutes: number | null; // null = shares the mock's clock
}

// Table `mock_items`: the questions of a section (content).
// PRIMARY KEY (section_id, question_id)
export interface MockItemRow {
  section_id: SectionId; // → mock_sections.id
  question_id: QuestionId; // → questions.id
  position: number;
}

// Table `plan_day_kinds`: what sort of study day it is (content). No row = 'study'.
// PRIMARY KEY (plan_id, on_date)
export interface PlanDayKindRow {
  plan_id: PlanId;
  on_date: IsoDate;
  kind: PlanDayKind;
}

// Table `practice_sets`: the tasks that are a set of questions to do (content). The set's name is the task's body.
// PRIMARY KEY (task_id)
export interface PracticeSetRow {
  task_id: TaskId; // → tasks.id
  named: boolean; // false = the plan gave these questions no group; the body is a stand-in
}

// Table `practice_set_questions`: the questions of a set (content). Once per plan day.
// PRIMARY KEY (task_id, question_id)
export interface PracticeSetQuestionRow {
  task_id: TaskId; // → practice_sets.task_id
  question_id: QuestionId; // → questions.id
  position: number;
}

// Table `practice_set_ticks`: the ones that got done, and the answer that did it (state).
// PRIMARY KEY (task_id, question_id)
export interface PracticeSetTickRow {
  task_id: TaskId;
  question_id: QuestionId;
  answer_id: AnswerId; // → question_answers.id; deleting the answer removes the tick
  done_at: number;
}

// Table `plan_day_revisits`: when a day's mistakes come back (state). No row = the default.
// PRIMARY KEY (plan_id, on_date)
export interface PlanDayRevisitRow {
  plan_id: PlanId;
  on_date: IsoDate; // the day the questions were got wrong on
  revisit_on: IsoDate | null; // null = off
  chosen_at: number;
  day_id: DayId; // generated → plan_days.id
}

// Table `plan_day_pending`: an earlier day's undone question, put on this day to catch up (state).
// PRIMARY KEY (plan_id, on_date, question_id)
export interface PlanDayPendingRow {
  plan_id: PlanId;
  on_date: IsoDate; // the day it is caught up on
  question_id: QuestionId; // → questions.id
  position: number;
  day_id: DayId; // generated → plan_days.id
}
