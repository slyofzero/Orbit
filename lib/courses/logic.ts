// Everything the Courses app reads and does, as named functions over a CourseStore (lib/courses/store.ts). The browser
// database (lib/db/queries/courses.ts) and the sample course (lib/courses/demo.ts) both run exactly this code; screens
// call it by name through lib/courses/client.tsx. Nothing here knows about SQL, React or the network.
//
// Rules kept here:
//   * drafts never leave: `buildCourse` only sees shared items;
//   * right answers of "results later" assignments are left out of what students get, and `item` hides the ones a
//     student has until the work is submitted;
//   * merging is safe to repeat: rows have stable ids, the newer copy wins, and something removed stays removed.

import { imageHashes } from "@/lib/images";
import type { IsoDate } from "@/lib/dates";
import { COURSE_LIMITS as L, isLate, newCode, newId, readCode, scoreOf, type Score } from "@/lib/courses/rules";
import {
  COURSE_FILE_VERSION,
  Check,
  filesUsed,
  readItem,
  readPost,
  readQuestion,
  type CourseCard,
  type CourseFile,
  type FeedbackFile,
  type HandinFile,
  type SharedMark,
  type SharedPost,
  type SharedSubmission,
} from "@/lib/courses/file";
import { MOST_ROWS, type CourseStore, type StoredFile } from "@/lib/courses/store";
import type {
  CourseAnchor,
  CourseAnswer,
  CourseItemRow,
  CourseItemStateRow,
  CourseMarkRow,
  CourseMemberRow,
  CourseNoteRow,
  CoursePostRow,
  CourseQuestionRow,
  CourseRow,
  CourseSubmissionRow,
  CourseSynced,
} from "@/types/platform/courses";

export interface Ctx {
  now: number;
  today: IsoDate;
}

/** A problem to show as it is. */
export class CourseError extends Error {}
const stop = (message: string): never => {
  throw new CourseError(message);
};

const theCourse = (s: CourseStore, id: string): CourseRow =>
  s.get("courses", id) ?? stop("That course isn't in this browser any more.");
const taught = (s: CourseStore, id: string): CourseRow => {
  const c = theCourse(s, id);
  return c.role === "teach" ? c : stop("Only the instructor can do that.");
};
const taken = (s: CourseStore, id: string): CourseRow => {
  const c = theCourse(s, id);
  return c.role === "take" ? c : stop("Only a student can do that.");
};
const theItem = (s: CourseStore, id: string): CourseItemRow =>
  s.get("course_items", id) ?? stop("That isn't in the course any more.");
const clean = (v: string, max: number, what: string): string => {
  const t = v.trim();
  if (!t) stop(`${what} is empty.`);
  if (t.length > max) stop(`${what} is too long: at most ${max} characters.`);
  return t;
};
const upTo = (v: string, max: number, what: string) =>
  v.length > max ? stop(`${what} is too long: at most ${max} characters.`) : v;

const itemsOf = (s: CourseStore, course: string) =>
  s.list("course_items", { course_id: course }).sort((a, b) => a.position - b.position);
const questionsOf = (s: CourseStore, item: string) =>
  s.list("course_questions", { item_id: item }).sort((a, b) => a.position - b.position);
const touch = (s: CourseStore, c: CourseRow, ctx: Ctx) =>
  s.put("courses", { ...c, changed_at: Math.max(ctx.now, c.changed_at + 1), updated_at: ctx.now });

const picturesOf = (item: CourseItemRow, qs: readonly CourseQuestionRow[]) => [
  ...[item.file_hash, ...item.attachments.map((a) => a.hash)].filter((h): h is string => !!h),
  ...imageHashes([item.note, ...qs.flatMap((q) => [q.stem, q.answer?.explanation, ...(q.body.options ?? [])])]),
];

// ------------------------------------------------------------------------------------------------------------- reading

export interface CourseSummary extends CourseRow {
  items: number; // shared ones for a student, all of them for the instructor
  drafts: number;
  next: { id: string; name: string; on_date: IsoDate } | null; // take: the next assignment still to do
  toMark: number; // teach: work handed in and not returned
  changed: boolean; // teach: something students see changed since it was last shared
}

const hasChanged = (c: CourseRow) => c.shared_at !== null && c.changed_at > c.shared_at;

function home(s: CourseStore, _: undefined, ctx: Ctx): { take: CourseSummary[]; teach: CourseSummary[]; name: string } {
  const all = s
    .list("courses", {}, 200)
    .sort((a, b) => a.created_at - b.created_at)
    .map((c): CourseSummary => {
      const items = itemsOf(s, c.id).filter((i) => !i.gone_at);
      const subs = s.list("course_submissions", { course_id: c.id });
      const marks = new Map(s.list("course_marks", { course_id: c.id }).map((m) => [m.submission_id, m]));
      const doneIds = new Set([
        ...subs.filter((x) => x.submitted_at).map((x) => x.item_id),
        ...s
          .list("course_item_states", { course_id: c.id })
          .filter((x) => x.done_at)
          .map((x) => x.item_id),
      ]);
      const next =
        c.role === "take"
          ? items
              .filter((i) => i.kind === "assignment" && i.on_date && i.on_date >= ctx.today && !doneIds.has(i.id))
              .sort((a, b) => (a.on_date! < b.on_date! ? -1 : 1))[0]
          : undefined;
      return {
        ...c,
        items: items.length,
        drafts: items.filter((i) => !i.shared_at).length,
        next: next ? { id: next.id, name: next.name, on_date: next.on_date! } : null,
        toMark: c.role === "teach" ? subs.filter((x) => !marks.get(x.id)?.returned_at).length : 0,
        changed: hasChanged(c),
      };
    });
  return { take: all.filter((c) => c.role === "take"), teach: all.filter((c) => c.role === "teach"), name: s.name() };
}

const course = (s: CourseStore, p: { course: string }): CourseRow | null => s.get("courses", p.course) ?? null;

/** The course with this code in this browser, if any (the invite page). */
const byCode = (s: CourseStore, p: { code: string }): CourseRow | null =>
  s.list("courses", { code: p.code }, 1)[0] ?? null;

export interface ItemView extends CourseItemRow {
  questions: number;
  max: number; // marks in all
  submission: Pick<CourseSubmissionRow, "submitted_at" | "sent_at"> | null;
  returned: boolean;
  score: number | null; // once it can be seen
  ticked: boolean;
  posts: number;
}
export interface CourseView {
  course: CourseRow;
  items: ItemView[];
}

/** One course as its students see it. For the instructor's preview too: shared things only, nobody's work. */
function student(s: CourseStore, p: { course: string }): CourseView {
  const c = theCourse(s, p.course);
  const mine = c.role === "take";
  const qs = s.list("course_questions", { course_id: c.id });
  const posts = s.list("course_posts", { course_id: c.id }).filter((x) => !x.deleted_at);
  const states = new Map(s.list("course_item_states", { course_id: c.id }).map((x) => [x.item_id, x]));
  const items = itemsOf(s, c.id)
    .filter((i) => i.shared_at)
    .map((i): ItemView => {
      const own = qs.filter((q) => q.item_id === i.id);
      const sub = mine ? s.get("course_submissions", `${i.id}~${c.me_id}`) : undefined;
      const mark = sub ? s.get("course_marks", sub.id) : undefined;
      const score =
        sub?.submitted_at && (mark?.returned_at || i.results === "now") ? scoreOf(own, sub.answers, mark) : null;
      return {
        ...i,
        questions: own.length,
        max: +own.reduce((n, q) => n + q.marks, 0).toFixed(2),
        submission: sub ? { submitted_at: sub.submitted_at, sent_at: sub.sent_at } : null,
        returned: !!mark?.returned_at,
        score: score ? score.total : null,
        ticked: mine && !!states.get(i.id)?.done_at,
        posts: posts.filter((x) => x.item_id === i.id).length,
      };
    });
  return { course: c, items };
}

