// Restore points: going back to how the database was before a big change (docs/STORAGE.md §6 "Restore points").
// Named queries (docs/STORAGE.md §2); how to write one: lib/db/queries/index.ts. Rules: lib/restorePoints.ts.
//
// Every write that edits the plan, questions, mock tests, topics, milestones or routines is wrapped: a single edit in
// `edited(label, write(…))`, one that can change a lot at once in `guarded(label, write(…))`. In the same transaction it first
// keeps a copy of everything, then runs; if the write refuses or changes nothing, the copy is dropped again. So a
// restore point and its change are saved together or not at all.
//
// Rolling back never loses anything: the first rollback keeps where the user was as the one 'latest' point, which
// stays while they look around older points (any number of rollbacks). "Back to latest" uses it up; a new big change
// means they carried on from here, so it becomes an ordinary point that ages out like the others.

import { gunzipSync, gzipSync, strFromU8, strToU8 } from "fflate";
import { MAX_ROWS } from "@/lib/backup";
import { formatDate, type IsoDate } from "@/lib/dates";
import { read, write, type QueryDef } from "@/lib/db/queries/core";
import {
  COPY_ORDER,
  COURSE_FILE,
  EVERY_TABLE,
  columnsOf,
  copied,
  hasRowid,
  replaceAll,
  unknownColumns,
  type Copy,
} from "@/lib/db/queries/replace";
import type { Row, Sql, TableName } from "@/lib/db/sql";
import { versionOf } from "@/lib/platform/upgrade";
import { RESTORE_KEEP, RESTORE_MERGE_MS } from "@/lib/restorePoints";
import type { RestoreImageRow, RestoreKind, RestorePointRow } from "@/types/tables";

const RESTORE_TABLES: readonly TableName[] = [
  "restore_points",
  "restore_point_images",
  "restore_images",
  "restore_current",
  "restore_edits",
];
const LATEST_LABEL = "Where you were before rolling back";
/** Its name once a new big change made it an ordinary point, so it isn't mistaken for the latest. */
const PAST_LATEST_LABEL = "Before an earlier rollback";
const WORK_LABEL = "Your changes after rolling back";

/** What a copy is: every table's rows as they are (`Copy`), and the database version they come from. */
export interface CopyFile {
  format: "orbit-copy";
  schema_version: number;
  tables: Copy;
}

/** The whole database as gzipped JSON, without the files' bytes (every other column is plain text or a number). The same content always gives the same
 *  bytes (no dates in it), so two copies can be compared. */
export function packCopy(sql: Sql): Uint8Array {
  const tables: Copy = {};
  for (const t of COPY_ORDER) {
    if (t === "files") continue;
    const rows = sql.all<Row>(
      `SELECT ${columnsOf(sql, t).join(", ")} FROM ${t}${copied(t)}${hasRowid(sql, t) ? " ORDER BY rowid" : ""} LIMIT ${MAX_ROWS}`,
    );
    if (rows.length) tables[t] = rows;
  }
  const file: CopyFile = { format: "orbit-copy", schema_version: versionOf(sql), tables };
  return gzipSync(strToU8(JSON.stringify(file)), { level: 1, mtime: 0 });
}

/** What the database holds now, in short. */
function contents(sql: Sql) {
  return sql.get<{ plan: string | null; questions: number; answers: number }>(
    `SELECT (SELECT name FROM v_active_plan LIMIT 1) AS plan,
            (SELECT count(*) FROM questions WHERE retired_at IS NULL) AS questions,
            (SELECT count(*) FROM question_answers) AS answers`,
  )!;
}

