// The Courses app (docs/COURSES.md). What it reads and does is written once, in lib/courses/logic.ts, over a small
// store of tables; here is that store in SQL, and every function of the logic as a named query `courses.<name>`
// (docs/STORAGE.md §2). lib/courses/live.ts calls them for the screens.

import { COURSE_READS, COURSE_WRITES, type CourseCall, type Ctx } from "@/lib/courses/logic";
import { buildCoursesBackup, mergeCoursesBackup, type CoursesBackup } from "@/lib/courses/backup";
import { KEY, MOST_ROWS, type CourseStore, type CourseTable, type StoredFile } from "@/lib/courses/store";
import { decode, encode } from "@/lib/db/codec";
import { read, write, type QueryDef } from "@/lib/db/queries/core";
import { addFile } from "@/lib/db/queries/rows";
import type { Bind, Row, Sql, TableName } from "@/lib/db/sql";
import { todayIST } from "@/lib/dates";
import type { CourseItemRow } from "@/types/platform/courses";

const OWN = Object.keys(KEY) as CourseTable[];
/** Courses and the things in them have their name in the `items` row with the same id. */
const NAMED: ReadonlySet<CourseTable> = new Set(["courses", "course_items"]);
const FROM = (t: CourseTable) => (NAMED.has(t) ? `${t} t JOIN items i ON i.id = t.id` : `${t} t`);
const WHAT = (t: CourseTable) => (NAMED.has(t) ? "t.*, i.name" : "t.*");

