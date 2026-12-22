// Courses in the user's own backup: courses.json in the export zip, with their PDFs and pictures in courses/files/
// (lib/export/progress.ts). Apart from progress.json, whose format belongs to the Exam app and stays as it was.
// It holds everything, private notes and drafts too, so it is for the user alone; what the class gets is lib/courses/file.ts.
//
// Restoring adds to what is here and never takes anything away: a course that isn't here comes back whole, and of a
// thing that is on both sides the newer version stays.

import {
  Check,
  filesUsed,
  readAnchor,
  readCard,
  readItem,
  readMark,
  readPost,
  readQuestion,
  readSubmission,
} from "@/lib/courses/file";
import { COURSE_LIMITS as L } from "@/lib/courses/rules";
import {
  KEY,
  MOST_ROWS,
  type CourseStore,
  type CourseTable,
  type CourseTables,
  type StoredFile,
} from "@/lib/courses/store";
import type { CourseRow } from "@/types/platform/courses";

export const COURSES_BACKUP_VERSION = 1;
export const COURSES_FILE = "courses.json";
export const COURSES_FOLDER = "courses/files/";

export interface CoursesBackup {
  format: "orbit-courses";
  version: number;
  saved_at: number;
  tables: { [T in CourseTable]: CourseTables[T][] };
}

/** Parents before what hangs on them. */
const ORDER = [
  "courses",
  "course_items",
  "course_questions",
  "course_submissions",
  "course_marks",
  "course_posts",
  "course_notes",
  "course_item_states",
  "course_members",
] as const satisfies readonly CourseTable[];

/** The files a backup's rows use. */
export function backupFiles(b: CoursesBackup): string[] {
  const course = (b.tables.courses[0] ?? {}) as CourseRow;
  return filesUsed({
    format: "orbit-course",
    version: 1,
    revision: 0,
    saved_at: 0,
    course,
    items: b.tables.course_items as never,
    questions: b.tables.course_questions,
    posts: b.tables.course_posts,
  }).concat(
    b.tables.courses.flatMap((c) =>
      c.about ? filesUsed({ format: "orbit-course", course: c, items: [], questions: [], posts: [] } as never) : [],
    ),
  );
}

export function buildCoursesBackup(s: CourseStore, now: number): { backup: CoursesBackup; files: string[] } | null {
  const tables = Object.fromEntries(ORDER.map((t) => [t, s.list(t)])) as CoursesBackup["tables"];
  if (!tables.courses.length) return null;
  const backup: CoursesBackup = { format: "orbit-courses", version: COURSES_BACKUP_VERSION, saved_at: now, tables };
  return { backup, files: [...new Set(backupFiles(backup))].filter((h) => s.hasFile(h)) };
}

