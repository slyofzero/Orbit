// Restore points keep working when the tables change: each one is opened as a database in memory, taken through the
// same change as the live data, and packed again. One that can't be read is left out instead of stopping everything.

import { gunzipSync, strFromU8 } from "fflate";
import { parseBackup } from "@/lib/backup";
import { packCopy, type CopyFile } from "@/lib/db/queries/restorePoints";
import type { Row, Sql } from "@/lib/db/sql";
import { dropCounting } from "@/lib/platform/bulk";
import { moveData } from "@/lib/platform/moveData";
import { fillOld, unknownOldColumns } from "@/lib/platform/oldRestore";
import { OLD_SCHEMA_VERSION, withOldDatabase } from "@/lib/platform/oldSchema";
import { applyChange, applyChanges, versionOf, type Change, type Tell } from "@/lib/platform/upgrade";

export interface Memory {
  sql: Sql;
  close: () => void;
}
export interface Tools {
  schema: string; // db/platform/*.sql
  memory: () => Memory; // a new, empty database in memory
  changes: readonly Change[];
}
export interface PointCount {
  moved: number;
  skipped: number; // couldn't be read
}

const ALL = 2_000_000;
const text = (data: Uint8Array) => strFromU8(gunzipSync(data));

function inMemory<T>(tools: Tools, work: (sql: Sql) => T): T {
  const m = tools.memory();
  try {
    m.sql.exec("PRAGMA foreign_keys = ON;");
    m.sql.exec(tools.schema);
    return work(m.sql);
  } finally {
    m.close();
  }
}

const picturesOf = (sql: Sql, id: number) =>
  sql
    .all<{ hash: string }>(`SELECT hash FROM restore_point_images WHERE point_id = ? LIMIT ${ALL}`, [id])
    .map((r) => r.hash);

/** Goes through the points one by one. `convert` returns the new copy; a point it can't do is dropped. */
function eachPoint(
  sql: Sql,
  from: Sql,
  tell: Tell,
  convert: (id: number) => Uint8Array,
  keep: (id: number, data: Uint8Array) => void,
) {
  const ids = from.all<{ id: number }>("SELECT id FROM restore_points ORDER BY id LIMIT 1000").map((r) => r.id);
  const count: PointCount = { moved: 0, skipped: 0 };
  ids.forEach((id, i) => {
    tell(i / ids.length, `${i + 1} of ${ids.length}`);
    let data: Uint8Array;
    try {
      data = convert(id);
    } catch (e) {
      console.warn(`Orbit: restore point ${id} couldn't be read and is left out:`, e);
      sql.run("DELETE FROM restore_points WHERE id = ?", [id]);
      count.skipped++;
      return;
    }
    keep(id, data);
    count.moved++;
  });
  return count;
}

const dataOf = (sql: Sql, id: number) =>
  sql.get<{ data: Uint8Array }>("SELECT data FROM restore_points WHERE id = ?", [id])!.data;

/** The first database's restore points (each one a backup of it), into the platform database `to`, whose data has been
 *  moved already. They keep their ids, times and names. */
export function movePoints(from: Sql, to: Sql, tools: Tools, tell: Tell): PointCount {
  const count = eachPoint(
    to,
    from,
    tell,
    (id) => convertOld(dataOf(from, id), picturesOf(from, id), tools),
    (id, data) => {
      const p = from.get<Row>(
        "SELECT kind, label, created_at, plan, questions, answers FROM restore_points WHERE id = ?",
        [id],
      )!;
      to.run(
        "INSERT INTO restore_points (id, kind, label, created_at, plan, questions, answers, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [id, p.kind, p.label, p.created_at, p.plan, p.questions, p.answers, data],
      );
      for (const hash of picturesOf(from, id))
        to.run("INSERT INTO restore_point_images (hash, point_id) VALUES (?, ?)", [hash, id]);
    },
  );
  const has = (id: number) => !!to.get("SELECT 1 FROM restore_points WHERE id = ?", [id]);
  for (const r of from.all<{ point_id: number }>("SELECT point_id FROM restore_edits LIMIT 1000"))
    if (has(r.point_id)) to.run("INSERT INTO restore_edits (point_id) VALUES (?)", [r.point_id]);
  for (const r of from.all<{ point_id: number }>("SELECT point_id FROM restore_current LIMIT 1"))
    if (has(r.point_id)) to.run("INSERT INTO restore_current (id, point_id) VALUES (1, ?)", [r.point_id]);
  // the pictures only a restore point still has, wherever the first database kept them
  for (const table of ["images", "restore_images"])
    for (const { hash } of from.all<{ hash: string }>(`SELECT hash FROM ${table} LIMIT ${ALL}`))
      if (
        to.get("SELECT 1 FROM restore_point_images WHERE hash = ?", [hash]) &&
        !to.get("SELECT 1 FROM files WHERE hash = ?1 UNION ALL SELECT 1 FROM restore_images WHERE hash = ?1", [hash])
      ) {
        const i = from.get<Row>(`SELECT hash, mime, width, height, added_at, bytes FROM ${table} WHERE hash = ?`, [
          hash,
        ])!;
        to.run("INSERT INTO restore_images (hash, mime, width, height, added_at, bytes) VALUES (?, ?, ?, ?, ?, ?)", [
          i.hash,
          i.mime,
          i.width,
          i.height,
          i.added_at,
          i.bytes,
        ]);
      }
  return count;
}

function convertOld(data: Uint8Array, pictures: readonly string[], tools: Tools): Uint8Array {
  const { backup, errors } = parseBackup(text(data), OLD_SCHEMA_VERSION);
  if (!backup) throw new Error(errors.join(" "));
  return withOldDatabase((old) => {
    const unknown = unknownOldColumns(old, backup.tables);
    if (unknown.length) throw new Error(unknown.join(" "));
    dropCounting(old);
    // its pictures are kept apart (restore_point_images): only their names are needed here
    for (const hash of pictures)
      old.run("INSERT INTO images (hash, mime, added_at, bytes) VALUES (?, 'image/png', 0, x'00')", [hash]);
    fillOld(old, backup);
    return inMemory(tools, (sql) => {
      dropCounting(sql);
      moveData(old, sql);
      applyChanges(sql, tools.changes);
      return packCopy(sql);
    });
  });
}

/** Takes the restore points of a platform database through the changes its live data just got. */
export function changePoints(sql: Sql, tools: Tools, tell: Tell): PointCount {
  return eachPoint(
    sql,
    sql,
    tell,
    (id) => {
      const file = JSON.parse(text(dataOf(sql, id))) as CopyFile;
      if (file.format !== "orbit-copy") throw new Error("Not a copy this Orbit knows.");
      return inMemory(tools, (m) => {
        for (const c of tools.changes) if (c.version <= file.schema_version) applyChange(m, c);
        if (versionOf(m) !== file.schema_version) throw new Error(`Version ${file.schema_version} is not known.`);
        for (const hash of picturesOf(sql, id))
          m.run("INSERT INTO files (hash, mime, size, added_at, bytes) VALUES (?, 'image/png', 1, 0, x'00')", [hash]);
        dropCounting(m);
        for (const [table, rows] of Object.entries(file.tables) as [string, Row[]][])
          for (const row of rows) {
            const cols = Object.keys(row);
            m.run(
              `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
              cols.map((c) => row[c]),
            );
          }
        applyChanges(m, tools.changes);
        return packCopy(m);
      });
    },
    (id, data) => sql.run("UPDATE restore_points SET data = ? WHERE id = ?", [data, id]),
  );
}