function save(sql: Sql, kind: RestoreKind, label: string, data: Uint8Array, now: number): number {
  const c = contents(sql);
  const id = sql.get<{ id: number }>(
    `INSERT INTO restore_points (kind, label, created_at, plan, questions, answers, data)
     VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    [kind, label, now, c.plan, c.questions, c.answers, data],
  )!.id;
  sql.run(`INSERT INTO restore_point_images (hash, point_id) SELECT hash, ? FROM files WHERE NOT (${COURSE_FILE})`, [
    id,
  ]);
  return id;
}

/** Drops the points past the newest RESTORE_KEEP of each kind, single edits and big changes (never the one the user is
 *  on), then every kept picture that is stored again or no longer needed. */
function prune(sql: Sql) {
  for (const which of ["IN", "NOT IN"])
    sql.run(
      `DELETE FROM restore_points WHERE kind = 'change' AND id ${which} (SELECT point_id FROM restore_edits)
         AND id NOT IN (SELECT id FROM restore_points
                        WHERE kind = 'change' AND id ${which} (SELECT point_id FROM restore_edits)
                        ORDER BY id DESC LIMIT ${RESTORE_KEEP})
         AND id NOT IN (SELECT point_id FROM restore_current)`,
    );
  sql.run(
    `DELETE FROM restore_images WHERE EXISTS (SELECT 1 FROM files i WHERE i.hash = restore_images.hash)
       OR NOT EXISTS (SELECT 1 FROM restore_point_images p WHERE p.hash = restore_images.hash)`,
  );
}

/** Whether a write's answer means it wrote something: not a refusal, "nothing there" or "didn't move". */
function wrote(r: unknown): boolean {
  if (typeof r !== "object" || r === null) return r !== null && r !== undefined && r !== false && r !== 0;
  return !("ok" in r && r.ok === false) && !("moved" in r && r.moved === false);
}

interface GuardOptions<R> {
  /** whether the result means something was written (default: `wrote`) */
  changed?: (r: R) => boolean;
  /** steps of one job right after one another share the first one's point */
  merge?: boolean;
}
/** Finishes "Before …"; from the database and the params when it names the thing (read before the change). */
type Label<P> = string | ((sql: Sql, params: P) => string);

/** Wraps a big write (an import, a bulk edit, a delete-all) so it keeps a restore point first. */
export const guarded = <P, R>(label: Label<P>, def: QueryDef<P, R>, opts: GuardOptions<R> = {}) =>
  keepFirst(label, def, opts, false);
/** The same for a single edit (a plan day, a question…). Those are counted apart (`prune`). */
export const edited = <P, R>(label: Label<P>, def: QueryDef<P, R>, opts: GuardOptions<R> = {}) =>
  keepFirst(label, def, opts, true);

/** "editing Tue, 22 Dec 2026", for a label naming a plan day. */
export function dayLabel(sql: Sql, doing: string, dayId: string): string {
  const day = sql.get<{ on_date: IsoDate }>("SELECT on_date FROM plan_days WHERE id = ?", [dayId]);
  return `${doing} ${day ? formatDate(day.on_date) : "a plan day"}`;
}

function keepFirst<P, R>(label: Label<P>, def: QueryDef<P, R>, opts: GuardOptions<R>, single: boolean): QueryDef<P, R> {
  const changed = opts.changed ?? wrote;
  return write<P, R>([...def.tables, ...RESTORE_TABLES], (sql, params) => {
    const now = Date.now();
    // nothing worth going back to (a first import)
    const any = sql.get<{ n: number }>(
      `SELECT EXISTS (SELECT 1 FROM plans) OR EXISTS (SELECT 1 FROM questions)
           OR EXISTS (SELECT 1 FROM day_routines) AS n`,
    )!.n;
    if (!any) return def.run(sql, params);
    const full = `Before ${typeof label === "string" ? label : label(sql, params)}`;
    if (opts.merge && !sql.get("SELECT 1 FROM restore_points WHERE kind = 'latest' LIMIT 1")) {
      const last = sql.get<{ label: string; created_at: number }>(
        "SELECT label, created_at FROM restore_points ORDER BY id DESC LIMIT 1",
      );
      if (last?.label === full && now - last.created_at < RESTORE_MERGE_MS) return def.run(sql, params);
    }
    const data = packCopy(sql);
    const id = save(sql, "change", full, data, now);
    if (single) sql.run("INSERT INTO restore_edits (point_id) VALUES (?)", [id]);
    const r = def.run(sql, params);
    if (!changed(r)) {
      sql.run("DELETE FROM restore_points WHERE id = ?", [id]);
      return r;
    }
    sql.run("DELETE FROM restore_points WHERE kind = 'change' AND id <> ? AND data = ?", [id, data]);
    sql.run("DELETE FROM restore_current"); // carrying on from here: this is the newest state again
    sql.run("UPDATE restore_points SET kind = 'change', label = ? WHERE kind = 'latest'", [PAST_LATEST_LABEL]);
    prune(sql);
    return r;
  });
}

/** A restore point as `restore.file` hands it over. */
export interface VersionFile {
  data: Uint8Array;
  created_at: number;
  images: RestoreImageRow[];
}
/** Reads a copy and checks it fits this database, before anything is deleted. */
function unpack(sql: Sql, data: Uint8Array): { copy: Copy; errors: null } | { copy: null; errors: string[] } {
  let file: Partial<CopyFile>;
  try {
    file = JSON.parse(strFromU8(gunzipSync(data))) as Partial<CopyFile>;
  } catch {
    return { copy: null, errors: ["That restore point can't be read, so nothing was changed."] };
  }
  if (file?.format !== "orbit-copy" || !file.tables || !((file.schema_version ?? Infinity) <= versionOf(sql)))
    return { copy: null, errors: ["That restore point is from another version of Orbit, so nothing was changed."] };
  const bad = unknownColumns(sql, file.tables);
  return bad.length ? { copy: null, errors: bad } : { copy: file.tables, errors: null };
}
/** Fills a new, empty database (lib/db/versionWorker.ts) with a restore point, so every read query works on it as it
 *  does on the live one. */
export function openVersion(sql: Sql, file: VersionFile): void {
  const r = unpack(sql, file.data);
  if (!r.copy) throw new Error(r.errors.join(" "));
  for (const i of file.images)
    sql.run("INSERT INTO restore_images (hash, mime, width, height, added_at, bytes) VALUES (?, ?, ?, ?, ?, ?)", [
      i.hash,
      i.mime,
      i.width,
      i.height,
      i.added_at,
      i.bytes,
    ]);
  replaceAll(
    sql,
    r.copy,
    file.images.map((i) => i.hash),
  );
  sql.run("DELETE FROM restore_images");
}

type PointInfo = Omit<RestorePointRow, "data">;
const INFO = "id, kind, label, created_at, plan, questions, answers";

export const restorePointQueries = {
  /** The restore points, newest first (the 'latest' one apart), each with the answers and ticked tasks added since,
   *  the space they take, what
   *  Orbit holds now, and the point the user rolled back to (`current`; null = not rolled back). */
  "restore.list": read(
    [
      ...RESTORE_TABLES,
      "question_answers",
      "task_ticks",
      "plans",
      "questions",
      "question_suspensions",
      "question_bookmarks",
    ],
    (sql) => {
      const rows = sql.all<PointInfo & { answersSince: number; ticksSince: number }>(
        `SELECT ${INFO},
              (SELECT count(*) FROM question_answers a WHERE a.recorded_at > p.created_at) AS answersSince,
              (SELECT count(*) FROM task_ticks t WHERE t.done_at > p.created_at) AS ticksSince
       FROM restore_points p ORDER BY id DESC LIMIT ${2 * RESTORE_KEEP + 5}`,
      );
      const bytes = sql.get<{ n: number }>(
        `SELECT (SELECT coalesce(sum(length(data)), 0) FROM restore_points)
            + (SELECT coalesce(sum(length(bytes)), 0) FROM restore_images) AS n`,
      )!.n;
      return {
        latest: rows.find((r) => r.kind === "latest") ?? null,
        points: rows.filter((r) => r.kind === "change"),
        current: sql.get<{ point_id: number }>("SELECT point_id FROM restore_current LIMIT 1")?.point_id ?? null,
        now: contents(sql),
        bytes,
      };
    },
  ),

  /** The newest restore point, for the Undo on the toast of the change that made it. */
  "restore.newest": read(
    ["restore_points"],
    (sql) =>
      sql.get<{ id: number; label: string }>(
        "SELECT id, label FROM restore_points WHERE kind = 'change' ORDER BY id DESC LIMIT 1",
      ) ?? null,
  ),

  /** Puts the whole database back to a restore point. Where the user is now is kept first (see the top of this
   *  file). The copy is checked like a backup, so a damaged one changes nothing. */
  "restore.rollback": write(
    [...EVERY_TABLE, ...RESTORE_TABLES],
    (sql, p: { id: number }): { ok: true; label: string; same: boolean } | { ok: false; errors: string[] } => {
      const point = sql.get<RestorePointRow>(`SELECT ${INFO}, data FROM restore_points WHERE id = ?`, [p.id]);
      if (!point) return { ok: false, errors: ["That restore point is gone. Newer ones have replaced it."] };
      const { copy, errors } = unpack(sql, point.data);
      if (!copy) return { ok: false, errors };

      const now = Date.now();
      const here = packCopy(sql);
      const known = sql.all<{ id: number }>("SELECT id FROM restore_points WHERE data = ? LIMIT 50", [here]);
      const same = known.some((k) => k.id === point.id);
      const hasLatest = !!sql.get("SELECT 1 FROM restore_points WHERE kind = 'latest' LIMIT 1");
      const images = sql
        .all<{ hash: string }>("SELECT hash FROM restore_point_images WHERE point_id = ? LIMIT 1000000", [point.id])
        .map((r) => r.hash);
      if (!same) {
        if (point.kind === "change" && !hasLatest) save(sql, "latest", LATEST_LABEL, here, now);
        else if (!known.length) save(sql, "change", WORK_LABEL, here, now); // worked on since the last rollback
        replaceAll(sql, copy, images);
      }
      // "You are here": the point rolled back to, or none once back at the latest
      sql.run("DELETE FROM restore_current");
      if (point.kind === "change" && sql.get("SELECT 1 FROM restore_points WHERE kind = 'latest' LIMIT 1"))
        sql.run("INSERT INTO restore_current (id, point_id) VALUES (1, ?)", [point.id]);
      if (point.kind === "latest") sql.run("DELETE FROM restore_points WHERE id = ?", [point.id]);
      prune(sql);
      return { ok: true, label: point.label, same };
    },
  ),

  /** A restore point's copy with its pictures, to open as a database of its own (`openVersion`). Null = gone. */
  "restore.file": read([...RESTORE_TABLES, "files"], (sql, p: { id: number }): VersionFile | null => {
    const point = sql.get<{ data: Uint8Array; created_at: number }>(
      "SELECT data, created_at FROM restore_points WHERE id = ?",
      [p.id],
    );
    if (!point) return null;
    const pictures = (table: "files" | "restore_images") =>
      sql.all<RestoreImageRow>(
        `SELECT hash, mime, width, height, added_at, bytes FROM ${table}
         WHERE hash IN (SELECT hash FROM restore_point_images WHERE point_id = ?) LIMIT 1000000`,
        [p.id],
      );
    const images = pictures("files");
    const have = new Set(images.map((i) => i.hash));
    return { ...point, images: [...images, ...pictures("restore_images").filter((i) => !have.has(i.hash))] };
  }),

  /** "Delete all restore points": frees their space. The data in use stays. */
  "restore.clear": write(RESTORE_TABLES, (sql) => {
    const n = sql.run("DELETE FROM restore_points");
    prune(sql);
    return n;
  }),
};
