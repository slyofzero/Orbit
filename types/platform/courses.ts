// The Courses app's tables (added by lib/platform/courses.ts, docs/COURSES.md): a course, what is in it, and what
// people did with it. Same names and columns as the tables, except `name`, which `courses` and `course_items` keep in
// their `items` row (the thing's own row, types/platform/core.ts) with the same id.
//
//   courses ─┬─< course_items ─┬─< course_questions
//            │                 ├── course_item_states   what I did with it (this browser only)
//            │                 ├─< course_notes         my private notes and highlights (this browser only)
//            │                 └─< course_submissions ── course_marks
//            ├─< course_posts    the discussion, and class comments on a reading
//            └─< course_members  who is in it, as far as this browser knows
//
// Times are Unix ms, dates 'YYYY-MM-DD' (IST).

import type { QuestionType } from "@/types/tables";

/** Your part in a course: you teach it or you take it, never both. */
export type CourseRole = "teach" | "take";
export type CourseItemKind = "pdf" | "video" | "link" | "page" | "assignment";
/** When students see right answers: straight after submitting, or once the instructor returns the work. */
export type ResultsWhen = "now" | "later";

/** Server times (ms) of the newest thing read, per kind. */
export interface CourseSynced {
  posts?: number;
  work?: number; // teach: submissions
  marks?: number; // take
  out?: number; // teach: saved_at of the version last sent off, whether or not an answer came back
}

// Table `courses`.
export interface CourseRow {
  id: string;
  name: string; // items.name
  role: CourseRole;
  code: string; // five letters, on the invite link
  about: string | null;
  teacher: string; // the instructor's name, as students see it
  owner_id: string; // who the instructor is: the author id on their posts
  me_id: string; // who you are in this course (owner_id when you teach it)
  revision: number; // goes up each time the instructor shares; a student's copy has the one it came from
  online_at: number | null; // when it was put online; null = shared by file only
  shared_at: number | null; // teach: when it was last shared (file or online); take: when that version was made
  changed_at: number; // when something students see last changed
  synced: CourseSynced; // online: how far this browser has read, so it only fetches what is new
  created_at: number;
  updated_at: number;
}

/** A file or page that comes with an assignment. */
export interface CourseAttachment {
  kind: "pdf" | "link";
  name: string;
  hash: string | null; // pdf: its files row
  size: number | null;
  url: string | null; // link; or a pdf's own address
}

// Table `course_items`.
export interface CourseItemRow {
  id: string;
  course_id: string;
  name: string; // items.name
  kind: CourseItemKind;
  topic: string; // the week or topic it belongs to
  on_date: string | null; // the class it's for, or when it's due
  note: string | null; // the instructor's words: why to read it, or what to do. A page's own text
  url: string | null; // video, link; or a pdf's own address
  from_sec: number | null; // video: the part to watch
  to_sec: number | null;
  file_hash: string | null; // pdf
  file_name: string | null;
  file_size: number | null;
  attachments: CourseAttachment[]; // assignment
  results: ResultsWhen; // assignment
  position: number;
  shared_at: number | null; // null = a draft: never leaves this browser
  gone_at: number | null; // take: the instructor removed it; kept because your work is on it
  created_at: number;
  updated_at: number;
}

/** What a student may see of a question besides its text. */
export interface QuestionBody {
  options?: string[]; // mcq, msq
  match?: "exact" | "list" | "set"; // str
  case_sensitive?: boolean; // str
  starter?: string | null; // code
}
/** The right answer. Left out of what students get unless they may see it. */
export interface QuestionKey {
  correct?: number | number[]; // mcq: one index · msq: several
  value?: number; // nat
  tolerance?: number;
  accepted?: string[]; // str
  explanation: string | null;
}
// Table `course_questions`.
export interface CourseQuestionRow {
  id: string;
  course_id: string;
  item_id: string;
  type: QuestionType;
  stem: string;
  marks: number;
  negative_marks: number;
  body: QuestionBody;
  answer: QuestionKey | null; // null = this browser hasn't got it
  position: number;
  updated_at: number;
}

/** One answer: picked options, or what was typed. */
export interface CourseAnswer {
  choice: number[] | null;
  typed: string | null;
}
// Table `course_submissions`.
export interface CourseSubmissionRow {
  id: string; // `${item_id}~${student_id}`: one per student and assignment
  course_id: string;
  item_id: string;
  student_id: string;
  student: string; // the name they gave
  answers: Record<string, CourseAnswer>; // by question id
  started_at: number;
  submitted_at: number | null; // null = still working on it
  sent_at: number | null; // when it reached the instructor (online) or was put in a hand-in file
  updated_at: number;
}

export interface QuestionMark {
  marks: number | null; // null = not marked yet
  feedback: string | null;
}
// Table `course_marks`.
export interface CourseMarkRow {
  submission_id: string;
  course_id: string;
  item_id: string;
  student_id: string;
  marks: Record<string, QuestionMark>; // by question id. The instructor's side keeps only what was set by hand
  feedback: string | null;
  keys: Record<string, QuestionKey> | null; // the right answers, sent back with the marks
  returned_at: number | null; // null = the student can't see it yet
  sent_at: number | null; // when it went out (online or in a file) since it was returned
  updated_at: number;
}

/** The place in a reading a note or a comment is about. */
export interface CourseAnchor {
  file?: string; // the PDF's hash, when an assignment has several
  page?: number;
  rects?: [number, number, number, number, number][]; // page, then left, top, width, height as parts of the page
  quote?: string; // the words marked; missing = an area
  sec?: number; // video
}

// Table `course_posts`.
export interface CoursePostRow {
  id: string;
  course_id: string;
  item_id: string | null; // null = about the course in general
  parent_id: string | null; // set = a reply
  title: string; // "" on replies and on comments made in a reading
  body: string;
  author_id: string;
  author: string;
  teacher: boolean;
  anchor: CourseAnchor | null;
  created_at: number;
  updated_at: number; // of the words; the newer copy wins when two meet
  deleted_at: number | null; // the words are gone too
  pinned: boolean;
  answer_id: string | null; // the reply marked as the answer
  flags_at: number; // when pinned / answer_id last changed
  sent_at: number | null; // null = only in this browser so far
}

export type NoteLabel = "key" | "method" | "result" | "question";
// Table `course_notes`.
export interface CourseNoteRow {
  id: string;
  course_id: string;
  item_id: string;
  label: NoteLabel;
  anchor: CourseAnchor;
  body: string;
  created_at: number;
  updated_at: number;
}

// Table `course_item_states`.
export interface CourseItemStateRow {
  item_id: string;
  course_id: string;
  done_at: number | null; // ticked
  summary: string; // "the main point, in your words"
  page: number | null; // where you were
  sec: number | null;
  updated_at: number;
}

// Table `course_members`.
export interface CourseMemberRow {
  id: string; // `${course_id}~${member_id}`
  course_id: string;
  member_id: string;
  name: string;
  joined_at: number;
}