/** The instructor's list: drafts too. */
function content(s: CourseStore, p: { course: string }) {
  const c = taught(s, p.course);
  const qs = s.list("course_questions", { course_id: c.id });
  const posts = s.list("course_posts", { course_id: c.id }).filter((x) => !x.deleted_at);
  const subs = s.list("course_submissions", { course_id: c.id });
  return {
    course: c,
    changed: hasChanged(c),
    items: itemsOf(s, c.id).map((i) => ({
      ...i,
      questions: qs.filter((q) => q.item_id === i.id).length,
      posts: posts.filter((x) => x.item_id === i.id).length,
      handedIn: subs.filter((x) => x.item_id === i.id).length,
    })),
  };
}

export interface ItemPage {
  course: CourseRow;
  item: CourseItemRow;
  questions: CourseQuestionRow[]; // `answer` null while it can't be seen
  state: CourseItemStateRow | null;
  submission: CourseSubmissionRow | null;
  mark: CourseMarkRow | null;
  score: Score | null; // once it can be seen
  notes: CourseNoteRow[];
  posts: CoursePostRow[]; // everything said about it, oldest first
  hasFiles: string[]; // which of its PDFs are in this browser
}

/** One reading or assignment. `edit`: the instructor's own look, with answers and drafts. */
function item(s: CourseStore, p: { item: string; edit?: boolean }): ItemPage | null {
  const i = s.get("course_items", p.item);
  if (!i) return null;
  const c = theCourse(s, i.course_id);
  const edit = !!p.edit && c.role === "teach";
  if (!edit && !i.shared_at) return null;
  const all = questionsOf(s, i.id);
  const sub = c.role === "take" ? (s.get("course_submissions", `${i.id}~${c.me_id}`) ?? null) : null;
  const stored = sub ? s.get("course_marks", sub.id) : undefined;
  const mark = stored?.returned_at ? stored : null;
  const open = !!sub?.submitted_at && (i.results === "now" || !!mark);
  const files = [i.file_hash, ...i.attachments.map((a) => a.hash)].filter((h): h is string => !!h);
  return {
    course: c,
    item: i,
    questions: all.map((q) => ({
      ...q,
      answer: edit ? q.answer : open ? (q.answer ?? mark?.keys?.[q.id] ?? null) : null,
    })),
    state: c.role === "take" ? (s.get("course_item_states", i.id) ?? null) : null,
    submission: sub,
    mark,
    score: open ? scoreOf(all, sub!.answers, mark) : null,
    notes:
      c.role === "take"
        ? s.list("course_notes", { item_id: i.id }, 2000).sort((a, b) => a.created_at - b.created_at)
        : [],
    posts: s
      .list("course_posts", { item_id: i.id }, L.posts)
      .filter((x) => !x.deleted_at || !x.parent_id)
      .sort((a, b) => a.created_at - b.created_at),
    hasFiles: files.filter((h) => s.hasFile(h)),
  };
}

const file = (s: CourseStore, p: { hash: string }): StoredFile | null => s.file(p.hash) ?? null;

export type DiscussionFilter = "all" | "open" | "mine";
export interface Thread {
  post: CoursePostRow;
  replies: number;
  last_at: number;
  item: { id: string; name: string; kind: CourseItemRow["kind"] } | null;
}
export const THREADS_PER_PAGE = 30;

/** The discussion: threads, pinned first, then the newest activity. */
function discussion(s: CourseStore, p: { course: string; filter: DiscussionFilter; q?: string; more?: number }) {
  const c = theCourse(s, p.course);
  const posts = s.list("course_posts", { course_id: c.id }, L.posts).filter((x) => !x.deleted_at);
  const items = new Map(itemsOf(s, c.id).map((i) => [i.id, i]));
  const replies = new Map<string, CoursePostRow[]>();
  for (const x of posts) if (x.parent_id) replies.set(x.parent_id, [...(replies.get(x.parent_id) ?? []), x]);
  const words = (p.q ?? "").trim().toLowerCase();
  const tops = posts.filter((x) => !x.parent_id && (!x.item_id || items.has(x.item_id)));
  const rows = tops
    .filter((x) => {
      const under = replies.get(x.id) ?? [];
      if (p.filter === "open" && (x.answer_id || x.teacher)) return false;
      if (p.filter === "mine" && ![x, ...under].some((y) => y.author_id === c.me_id)) return false;
      if (!words) return true;
      return [x, ...under].some((y) => `${y.title} ${y.body} ${y.author}`.toLowerCase().includes(words));
    })
    .map((x): Thread => {
      const under = replies.get(x.id) ?? [];
      const i = x.item_id ? items.get(x.item_id)! : null;
      return {
        post: x,
        replies: under.length,
        last_at: Math.max(x.created_at, ...under.map((y) => y.created_at)),
        item: i ? { id: i.id, name: i.name, kind: i.kind } : null,
      };
    })
    .sort((a, b) => Number(b.post.pinned) - Number(a.post.pinned) || b.last_at - a.last_at);
  const show = THREADS_PER_PAGE * (1 + (p.more ?? 0));
  return {
    course: c,
    threads: rows.slice(0, show),
    total: rows.length,
    counts: {
      all: tops.length,
      open: tops.filter((x) => !x.answer_id && !x.teacher).length,
    },
    unsent: s.list("course_posts", { course_id: c.id, author_id: c.me_id, sent_at: null }).length,
  };
}

function thread(s: CourseStore, p: { post: string }) {
  const post = s.get("course_posts", p.post);
  if (!post || post.deleted_at) return null;
  const i = post.item_id ? s.get("course_items", post.item_id) : undefined;
  const replies = s
    .list("course_posts", { parent_id: post.id }, L.posts)
    .filter((x) => !x.deleted_at)
    .sort((a, b) => a.created_at - b.created_at);
  return {
    course: theCourse(s, post.course_id),
    post,
    item: i ? { id: i.id, name: i.name, kind: i.kind } : null,
    // the answer first: a later reader came for it
    replies: [...replies.filter((x) => x.id === post.answer_id), ...replies.filter((x) => x.id !== post.answer_id)],
  };
}

export type WorkState = "missing" | "to-mark" | "marked" | "returned" | "changed";
const workState = (
  sub: CourseSubmissionRow | undefined,
  mark: CourseMarkRow | undefined,
  waiting: number,
): WorkState => {
  if (!sub) return "missing";
  if (mark?.returned_at) return "returned";
  if (mark?.sent_at) return "changed"; // returned before, then marked again
  return waiting ? "to-mark" : "marked";
};

export interface MarkingRow {
  submission: CourseSubmissionRow;
  mark: CourseMarkRow | null;
  score: Score;
  state: WorkState;
  late: boolean;
}