/** The tables, as lib/courses/logic.ts sees them. Table and column names come from our own code only. */
export function sqlStore(sql: Sql, now: number): CourseStore {
  const link = (item: string, hash: string, name: string) =>
    sql.run(
      `INSERT OR IGNORE INTO item_files (item_id, hash, name)
       SELECT ?, hash, ? FROM files WHERE hash = ?`,
      [item, name || hash, hash],
    );
  const store: CourseStore = {
    get(t, key) {
      const row = sql.get<Row>(`SELECT ${WHAT(t)} FROM ${FROM(t)} WHERE t.${KEY[t]} = ?`, [key]);
      return row && decode(t, row);
    },
    list(t, where = {}, limit = MOST_ROWS) {
      const want = Object.entries(where).filter(([, v]) => v !== undefined) as [string, string | number | null][];
      return sql
        .all<Row>(
          `SELECT ${WHAT(t)} FROM ${FROM(t)}${want.length ? ` WHERE ${want.map(([k]) => `t.${k} IS ?`).join(" AND ")}` : ""} LIMIT ?`,
          [...want.map(([, v]) => v), limit],
        )
        .map((r) => decode(t, r));
    },
    put(t, row) {
      const { name, ...own } = row as unknown as Record<string, unknown> & { name?: string };
      const rest = NAMED.has(t) ? own : (row as unknown as Record<string, unknown>);
      if (NAMED.has(t)) {
        const r = row as CourseItemRow;
        // ids can come from a file: one that names something else in Orbit must not touch it
        const kind = t === "courses" ? "course" : r.kind;
        const there = sql.get<{ app_id: string; kind: string }>("SELECT app_id, kind FROM items WHERE id = ?", [r.id]);
        if (there && (there.app_id !== "courses" || (there.kind === "course") !== (kind === "course")))
          throw new Error("This file uses an id that is taken here, so nothing was saved. Ask for a new one.");
        sql.run(
          `INSERT INTO items (id, app_id, kind, name, position, created_at, updated_at) VALUES (?, 'courses', ?, ?, ?, ?, ?)
           ON CONFLICT (id) DO UPDATE SET kind = excluded.kind, name = excluded.name, position = excluded.position, updated_at = excluded.updated_at`,
          [r.id, kind, name!, r.position ?? 0, r.created_at, r.updated_at],
        );
      }
      const v = encode(t, rest);
      const cols = Object.keys(v);
      // not REPLACE: that deletes the row first, and everything under it
      sql.run(
        `INSERT INTO ${t} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})
         ON CONFLICT (${KEY[t]}) DO UPDATE SET ${cols.map((c) => `${c} = excluded.${c}`).join(", ")}`,
        cols.map((c) => v[c]) as Bind,
      );
    },
    remove(t, key) {
      sql.run(`DELETE FROM ${t} WHERE ${KEY[t]} = ?`, [key]);
    },
    hasFile: (hash) => !!sql.get("SELECT 1 FROM files WHERE hash = ?", [hash]),
    file: (hash) => sql.get<StoredFile>("SELECT hash, mime, bytes FROM files WHERE hash = ?", [hash]),
    putFile(f) {
      addFile(sql, f, now);
      // a file that arrives after the things that use it (an online PDF is fetched when it is opened)
      for (const i of sql.all<{ id: string; name: string | null }>(
        `SELECT id, CASE WHEN file_hash = ?1 THEN file_name END AS name FROM course_items
         WHERE file_hash = ?1 OR instr(attachments, ?1) > 0 OR instr(coalesce(note, ''), ?1) > 0
            OR id IN (SELECT item_id FROM course_questions
                      WHERE instr(stem, ?1) > 0 OR instr(body, ?1) > 0 OR instr(coalesce(answer, ''), ?1) > 0)
         LIMIT ${MOST_ROWS}`,
        [f.hash],
      ))
        link(i.id, f.hash, i.name ?? "");
    },
    useFiles(item, hashes) {
      sql.run("DELETE FROM item_files WHERE item_id = ?", [item]);
      const own = store.get("course_items", item);
      for (const h of new Set(hashes)) {
        const name = h === own?.file_hash ? own.file_name : own?.attachments.find((a) => a.hash === h)?.name;
        link(item, h, name ?? "");
      }
    },
    name: () => sql.get<{ value: string }>("SELECT value FROM settings WHERE key = 'name'")?.value ?? "",
    setName: (n) =>
      void sql.run(
        `INSERT INTO settings (key, value, updated_at) VALUES ('name', ?, ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        [n, now],
      ),
  };
  return store;
}

const READS: readonly TableName[] = [...OWN, "items", "files", "item_files", "settings"];
/** What saving an answer or a place touches: only these tables, so the rest of Orbit isn't asked to look again at every
 *  key press. The others may touch anything of Courses. */
const SMALL: Partial<Record<CourseCall, readonly TableName[]>> = {
  answer: ["course_submissions"],
  keepPlace: ["course_item_states"],
  tick: ["course_item_states"],
  saveNote: ["course_notes"],
  removeNote: ["course_notes"],
  restoreNote: ["course_notes"],
};

type Logic = typeof COURSE_READS & typeof COURSE_WRITES;
export type CourseQueries = {
  [N in keyof Logic as `courses.${N}`]: QueryDef<Parameters<Logic[N]>[1], ReturnType<Logic[N]>>;
};
const named = (kind: "read" | "write", all: object) =>
  Object.entries(all).map(([name, fn]) => {
    const make = kind === "read" ? read : write;
    const run = fn as (s: CourseStore, p: unknown, c: Ctx) => unknown;
    return [
      `courses.${name}`,
      make((kind === "write" && SMALL[name as CourseCall]) || READS, (sql, p: unknown) => {
        const now = Date.now();
        return run(sqlStore(sql, now), p, { now, today: todayIST(now) });
      }),
    ];
  });

export const courseQueries = {
  ...(Object.fromEntries([...named("read", COURSE_READS), ...named("write", COURSE_WRITES)]) as CourseQueries),

  /** Every course with all that is in it, for a backup (lib/courses/backup.ts), and the names of its files, which are
   *  fetched one by one (`courses.file`). Null without any course. */
  "courses.export": read(READS, (sql, p?: { now?: number }) =>
    buildCoursesBackup(sqlStore(sql, p?.now ?? Date.now()), p?.now ?? Date.now()),
  ),

  /** Puts a backup's courses next to the ones here. Nothing is ever lost: of two versions of a thing the newer stays.
   *  The caller has checked the file (readCoursesBackup). */
  "courses.import": write(READS, (sql, p: { backup: CoursesBackup; files: StoredFile[] }) =>
    mergeCoursesBackup(sqlStore(sql, Date.now()), p.backup, p.files),
  ),
};