type Obj = Record<string, unknown>;
/** Reads and checks courses.json. */
export function readCoursesBackup(text: string): { backup: CoursesBackup | null; errors: string[] } {
  let input: Partial<CoursesBackup> | null;
  try {
    input = JSON.parse(text.replace(/^\uFEFF/, "")) as Partial<CoursesBackup> | null;
  } catch {
    return { backup: null, errors: [`${COURSES_FILE} can't be read.`] };
  }
  if (input?.format !== "orbit-courses" || typeof input.version !== "number")
    return { backup: null, errors: [`${COURSES_FILE} isn't a list of courses from Orbit.`] };
  if (input.version > COURSES_BACKUP_VERSION)
    return { backup: null, errors: [`${COURSES_FILE} was made by a newer Orbit. Reload Orbit and try again.`] };
  const c = new Check();
  const from = c.obj(input.tables, "tables");
  const rows = <T extends CourseTable>(t: T, read: (o: Obj, w: string) => CourseTables[T]): CourseTables[T][] =>
    c.list(from[t] ?? [], t, MOST_ROWS).map((x, i) => read(c.obj(x, `${t}[${i}]`), `${t}[${i}]`));
  const time = (o: Obj, k: string, w: string) => c.numOrNull(o[k], `${w}.${k}`);
  const course = (o: Obj, w: string) => c.id(o.course_id, `${w}.course_id`);

  const tables: CoursesBackup["tables"] = {
    courses: rows("courses", (o, w) => {
      const card = readCard(c, o, w);
      const synced = c.obj(o.synced ?? {}, `${w}.synced`);
      const row: CourseRow = {
        ...card,
        role: c.one(o.role, `${w}.role`, ["teach", "take"] as const),
        me_id: c.id(o.me_id, `${w}.me_id`),
        revision: Math.floor(c.num(o.revision, `${w}.revision`)),
        online_at: time(o, "online_at", w),
        shared_at: time(o, "shared_at", w),
        changed_at: c.num(o.changed_at, `${w}.changed_at`),
        synced: Object.fromEntries(
          (["posts", "work", "marks", "out"] as const).flatMap((k) =>
            synced[k] === undefined ? [] : [[k, c.num(synced[k], `${w}.synced.${k}`)]],
          ),
        ),
        created_at: c.num(o.created_at, `${w}.created_at`),
        updated_at: c.num(o.updated_at, `${w}.updated_at`),
      };
      if (row.role === "teach" && row.me_id !== row.owner_id) c.say(w, "doesn't say clearly who teaches it.");
      return row;
    }),
    // a draft has no shared_at, unfinished work no submitted_at, marks that weren't returned no returned_at
    course_items: rows("course_items", (o, w) => ({
      ...readItem(c, { ...o, shared_at: o.shared_at ?? 0 }, w),
      course_id: course(o, w),
      shared_at: time(o, "shared_at", w),
      gone_at: time(o, "gone_at", w),
      created_at: c.num(o.created_at, `${w}.created_at`),
    })),
    course_questions: rows("course_questions", (o, w) => ({ ...readQuestion(c, o, w), course_id: course(o, w) })),
    course_submissions: rows("course_submissions", (o, w) => ({
      ...readSubmission(c, { ...o, submitted_at: o.submitted_at ?? 0 }, w),
      course_id: course(o, w),
      submitted_at: time(o, "submitted_at", w),
      sent_at: time(o, "sent_at", w),
    })),
    course_marks: rows("course_marks", (o, w) => ({
      ...readMark(c, { ...o, returned_at: o.returned_at ?? 0 }, w),
      course_id: course(o, w),
      returned_at: time(o, "returned_at", w),
      sent_at: time(o, "sent_at", w),
    })),
    course_posts: rows("course_posts", (o, w) => ({
      ...readPost(c, o, w),
      course_id: course(o, w),
      sent_at: time(o, "sent_at", w),
    })),
    course_notes: rows("course_notes", (o, w) => ({
      id: c.id(o.id, `${w}.id`),
      course_id: course(o, w),
      item_id: c.id(o.item_id, `${w}.item_id`),
      label: c.one(o.label, `${w}.label`, ["key", "method", "result", "question"] as const),
      anchor: readAnchor(c, o.anchor, `${w}.anchor`) ?? {},
      body: c.text(o.body, `${w}.body`, L.note, true),
      created_at: c.num(o.created_at, `${w}.created_at`),
      updated_at: c.num(o.updated_at, `${w}.updated_at`),
    })),
    course_item_states: rows("course_item_states", (o, w) => ({
      item_id: c.id(o.item_id, `${w}.item_id`),
      course_id: course(o, w),
      done_at: time(o, "done_at", w),
      summary: c.text(o.summary ?? "", `${w}.summary`, L.note, true),
      page: o.page === null || o.page === undefined ? null : Math.floor(c.num(o.page, `${w}.page`, 1, 100_000)),
      sec: time(o, "sec", w),
      updated_at: c.num(o.updated_at, `${w}.updated_at`),
    })),
    course_members: rows("course_members", (o, w) => {
      const course_id = course(o, w);
      const member_id = c.id(o.member_id, `${w}.member_id`);
      return {
        id: `${course_id}~${member_id}`,
        course_id,
        member_id,
        name: c.text(o.name, `${w}.name`, L.person),
        joined_at: c.num(o.joined_at, `${w}.joined_at`),
      };
    }),
  };
  // everything belongs to something in this file
  const courses = new Set(tables.courses.map((x) => x.id));
  const items = new Map(tables.course_items.map((x) => [x.id, x.course_id]));
  const work = new Set(tables.course_submissions.map((x) => x.id));
  for (const t of ORDER)
    (tables[t] as { course_id?: string; item_id?: string | null; submission_id?: string }[]).forEach((x, i) => {
      const w = `${t}[${i}]`;
      if (t !== "courses" && !courses.has(x.course_id!)) c.say(w, "belongs to no course in this file.");
      if (x.item_id && items.get(x.item_id) !== x.course_id) c.say(w, "belongs to nothing in its course.");
      if (x.submission_id && !work.has(x.submission_id)) c.say(w, "has marks for work that isn't there.");
    });
  if (c.errors.length) return { backup: null, errors: c.errors };
  return {
    backup: { format: "orbit-courses", version: 1, saved_at: c.num(input.saved_at ?? 0, "saved_at"), tables },
    errors: [],
  };
}

export interface CoursesRestored {
  added: number; // courses that weren't here
  updated: number; // courses that were, and got something back
  skipped: string[]; // here with the other part in it (teaching / taking): left alone
}

const versionOf = (r: object) => {
  const x = r as { updated_at?: number; flags_at?: number; joined_at?: number };
  return Math.max(x.updated_at ?? x.joined_at ?? 0, x.flags_at ?? 0);
};

export function mergeCoursesBackup(s: CourseStore, b: CoursesBackup, files: readonly StoredFile[]): CoursesRestored {
  const out: CoursesRestored = { added: 0, updated: 0, skipped: [] };
  for (const c of b.tables.courses) {
    const here = s.get("courses", c.id);
    // another role or another identity: putting the two together would mix up two people's work
    if (here && (here.role !== c.role || here.me_id !== c.me_id)) {
      out.skipped.push(c.name);
      continue;
    }
    let changed = false;
    for (const t of ORDER)
      for (const row of b.tables[t] as (CourseTables[CourseTable] & { course_id?: string })[]) {
        if ((t === "courses" ? (row as CourseRow).id : row.course_id) !== c.id) continue;
        const old = s.get(t, (row as unknown as Record<string, string>)[KEY[t]]);
        if (old && versionOf(old) >= versionOf(row)) continue;
        // an id that already belongs to another course: never written over
        if (old && t !== "courses" && (old as { course_id: string }).course_id !== c.id) continue;
        // the online part is asked again from the start: what this browser had read since may be gone
        s.put(t, (t === "courses" ? { ...row, synced: {} } : row) as never);
        changed = true;
      }
    if (!here) out.added++;
    else if (changed) out.updated++;
  }
  for (const f of files) s.putFile(f); // after the rows: it finds the things that use it
  return out;
}