/** Handed-in work: every assignment, and every student's standing in each. */
function work(s: CourseStore, p: { course: string }) {
  const c = taught(s, p.course);
  const qs = s.list("course_questions", { course_id: c.id });
  const subs = s.list("course_submissions", { course_id: c.id });
  const marks = new Map(s.list("course_marks", { course_id: c.id }).map((m) => [m.submission_id, m]));
  const names = new Map(s.list("course_members", { course_id: c.id }, L.students).map((m) => [m.member_id, m.name]));
  for (const x of subs) if (!names.has(x.student_id)) names.set(x.student_id, x.student);
  const assignments = itemsOf(s, c.id).filter(
    (i) => i.kind === "assignment" && (i.shared_at || subs.some((x) => x.item_id === i.id)),
  );
  const cell = (itemId: string, studentId: string) => {
    const sub = subs.find((x) => x.item_id === itemId && x.student_id === studentId);
    const mark = sub && marks.get(sub.id);
    const score =
      sub &&
      scoreOf(
        qs.filter((q) => q.item_id === itemId),
        sub.answers,
        mark,
      );
    return {
      submission: sub?.id ?? null,
      state: workState(sub, mark, score?.waiting ?? 0),
      late: isLate(assignments.find((a) => a.id === itemId)!.on_date, sub?.submitted_at ?? null),
      total: score?.total ?? null,
      waiting: score?.waiting ?? 0,
      sent: !!mark?.sent_at, // returned marks: they went out (online, or into a feedback file)
    };
  };
  const students = [...names]
    .map(([id, name]) => ({ id, name, cells: Object.fromEntries(assignments.map((a) => [a.id, cell(a.id, id)])) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return {
    course: c,
    assignments: assignments.map((a) => {
      const cells = students.map((x) => x.cells[a.id]);
      return {
        id: a.id,
        name: a.name,
        on_date: a.on_date,
        max: +qs
          .filter((q) => q.item_id === a.id)
          .reduce((n, q) => n + q.marks, 0)
          .toFixed(2),
        handedIn: cells.filter((x) => x.submission).length,
        toMark: cells.filter((x) => x.state === "to-mark").length,
        toReturn: cells.filter((x) => x.state === "marked" || x.state === "changed").length,
        returned: cells.filter((x) => x.state === "returned").length,
      };
    }),
    students,
  };
}

/** One assignment, ready to be marked by student or by question. */
function marking(s: CourseStore, p: { item: string }) {
  const i = s.get("course_items", p.item);
  if (!i) return null;
  const c = taught(s, i.course_id);
  const questions = questionsOf(s, i.id);
  const rows = s
    .list("course_submissions", { item_id: i.id }, L.students)
    .sort((a, b) => a.student.localeCompare(b.student) || (a.id < b.id ? -1 : 1))
    .map((submission): MarkingRow => {
      const mark = s.get("course_marks", submission.id) ?? null;
      const score = scoreOf(questions, submission.answers, mark);
      return {
        submission,
        mark,
        score,
        state: workState(submission, mark ?? undefined, score.waiting),
        late: isLate(i.on_date, submission.submitted_at),
      };
    });
  return { course: c, item: i, questions, rows };
}

/** What sharing the course now would hand out. */
function sharing(s: CourseStore, p: { course: string }) {
  const c = taught(s, p.course);
  const items = itemsOf(s, c.id);
  const shared = items.filter((i) => i.shared_at);
  const hashes = new Set(
    shared.flatMap((i) => [i.file_hash, ...i.attachments.map((a) => a.hash)]).filter((h): h is string => !!h),
  );
  const sizes = new Map(
    shared.flatMap((i): [string, number][] => [
      [i.file_hash ?? "", i.file_size ?? 0],
      ...i.attachments.map((a): [string, number] => [a.hash ?? "", a.size ?? 0]),
    ]),
  );
  return {
    course: c,
    shared: shared.length,
    drafts: items.length - shared.length,
    withKeys: shared.filter((i) => i.kind === "assignment" && i.results === "now").map((i) => i.name),
    withoutKeys: shared.filter((i) => i.kind === "assignment" && i.results === "later").length,
    pdfs: hashes.size,
    pdfBytes: [...hashes].reduce((n, h) => n + (sizes.get(h) ?? 0), 0),
    changed: hasChanged(c),
    posts: s.list("course_posts", { course_id: c.id }).filter((x) => !x.deleted_at).length,
    members: s.list("course_members", { course_id: c.id }, L.students).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** Whatever this browser still has to send to an online course: finished work, posts, returned marks. */
function outbox(s: CourseStore, p: { course: string }) {
  const c = theCourse(s, p.course);
  const posts = s.list("course_posts", { course_id: c.id, sent_at: null }).map(sharePost);
  if (c.role === "take")
    return {
      course: c,
      posts,
      submissions: s
        .list("course_submissions", { course_id: c.id, sent_at: null })
        .filter((x) => x.submitted_at)
        .map(shareSubmission),
      marks: [],
    };
  return {
    course: c,
    posts,
    submissions: [],
    marks: s
      .list("course_marks", { course_id: c.id, sent_at: null })
      .filter((m) => m.returned_at)
      .map((m) => shareMark(s, m)),
  };
}

// ------------------------------------------------------------------------------------------ what goes into files / online

function sharePost(row: CoursePostRow): SharedPost {
  const { course_id: _c, sent_at: _s, ...post } = row;
  return post;
}
function shareSubmission(row: CourseSubmissionRow): SharedSubmission {
  const { course_id: _c, sent_at: _s, ...sub } = row;
  return sub;
}
/** Marks as the student gets them: every question's final marks, and the right answers. */
function shareMark(s: CourseStore, m: CourseMarkRow): SharedMark {
  const qs = questionsOf(s, m.item_id);
  const sub = s.get("course_submissions", m.submission_id);
  const score = scoreOf(qs, sub?.answers ?? {}, m);
  return {
    submission_id: m.submission_id,
    item_id: m.item_id,
    student_id: m.student_id,
    marks: Object.fromEntries(
      qs.map((q) => [q.id, { marks: score.by[q.id].marks, feedback: score.by[q.id].feedback }]),
    ),
    feedback: m.feedback,
    keys: Object.fromEntries(qs.filter((q) => q.answer).map((q) => [q.id, q.answer!])),
    returned_at: m.returned_at,
    updated_at: m.updated_at,
  };
}
const cardOf = (c: CourseRow): CourseCard => ({
  id: c.id,
  code: c.code,
  name: c.name,
  about: c.about,
  teacher: c.teacher,
  owner_id: c.owner_id,
});
const filesFor = (s: CourseStore, hashes: readonly string[]): StoredFile[] =>
  hashes.map((h) => s.file(h)).filter((f): f is StoredFile => !!f);

/** The course as students get it. Shared items only; keys only where results show right away. */
function buildCourse(
  s: CourseStore,
  p: { course: string; files?: boolean },
  ctx: Ctx,
): { file: CourseFile; files: StoredFile[] } {
  const c = taught(s, p.course);
  const items = itemsOf(s, c.id).filter((i) => i.shared_at);
  if (!items.length) stop("Nothing is shared yet. Share at least one thing first.");
  const open = new Set(items.filter((i) => i.results === "now").map((i) => i.id));
  const ids = new Set(items.map((i) => i.id));
  const out: CourseFile = {
    format: "orbit-course",
    version: COURSE_FILE_VERSION,
    revision: c.revision + 1,
    saved_at: ctx.now,
    course: cardOf(c),
    items: items.map(({ course_id: _c, gone_at: _g, created_at: _t, ...i }) => i),
    questions: s
      .list("course_questions", { course_id: c.id })
      .filter((q) => ids.has(q.item_id))
      .sort((a, b) => a.position - b.position)
      .map(({ course_id: _c, ...q }) => ({ ...q, answer: open.has(q.item_id) ? q.answer : null })),
    // a post about a draft would give the draft away
    posts: s
      .list("course_posts", { course_id: c.id }, L.posts)
      .filter((x) => !x.item_id || ids.has(x.item_id))
      .map(sharePost),
  };
  return { file: out, files: p.files === false ? [] : filesFor(s, filesUsed(out)) };
}

/** The right answers students don't get: kept where only the instructor can read them, for their other devices. */
function buildKeys(s: CourseStore, p: { course: string }) {
  const c = taught(s, p.course);
  const hidden = new Set(
    itemsOf(s, c.id)
      .filter((i) => i.shared_at && i.results === "later")
      .map((i) => i.id),
  );
  return Object.fromEntries(
    s
      .list("course_questions", { course_id: c.id })
      .filter((q) => hidden.has(q.item_id) && q.answer)
      .map((q) => [q.id, q.answer!]),
  );
}

function buildHandin(s: CourseStore, p: { course: string }, ctx: Ctx): { file: HandinFile; files: StoredFile[] } {
  const c = taken(s, p.course);
  const submissions = s
    .list("course_submissions", { course_id: c.id, student_id: c.me_id })
    .filter((x) => x.submitted_at)
    .map(shareSubmission);
  const posts = s.list("course_posts", { course_id: c.id, author_id: c.me_id }, L.posts).map(sharePost);
  if (!submissions.length && !posts.length) stop("There is nothing to hand in yet: finish an assignment first.");
  const name = s.name() || submissions[0]?.student || posts[0]?.author;
  return {
    file: {
      format: "orbit-handin",
      version: COURSE_FILE_VERSION,
      saved_at: ctx.now,
      course: { id: c.id, name: c.name },
      student: { id: c.me_id, name },
      submissions,
      posts,
    },
    files: [],
  };
}

/** One feedback file per student with returned marks (all their marks so far, so a lost file doesn't matter). */
function buildFeedback(
  s: CourseStore,
  p: { course: string; students?: string[] },
  ctx: Ctx,
): { file: FeedbackFile; files: StoredFile[] }[] {
  const c = taught(s, p.course);
  const by = new Map<string, CourseMarkRow[]>();
  for (const m of s.list("course_marks", { course_id: c.id }))
    if (m.returned_at && (!p.students || p.students.includes(m.student_id)))
      by.set(m.student_id, [...(by.get(m.student_id) ?? []), m]);
  return [...by].map(([id, marks]) => {
    const out: FeedbackFile = {
      format: "orbit-feedback",
      version: COURSE_FILE_VERSION,
      saved_at: ctx.now,
      course: { id: c.id, name: c.name },
      student: { id, name: s.get("course_submissions", marks[0].submission_id)?.student ?? "Student" },
      marks: marks.map((m) => shareMark(s, m)),
    };
    return { file: out, files: filesFor(s, filesUsed(out)) };
  });
}

// ------------------------------------------------------------------------------------------------- the instructor's work

function make(s: CourseStore, p: { name: string; about: string; teacher: string }, ctx: Ctx): { id: string } {
  const teacher = clean(p.teacher, L.person, "Your name");
  const me = newId("p");
  let code = newCode();
  while (byCode(s, { code })) code = newCode();
  const row: CourseRow = {
    id: newId("cr"),
    name: clean(p.name, L.name, "The course's name"),
    role: "teach",
    code,
    about: upTo(p.about.trim(), L.about, "The description") || null,
    teacher,
    owner_id: me,
    me_id: me,
    revision: 0,
    online_at: null,
    shared_at: null,
    changed_at: ctx.now,
    synced: {},
    created_at: ctx.now,
    updated_at: ctx.now,
  };
  s.put("courses", row);
  if (!s.name()) s.setName(teacher.slice(0, 40));
  return { id: row.id };
}

function editCourse(s: CourseStore, p: { course: string; name: string; about: string; teacher: string }, ctx: Ctx) {
  const c = taught(s, p.course);
  touch(
    s,
    {
      ...c,
      name: clean(p.name, L.name, "The course's name"),
      about: upTo(p.about.trim(), L.about, "The description") || null,
      teacher: clean(p.teacher, L.person, "Your name"),
    },
    ctx,
  );
  return true;
}

/** Other letters for a course that was never online or published: somebody else has these. */
function newLetters(s: CourseStore, p: { course: string }, ctx: Ctx) {
  const c = taught(s, p.course);
  if (c.online_at) stop("This course is online under its code already.");
  let code = newCode();
  while (byCode(s, { code })) code = newCode();
  s.put("courses", { ...c, code, updated_at: ctx.now });
  return code;
}

/** Deletes a course from this browser: yours, or one you leave. */
function removeCourse(s: CourseStore, p: { course: string }) {
  theCourse(s, p.course);
  s.remove("courses", p.course);
  return true;
}

/** What the item form gives; the rest is worked out here. Questions keep their id when they were there before. */
export type ItemInput = Pick<
  CourseItemRow,
  | "name"
  | "kind"
  | "topic"
  | "on_date"
  | "note"
  | "url"
  | "from_sec"
  | "to_sec"
  | "file_hash"
  | "file_name"
  | "file_size"
  | "attachments"
  | "results"
>;
export type QuestionInput = Pick<
  CourseQuestionRow,
  "type" | "stem" | "marks" | "negative_marks" | "body" | "answer"
> & {
  id?: string;
};

function saveItem(
  s: CourseStore,
  p: { course: string; id?: string; item: ItemInput; questions?: QuestionInput[]; files?: StoredFile[] },
  ctx: Ctx,
): { id: string } {
  const c = taught(s, p.course);
  const before = p.id ? s.get("course_items", p.id) : undefined;
  if (p.id && before?.course_id !== c.id) stop("That was removed meanwhile, so it can't be saved.");
  const id = before?.id ?? newId("ci");
  const all = itemsOf(s, c.id);
  if (!before && all.length >= L.items) stop(`A course can hold ${L.items} things.`);
  for (const f of p.files ?? []) s.putFile(f);
  const row: CourseItemRow = {
    ...p.item,
    id,
    course_id: c.id,
    name: p.item.name.trim(),
    topic: p.item.topic.trim(),
    position: before?.position ?? 0,
    shared_at: before?.shared_at ?? null,
    gone_at: null,
    created_at: before?.created_at ?? ctx.now,
    updated_at: ctx.now,
  };
  const questions = (p.questions ?? []).map(
    (q, position): CourseQuestionRow => ({
      ...q,
      id: q.id ?? newId("cq"),
      course_id: c.id,
      item_id: id,
      position,
      updated_at: ctx.now,
    }),
  );
  // the same checks a file goes through, so whatever is saved can also be shared
  const check = new Check();
  readItem(check, { ...row, shared_at: row.shared_at ?? 0 }, "This");
  questions.forEach((q, i) => {
    readQuestion(check, q, `Question ${i + 1}`);
    if (!q.answer) check.say(`Question ${i + 1}`, "has no right answer.");
  });
  if (questions.length > L.questions) check.say("The assignment", `has more than ${L.questions} questions.`);
  if (check.errors.length) stop(check.errors[0]);
  for (const h of [row.file_hash, ...row.attachments.map((a) => a.hash)])
    if (h && !s.hasFile(h)) stop("The PDF didn't get saved. Choose it again.");

  // a new item, or one moved to another topic, goes last in its topic
  if (!before || before.topic !== row.topic) {
    const others = all.filter((i) => i.id !== id);
    const last = others.map((i) => i.topic).lastIndexOf(row.topic);
    others.splice(last < 0 ? others.length : last + 1, 0, row);
    others.forEach((i, position) => {
      if (i.id === id) row.position = position;
      else if (i.position !== position) s.put("course_items", { ...i, position });
    });
  }
  s.put("course_items", row);
  const keep = new Set(questions.map((q) => q.id));
  for (const q of questionsOf(s, id)) if (!keep.has(q.id)) s.remove("course_questions", q.id);
  for (const q of questions) s.put("course_questions", q);
  s.useFiles(id, picturesOf(row, questions));
  if (row.shared_at) touch(s, c, ctx);
  return { id };
}

/** Draft ⇄ shared. */
function shareItems(s: CourseStore, p: { ids: string[]; shared: boolean }, ctx: Ctx) {
  let n = 0;
  for (const id of p.ids) {
    const i = theItem(s, id);
    const c = taught(s, i.course_id);
    if (!!i.shared_at === p.shared) continue;
    if (p.shared && i.kind === "assignment" && !questionsOf(s, id).length && !i.note?.trim() && !i.attachments.length)
      stop(`"${i.name}" is empty: add a question, or say what to do.`);
    s.put("course_items", { ...i, shared_at: p.shared ? ctx.now : null, updated_at: ctx.now });
    touch(s, c, ctx);
    n++;
  }
  return n;
}

/** Moves an item one place within its topic, or a whole topic one place. */
function moveItem(s: CourseStore, p: { item: string; dir: -1 | 1; topic?: boolean }, ctx: Ctx) {
  const i = theItem(s, p.item);
  const c = taught(s, i.course_id);
  const groups: CourseItemRow[][] = [];
  for (const x of itemsOf(s, c.id)) {
    const g = groups.find((y) => y[0].topic === x.topic);
    if (g) g.push(x);
    else groups.push([x]);
  }
  const g = groups.findIndex((x) => x[0].topic === i.topic);
  const list: unknown[] = p.topic ? groups : groups[g];
  const from = p.topic ? g : groups[g].findIndex((x) => x.id === i.id);
  const to = from + p.dir;
  if (to < 0 || to >= list.length) return false;
  [list[from], list[to]] = [list[to], list[from]];
  groups.flat().forEach((x, position) => {
    if (x.position !== position) s.put("course_items", { ...x, position });
  });
  touch(s, c, ctx);
  return true;
}

/** Everything that went with a removed item, to put back on Undo. */
export interface RemovedItem {
  item: CourseItemRow;
  questions: CourseQuestionRow[];
  submissions: CourseSubmissionRow[];
  marks: CourseMarkRow[];
  posts: CoursePostRow[];
}
function removeItem(s: CourseStore, p: { item: string }, ctx: Ctx): RemovedItem {
  const i = theItem(s, p.item);
  const c = taught(s, i.course_id);
  const out: RemovedItem = {
    item: i,
    questions: questionsOf(s, i.id),
    submissions: s.list("course_submissions", { item_id: i.id }),
    marks: s.list("course_marks", { item_id: i.id }),
    posts: s.list("course_posts", { item_id: i.id }),
  };
  s.remove("course_items", i.id);
  if (i.shared_at) touch(s, c, ctx);
  return out;
}
function restoreItem(s: CourseStore, p: RemovedItem, ctx: Ctx) {
  const c = taught(s, p.item.course_id);
  s.put("course_items", p.item);
  for (const q of p.questions) s.put("course_questions", q);
  for (const x of p.submissions) s.put("course_submissions", x);
  for (const m of p.marks) s.put("course_marks", m);
  // a reply points at its post, so posts first
  for (const x of [...p.posts].sort((a, b) => Number(!!a.parent_id) - Number(!!b.parent_id))) s.put("course_posts", x);
  s.useFiles(p.item.id, picturesOf(p.item, p.questions));
  if (p.item.shared_at) touch(s, c, ctx);
  return true;
}

/** Called once a version really went out: saved as a file, or put online. */
function shared(
  s: CourseStore,
  p: { course: string; revision: number; at: number; online?: boolean; posts?: Sent[] },
  ctx: Ctx,
) {
  const c = taught(s, p.course);
  s.put("courses", {
    ...c,
    revision: Math.max(c.revision, p.revision),
    // `at`: when the version was made. A change made while it was being sent still counts as not shared.
    shared_at: p.at,
    online_at: p.online ? (c.online_at ?? ctx.now) : c.online_at,
    updated_at: ctx.now,
  });
  markSent(s, { posts: p.posts ?? [] }, ctx);
  return true;
}

/** The online copy was taken down: from here on the course travels by file again. */
function wentOffline(s: CourseStore, p: { course: string }, ctx: Ctx) {
  const c = taught(s, p.course);
  s.put("courses", { ...c, online_at: null, synced: {}, updated_at: ctx.now });
  return true;
}

function setMark(
  s: CourseStore,
  p: { submission: string; question?: string; marks?: number | null; feedback?: string | null },
  ctx: Ctx,
) {
  const sub = s.get("course_submissions", p.submission) ?? stop("That work isn't here any more.");
  taught(s, sub.course_id);
  const before = s.get("course_marks", sub.id);
  const row: CourseMarkRow = before ?? {
    submission_id: sub.id,
    course_id: sub.course_id,
    item_id: sub.item_id,
    student_id: sub.student_id,
    marks: {},
    feedback: null,
    keys: null,
    returned_at: null,
    sent_at: null,
    updated_at: ctx.now,
  };
  const words = p.feedback === undefined ? undefined : upTo(p.feedback ?? "", L.comment, "The feedback").trim() || null;
  if (p.question) {
    const q = s.get("course_questions", p.question) ?? stop("That question isn't in the assignment any more.");
    if (p.marks != null && (!Number.isFinite(p.marks) || p.marks > q.marks || p.marks < -q.marks))
      stop(`Give at most ${q.marks} for this question.`);
    const old = row.marks[q.id] ?? { marks: null, feedback: null };
    row.marks = {
      ...row.marks,
      [q.id]: {
        marks: p.marks === undefined ? old.marks : p.marks,
        feedback: words === undefined ? old.feedback : words,
      },
    };
  } else if (words !== undefined) row.feedback = words;
  // marks changed after returning have to be returned again: until then the student keeps what they got
  s.put("course_marks", { ...row, returned_at: null, updated_at: ctx.now });
  return true;
}

/** The student may see these now. They go out online by themselves, or in a feedback file. */
function returnMarks(s: CourseStore, p: { submissions: string[] }, ctx: Ctx) {
  for (const id of p.submissions) {
    const sub = s.get("course_submissions", id) ?? stop("That work isn't here any more.");
    taught(s, sub.course_id);
    const row = s.get("course_marks", id) ?? {
      submission_id: id,
      course_id: sub.course_id,
      item_id: sub.item_id,
      student_id: sub.student_id,
      marks: {},
      feedback: null,
      keys: null,
    };
    s.put("course_marks", { ...row, returned_at: ctx.now, sent_at: null, updated_at: ctx.now });
  }
  return p.submissions.length;
}

function removeMember(s: CourseStore, p: { member: string }) {
  const m = s.get("course_members", p.member);
  if (m) {
    taught(s, m.course_id);
    s.remove("course_members", m.id);
  }
  return true;
}

// ----------------------------------------------------------------------------------------------------- the student's work

const stateOf = (s: CourseStore, i: CourseItemRow, ctx: Ctx): CourseItemStateRow =>
  s.get("course_item_states", i.id) ?? {
    item_id: i.id,
    course_id: i.course_id,
    done_at: null,
    summary: "",
    page: null,
    sec: null,
    updated_at: ctx.now,
  };
const myItem = (s: CourseStore, id: string) => {
  const i = theItem(s, id);
  taken(s, i.course_id);
  return i;
};

function tick(s: CourseStore, p: { item: string; done: boolean }, ctx: Ctx) {
  const i = myItem(s, p.item);
  s.put("course_item_states", { ...stateOf(s, i, ctx), done_at: p.done ? ctx.now : null, updated_at: ctx.now });
  return true;
}
/** Where you were in a reading, and its main point in your words. */
function keepPlace(s: CourseStore, p: { item: string; page?: number; sec?: number; summary?: string }, ctx: Ctx) {
  const i = myItem(s, p.item);
  const st = stateOf(s, i, ctx);
  s.put("course_item_states", {
    ...st,
    page: p.page ?? st.page,
    sec: p.sec ?? st.sec,
    summary: p.summary === undefined ? st.summary : upTo(p.summary, L.comment, "The main point"),
    updated_at: ctx.now,
  });
  return true;
}

function saveNote(
  s: CourseStore,
  p: { item: string; id?: string; label: CourseNoteRow["label"]; anchor: CourseAnchor; body: string },
  ctx: Ctx,
): { id: string } {
  const i = myItem(s, p.item);
  const before = p.id ? s.get("course_notes", p.id) : undefined;
  const id = p.id ?? newId("cn");
  s.put("course_notes", {
    id,
    course_id: i.course_id,
    item_id: i.id,
    label: p.label,
    anchor: p.anchor,
    body: upTo(p.body, L.comment, "The note").trim(),
    created_at: before?.created_at ?? ctx.now,
    updated_at: ctx.now,
  });
  return { id };
}
function removeNote(s: CourseStore, p: { id: string }): CourseNoteRow | null {
  const n = s.get("course_notes", p.id) ?? null;
  if (n) s.remove("course_notes", p.id);
  return n;
}
function restoreNote(s: CourseStore, p: CourseNoteRow) {
  myItem(s, p.item_id);
  s.put("course_notes", p);
  return true;
}

function answer(s: CourseStore, p: { item: string; question: string; answer: CourseAnswer }, ctx: Ctx) {
  const i = myItem(s, p.item);
  const c = theCourse(s, i.course_id);
  const id = `${i.id}~${c.me_id}`;
  const before = s.get("course_submissions", id);
  if (before?.submitted_at) stop("This is already finished, so answers can't be changed.");
  upTo(p.answer.typed ?? "", L.code, "The answer");
  s.put("course_submissions", {
    id,
    course_id: c.id,
    item_id: i.id,
    student_id: c.me_id,
    student: s.name(),
    answers: { ...before?.answers, [p.question]: p.answer },
    started_at: before?.started_at ?? ctx.now,
    submitted_at: null,
    sent_at: null,
    updated_at: ctx.now,
  });
  return true;
}

/** Finishes an assignment in this browser. Reaching the instructor is a second step (sent_at). */
function submit(s: CourseStore, p: { item: string; name: string }, ctx: Ctx) {
  const i = myItem(s, p.item);
  const c = theCourse(s, i.course_id);
  const id = `${i.id}~${c.me_id}`;
  const before = s.get("course_submissions", id);
  if (before?.submitted_at) return true;
  const name = clean(p.name, L.person, "Your name");
  if (!s.name()) s.setName(name.slice(0, 40));
  s.put("course_submissions", {
    id,
    course_id: c.id,
    item_id: i.id,
    student_id: c.me_id,
    student: name,
    answers: before?.answers ?? {},
    started_at: before?.started_at ?? ctx.now,
    submitted_at: ctx.now,
    sent_at: null,
    updated_at: ctx.now,
  });
  return true;
}
/** Back to working on it. Only while no result has been seen. */
function reopen(s: CourseStore, p: { item: string }, ctx: Ctx) {
  const i = myItem(s, p.item);
  const c = theCourse(s, i.course_id);
  const sub = s.get("course_submissions", `${i.id}~${c.me_id}`);
  if (!sub?.submitted_at) return true;
  if (i.results === "now") stop("You have seen the answers, so this can't be changed any more.");
  if (s.get("course_marks", sub.id)?.returned_at) stop("This has been marked, so it can't be changed any more.");
  s.put("course_submissions", { ...sub, submitted_at: null, sent_at: null, updated_at: ctx.now });
  return true;
}

function rename(s: CourseStore, p: { name: string }) {
  s.setName(clean(p.name, 40, "Your name"));
  return true;
}

// ------------------------------------------------------------------------------------------------------- the discussion

function post(
  s: CourseStore,
  p: {
    course: string;
    item?: string | null;
    parent?: string | null;
    title?: string;
    body: string;
    anchor?: CourseAnchor | null;
    name: string;
  },
  ctx: Ctx,
): { id: string } {
  const c = theCourse(s, p.course);
  const name = clean(p.name, L.person, "Your name");
  const top = p.parent ? s.get("course_posts", p.parent) : undefined;
  if (p.parent && (!top || top.deleted_at)) stop("That post was removed, so it can't be answered.");
  const itemId = top ? top.item_id : (p.item ?? null);
  if (itemId) {
    const i = theItem(s, itemId);
    if (i.course_id !== c.id) stop("That belongs to another course.");
    if (!i.shared_at) stop("Share this first: a post about a draft would give it away.");
  }
  if (!s.name()) s.setName(name.slice(0, 40));
  const row: CoursePostRow = {
    id: newId("po"),
    course_id: c.id,
    item_id: itemId,
    parent_id: top ? (top.parent_id ?? top.id) : null,
    title: upTo((p.title ?? "").trim(), L.title, "The title"),
    body: clean(p.body, L.post, "The post"),
    author_id: c.me_id,
    author: c.role === "teach" ? c.teacher : name,
    teacher: c.role === "teach",
    anchor: p.anchor ?? null,
    created_at: ctx.now,
    updated_at: ctx.now,
    deleted_at: null,
    pinned: false,
    answer_id: null,
    flags_at: 0,
    sent_at: null,
  };
  s.put("course_posts", row);
  return { id: row.id };
}
const thePost = (s: CourseStore, id: string) => {
  const x = s.get("course_posts", id);
  return x && !x.deleted_at ? x : stop("That post was removed.");
};
/** Later than anything the row already has, so the newest copy is always the winner. */
const after = (x: CoursePostRow, ctx: Ctx) => Math.max(ctx.now, x.updated_at + 1);

function editPost(s: CourseStore, p: { post: string; title?: string; body: string }, ctx: Ctx) {
  const x = thePost(s, p.post);
  if (theCourse(s, x.course_id).me_id !== x.author_id) stop("You can only change your own posts.");
  s.put("course_posts", {
    ...x,
    title: p.title === undefined ? x.title : upTo(p.title.trim(), L.title, "The title"),
    body: clean(p.body, L.post, "The post"),
    updated_at: after(x, ctx),
    sent_at: null,
  });
  return true;
}
/** Your own post, or any post when it's your course. What stays is an empty mark, so older copies can't bring it back. */
function removePost(s: CourseStore, p: { post: string }, ctx: Ctx) {
  const x = thePost(s, p.post);
  const c = theCourse(s, x.course_id);
  if (c.me_id !== x.author_id && c.role !== "teach") stop("You can only remove your own posts.");
  s.put("course_posts", {
    ...x,
    title: "",
    body: "",
    anchor: null,
    deleted_at: ctx.now,
    updated_at: after(x, ctx),
    sent_at: null,
  });
  return true;
}
function flagPost(s: CourseStore, p: { post: string; pinned?: boolean; answer?: string | null }, ctx: Ctx) {
  const x = thePost(s, p.post);
  const c = theCourse(s, x.course_id);
  const teach = c.role === "teach";
  if (p.pinned !== undefined && !teach) stop("Only the instructor can pin a post.");
  if (p.answer !== undefined && !teach && x.author_id !== c.me_id)
    stop("Only whoever asked, or the instructor, can mark the answer.");
  s.put("course_posts", {
    ...x,
    pinned: p.pinned ?? x.pinned,
    answer_id: p.answer === undefined ? x.answer_id : p.answer,
    flags_at: Math.max(ctx.now, x.flags_at + 1),
    sent_at: null,
  });
  return true;
}

// --------------------------------------------------------------------------------------------------------------- merging

/** A row that went out, and the version of it that did: a change made meanwhile still has to go. */
export type Sent = [id: string, updated_at: number];
function markSent(s: CourseStore, p: { posts?: Sent[]; submissions?: Sent[]; marks?: Sent[] }, ctx: Ctx) {
  for (const [id, at] of p.posts ?? []) {
    const x = s.get("course_posts", id);
    if (x && Math.max(x.updated_at, x.flags_at) === at) s.put("course_posts", { ...x, sent_at: ctx.now });
  }
  for (const [id, at] of p.submissions ?? []) {
    const x = s.get("course_submissions", id);
    if (x?.submitted_at && x.updated_at === at) s.put("course_submissions", { ...x, sent_at: ctx.now });
  }
  for (const [id, at] of p.marks ?? []) {
    const x = s.get("course_marks", id);
    if (x?.returned_at && x.updated_at === at) s.put("course_marks", { ...x, sent_at: ctx.now });
  }
  return true;
}
export const postVersion = (x: Pick<SharedPost, "id" | "updated_at" | "flags_at">): Sent => [
  x.id,
  Math.max(x.updated_at, x.flags_at),
];

/** Puts posts from elsewhere next to ours. Returns how many were new. `from`: the only author allowed (a hand-in
 *  file): their words count, their pins don't. */
function mergePosts(s: CourseStore, c: CourseRow, posts: readonly SharedPost[], ctx: Ctx, from?: string): number {
  let fresh = 0;
  const known = (id: string) => !!s.get("course_posts", id);
  // posts before their replies: a reply can't stand without its post
  for (const x of [...posts].sort((a, b) => Number(!!a.parent_id) - Number(!!b.parent_id))) {
    if (from && (x.author_id !== from || x.teacher)) continue;
    if (x.item_id && s.get("course_items", x.item_id)?.course_id !== c.id) continue;
    if (x.parent_id && !known(x.parent_id)) continue;
    const old = s.get("course_posts", x.id);
    if (old && (old.course_id !== c.id || old.author_id !== x.author_id)) continue;
    if (!old) {
      if (!x.deleted_at) fresh++;
      s.put("course_posts", { ...x, pinned: from ? false : x.pinned, course_id: c.id, sent_at: ctx.now });
      continue;
    }
    const words = x.deleted_at || (x.updated_at > old.updated_at && !old.deleted_at) ? x : old;
    const flags = x.flags_at > old.flags_at ? x : old;
    const next: CoursePostRow = {
      ...old,
      title: words.title,
      body: words.body,
      anchor: words.anchor,
      author: words.author,
      updated_at: words.updated_at,
      deleted_at: words.deleted_at,
      pinned: from ? old.pinned : flags.pinned,
      answer_id: flags.answer_id,
      flags_at: flags.flags_at,
    };
    // the other side has it exactly as we do: it has arrived
    const same = x.updated_at === next.updated_at && x.flags_at === next.flags_at;
    s.put("course_posts", {
      ...next,
      sent_at: same ? (old.sent_at ?? ctx.now) : words === x && flags === x ? ctx.now : old.sent_at,
    });
  }
  return fresh;
}

export type ApplyCourse = {
  status: "own" | "new" | "updated" | "same" | "older";
  course: string;
  name: string;
  newItems: number;
  newPosts: number;
};

/** A course file or the online copy, into a student's browser. Their answers, ticks, notes and posts stay. */
function applyCourse(
  s: CourseStore,
  p: { file: CourseFile; files?: StoredFile[]; me?: string; online?: boolean },
  ctx: Ctx,
): ApplyCourse {
  const f = p.file;
  const old = s.get("courses", f.course.id);
  const none = { course: f.course.id, name: f.course.name, newItems: 0, newPosts: 0 };
  if (old?.role === "teach") return { status: "own", ...none };
  // ids come from the file: one that is already something of another course must not change it
  const foreign = (t: "course_items" | "course_questions", id: string) => {
    const there = s.get(t, id);
    return !!there && there.course_id !== f.course.id;
  };
  if (f.items.some((i) => foreign("course_items", i.id)) || f.questions.some((q) => foreign("course_questions", q.id)))
    stop("This file mixes up two courses, so nothing was saved. Ask for a new one.");
  for (const x of p.files ?? []) s.putFile(x);
  const row: CourseRow = {
    id: f.course.id,
    name: f.course.name,
    role: "take",
    code: f.course.code,
    about: f.course.about,
    teacher: f.course.teacher,
    owner_id: f.course.owner_id,
    me_id: old?.me_id ?? p.me ?? newId("p"),
    revision: f.revision,
    online_at: p.online ? (old?.online_at ?? ctx.now) : (old?.online_at ?? null),
    shared_at: f.saved_at,
    changed_at: f.saved_at,
    synced: old?.synced ?? {},
    created_at: old?.created_at ?? ctx.now,
    updated_at: ctx.now,
  };
  if (old && f.revision < old.revision) {
    // an older version: only its posts can be new
    return { status: "older", ...none, newPosts: mergePosts(s, old, f.posts, ctx) };
  }
  const same = !!old && old.revision === f.revision && old.shared_at === f.saved_at;
  s.put("courses", row);
  const had = new Map(itemsOf(s, row.id).map((i) => [i.id, i]));
  let newItems = 0;
  for (const i of f.items) {
    const before = had.get(i.id);
    if (!before) newItems++;
    const next: CourseItemRow = { ...i, course_id: row.id, gone_at: null, created_at: before?.created_at ?? ctx.now };
    s.put("course_items", next);
    const qs = f.questions.filter((q) => q.item_id === i.id);
    const keep = new Set(qs.map((q) => q.id));
    for (const q of questionsOf(s, i.id)) if (!keep.has(q.id)) s.remove("course_questions", q.id);
    for (const q of qs) s.put("course_questions", { ...q, course_id: row.id });
    s.useFiles(
      i.id,
      picturesOf(
        next,
        qs.map((q) => ({ ...q, course_id: row.id })),
      ),
    );
    had.delete(i.id);
  }
  // what the instructor took out: kept, marked, when your own work is on it
  for (const i of had.values()) {
    const st = s.get("course_item_states", i.id);
    const mine =
      s.list("course_submissions", { item_id: i.id }, 1).length ||
      s.list("course_notes", { item_id: i.id }, 1).length ||
      s.list("course_posts", { item_id: i.id, author_id: row.me_id }, 1).length ||
      st?.summary;
    if (mine) s.put("course_items", { ...i, gone_at: i.gone_at ?? ctx.now });
    else s.remove("course_items", i.id);
  }
  const newPosts = mergePosts(s, row, f.posts, ctx);
  return { status: old ? (same ? "same" : "updated") : "new", ...none, newItems, newPosts };
}

/** The class's posts, live from an online course. */
function applyPosts(s: CourseStore, p: { course: string; posts: SharedPost[] }, ctx: Ctx) {
  return mergePosts(s, theCourse(s, p.course), p.posts, ctx);
}

function putSubmission(
  s: CourseStore,
  c: CourseRow,
  x: SharedSubmission,
  ctx: Ctx,
): "new" | "updated" | "same" | "skipped" {
  const i = s.get("course_items", x.item_id);
  if (!i || i.course_id !== c.id || i.kind !== "assignment") return "skipped";
  const old = s.get("course_submissions", x.id);
  if (old && old.updated_at >= x.updated_at) return "same";
  const ids = new Set(questionsOf(s, i.id).map((q) => q.id));
  const answers = Object.fromEntries(Object.entries(x.answers).filter(([k]) => ids.has(k)));
  s.put("course_submissions", { ...x, answers, course_id: c.id, sent_at: ctx.now });
  const mark = s.get("course_marks", x.id);
  if (old && mark) {
    // handed in again: marks set by hand only still hold for answers that didn't change
    const marks = Object.fromEntries(
      Object.entries(mark.marks).filter(([k]) => JSON.stringify(old.answers[k]) === JSON.stringify(answers[k])),
    );
    s.put("course_marks", { ...mark, marks, returned_at: null, updated_at: ctx.now });
  }
  return old ? "updated" : "new";
}
function putMember(s: CourseStore, c: CourseRow, member: string, name: string, ctx: Ctx) {
  const id = `${c.id}~${member}`;
  const old = s.get("course_members", id);
  if (old?.name === name) return;
  const row: CourseMemberRow = { id, course_id: c.id, member_id: member, name, joined_at: old?.joined_at ?? ctx.now };
  s.put("course_members", row);
}

/** Submissions and members, live from an online course. */
function applyWork(
  s: CourseStore,
  p: { course: string; submissions: SharedSubmission[]; members?: { id: string; name: string }[] },
  ctx: Ctx,
) {
  const c = taught(s, p.course);
  for (const m of p.members ?? []) putMember(s, c, m.id, m.name, ctx);
  return p.submissions.filter((x) => ["new", "updated"].includes(putSubmission(s, c, x, ctx))).length;
}

export interface HandinResult {
  student: string;
  status: "ok" | "wrong-course" | "nothing-new";
  newWork: number;
  updatedWork: number;
  newPosts: number;
  course: string; // the name on the file
}
/** One student's hand-in file, into the instructor's browser. */
function applyHandin(s: CourseStore, p: { course: string; file: HandinFile }, ctx: Ctx): HandinResult {
  const c = taught(s, p.course);
  const f = p.file;
  const out: HandinResult = {
    student: f.student.name,
    status: "ok",
    newWork: 0,
    updatedWork: 0,
    newPosts: 0,
    course: f.course.name,
  };
  if (f.course.id !== c.id) return { ...out, status: "wrong-course" };
  if (f.student.id === c.owner_id)
    return stop("This file says it comes from you, the instructor, so it was not opened.");
  putMember(s, c, f.student.id, f.student.name, ctx);
  for (const x of f.submissions) {
    const r = putSubmission(s, c, x, ctx);
    if (r === "new") out.newWork++;
    if (r === "updated") out.updatedWork++;
  }
  out.newPosts = mergePosts(s, c, f.posts, ctx, f.student.id);
  if (!out.newWork && !out.updatedWork && !out.newPosts) out.status = "nothing-new";
  return out;
}

/** Returned marks, into the student's browser. */
function applyMarks(s: CourseStore, p: { course: string; marks: SharedMark[] }, ctx: Ctx) {
  const c = taken(s, p.course);
  let n = 0;
  for (const m of p.marks) {
    if (m.student_id !== c.me_id || !m.returned_at) continue;
    const sub = s.get("course_submissions", m.submission_id);
    const old = s.get("course_marks", m.submission_id);
    if (!sub || (old && old.updated_at >= m.updated_at)) continue;
    s.put("course_marks", { ...m, course_id: c.id, sent_at: ctx.now });
    // marked means it arrived, whatever this browser thought
    s.put("course_submissions", { ...sub, submitted_at: sub.submitted_at ?? ctx.now, sent_at: sub.sent_at ?? ctx.now });
    n++;
  }
  return n;
}
function applyFeedback(
  s: CourseStore,
  p: { file: FeedbackFile },
  ctx: Ctx,
): { course: string; name: string; marks: number } {
  const f = p.file;
  const c = s.get("courses", f.course.id);
  if (!c)
    return stop(`This is feedback for "${f.course.name}", which isn't in this browser. Open the course file first.`);
  if (c.role === "teach") return stop("This is a feedback file for one of your students. Send it to them.");
  if (f.student.id !== c.me_id)
    return stop(`This feedback is for ${f.student.name}. It only opens in the browser that handed in the work.`);
  return { course: c.id, name: c.name, marks: applyMarks(s, { course: c.id, marks: f.marks }, ctx) };
}

/** You get another id in a course (it went online, and your account names you now): everything of yours moves along. */
function becomeMember(s: CourseStore, p: { course: string; id: string; online?: boolean }, ctx: Ctx) {
  const c = theCourse(s, p.course);
  const old = c.me_id;
  if (old !== p.id) {
    for (const x of s.list("course_posts", { course_id: c.id, author_id: old }, MOST_ROWS))
      s.put("course_posts", { ...x, author_id: p.id, sent_at: null });
    if (c.role === "take")
      for (const x of s.list("course_submissions", { course_id: c.id, student_id: old })) {
        const id = `${x.item_id}~${p.id}`;
        const mark = s.get("course_marks", x.id);
        s.remove("course_submissions", x.id);
        s.put("course_submissions", { ...x, id, student_id: p.id, sent_at: mark ? x.sent_at : null });
        if (mark) s.put("course_marks", { ...mark, submission_id: id, student_id: p.id });
      }
  }
  s.put("courses", {
    ...c,
    me_id: p.id,
    owner_id: c.role === "teach" ? p.id : c.owner_id,
    online_at: p.online ? (c.online_at ?? ctx.now) : c.online_at,
    updated_at: ctx.now,
  });
  return true;
}
function setSynced(s: CourseStore, p: { course: string; synced: CourseSynced }) {
  const c = s.get("courses", p.course);
  if (c) s.put("courses", { ...c, synced: { ...c.synced, ...p.synced } });
  return true;
}

/** Your own online course, onto another browser: shared things only, since drafts never went online. */
function adoptCourse(
  s: CourseStore,
  p: { file: CourseFile; keys: Record<string, NonNullable<CourseQuestionRow["answer"]>> },
  ctx: Ctx,
): { id: string } {
  const f = p.file;
  if (s.get("courses", f.course.id)) return stop("This course is already in this browser.");
  applyCourse(s, { file: f, me: f.course.owner_id, online: true }, ctx);
  s.put("courses", { ...theCourse(s, f.course.id), role: "teach" });
  for (const q of s.list("course_questions", { course_id: f.course.id }))
    if (!q.answer && p.keys[q.id]) s.put("course_questions", { ...q, answer: p.keys[q.id] });
  return { id: f.course.id };
}

const putFile = (s: CourseStore, p: StoredFile) => (s.putFile(p), true);

export const COURSE_READS = {
  home,
  course,
  byCode,
  student,
  content,
  item,
  file,
  discussion,
  thread,
  work,
  marking,
  sharing,
  outbox,
  buildCourse,
  buildKeys,
  buildHandin,
  buildFeedback,
};
export const COURSE_WRITES = {
  make,
  editCourse,
  newLetters,
  removeCourse,
  saveItem,
  shareItems,
  moveItem,
  removeItem,
  restoreItem,
  shared,
  wentOffline,
  setMark,
  returnMarks,
  removeMember,
  tick,
  keepPlace,
  saveNote,
  removeNote,
  restoreNote,
  answer,
  submit,
  reopen,
  rename,
  post,
  editPost,
  removePost,
  flagPost,
  markSent,
  applyCourse,
  applyPosts,
  applyWork,
  applyHandin,
  applyMarks,
  applyFeedback,
  becomeMember,
  setSynced,
  adoptCourse,
  putFile,
};
export type CourseReads = typeof COURSE_READS;
export type CourseWrites = typeof COURSE_WRITES;
export type CourseCalls = CourseReads & CourseWrites;
export type CourseCall = keyof CourseCalls;
export type CourseParams<N extends CourseCall> = Parameters<CourseCalls[N]>[1];
export type CourseResult<N extends CourseCall> = ReturnType<CourseCalls[N]>;
export { readCode };
