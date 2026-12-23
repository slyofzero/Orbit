// Where the Courses app's rows are kept, seen from its logic (lib/courses/logic.ts): a handful of tables with equality
// lookups. Two of them: `memoryStore` (the sample course, the tests) and the browser database
// (lib/db/queries/courses.ts, the only one with SQL). The logic can't tell them apart.

import type {
  CourseItemRow,
  CourseItemStateRow,
  CourseMarkRow,
  CourseMemberRow,
  CourseNoteRow,
  CoursePostRow,
  CourseQuestionRow,
  CourseRow,
  CourseSubmissionRow,
} from "@/types/platform/courses";

export interface CourseTables {
  courses: CourseRow;
  course_items: CourseItemRow;
  course_questions: CourseQuestionRow;
  course_submissions: CourseSubmissionRow;
  course_marks: CourseMarkRow;
  course_posts: CoursePostRow;
  course_notes: CourseNoteRow;
  course_item_states: CourseItemStateRow;
  course_members: CourseMemberRow;
}
export type CourseTable = keyof CourseTables;
/** The column that names a row. */
export const KEY = {
  courses: "id",
  course_items: "id",
  course_questions: "id",
  course_submissions: "id",
  course_marks: "submission_id",
  course_posts: "id",
  course_notes: "id",
  course_item_states: "item_id",
  course_members: "id",
} as const satisfies Record<CourseTable, string>;
export const COURSE_TABLES = Object.keys(KEY) as CourseTable[];

export interface StoredFile {
  hash: string;
  mime: string;
  bytes: Uint8Array;
}

/** No list is longer than this. */
export const MOST_ROWS = 20_000;

export interface CourseStore {
  get<T extends CourseTable>(table: T, key: string): CourseTables[T] | undefined;
  /** Rows whose columns equal `where` (undefined = any), in no promised order. */
  list<T extends CourseTable>(table: T, where?: Partial<CourseTables[T]>, limit?: number): CourseTables[T][];
  /** Adds the row, or replaces the one with its key. */
  put<T extends CourseTable>(table: T, row: CourseTables[T]): void;
  /** Deletes it with everything that belongs to it. */
  remove(table: CourseTable, key: string): void;
  hasFile(hash: string): boolean;
  file(hash: string): StoredFile | undefined;
  putFile(f: StoredFile): void;
  /** Says which files an item (or course) uses, so they aren't cleaned away while it is there. */
  useFiles(itemId: string, hashes: readonly string[]): void;
  /** What the user is called in Orbit ("" = never said). */
  name(): string;
  setName(name: string): void;
}

/** What goes with a deleted row, as the database's own cascades do it. */
const CHILDREN: Partial<Record<CourseTable, { table: CourseTable; by: string }[]>> = {
  courses: COURSE_TABLES.filter((t) => t !== "courses").map((table) => ({ table, by: "course_id" })),
  course_items: (
    ["course_questions", "course_submissions", "course_posts", "course_notes", "course_item_states"] as const
  ).map((table) => ({ table, by: "item_id" })),
  course_submissions: [{ table: "course_marks", by: "submission_id" }],
};

export function memoryStore(): CourseStore {
  const tables = new Map<CourseTable, Map<string, object>>(COURSE_TABLES.map((t) => [t, new Map()]));
  const files = new Map<string, StoredFile>();
  let name = "";
  const store: CourseStore = {
    get: (t, key) => structuredClone(tables.get(t)!.get(key)) as never,
    list(t, where = {}, limit = MOST_ROWS) {
      const want = Object.entries(where).filter(([, v]) => v !== undefined);
      const out: object[] = [];
      for (const row of tables.get(t)!.values()) {
        if (out.length >= limit) break;
        if (want.every(([k, v]) => (row as Record<string, unknown>)[k] === v)) out.push(structuredClone(row));
      }
      return out as never;
    },
    put(t, row) {
      tables.get(t)!.set((row as unknown as Record<string, string>)[KEY[t]], structuredClone(row));
    },
    remove(t, key) {
      if (!tables.get(t)!.delete(key)) return;
      for (const c of CHILDREN[t] ?? [])
        for (const row of [...tables.get(c.table)!.values()] as Record<string, string>[])
          if (row[c.by] === key) store.remove(c.table, row[KEY[c.table]]);
    },
    hasFile: (hash) => files.has(hash),
    file: (hash) => files.get(hash),
    putFile: (f) => void files.set(f.hash, f),
    useFiles: () => undefined, // nothing is cleaned away here
    name: () => name,
    setName: (n) => void (name = n),
  };
  return store;
}
