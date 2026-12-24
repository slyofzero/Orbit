// Emptying the database and putting a whole copy back: shared by restoring a backup, Start fresh (backup.ts) and
// restore points (restorePoints.ts). Always called inside a write query (one transaction).

import { EARLY_TICKS_SQL } from "@/lib/db/earlyTicks";
import type { Sql, TableName } from "@/lib/db/sql";
import { BACKUP_ORDER, DERIVED_TABLES, decodeValue, leftOutTables, type BackupFile } from "@/lib/backup";

/** Every table a restore or "start fresh" writes (the backed-up ones and the caches). */
export const EVERY_TABLE: readonly TableName[] = [...BACKUP_ORDER, ...DERIVED_TABLES];

/** Empties every table but `keep`: children before the tables they refer to, then the caches. The triggers keep the
 *  search index in step. */
export function wipeAll(sql: Sql, keep: ReadonlySet<TableName> = new Set()) {
  for (const t of [...BACKUP_ORDER].reverse()) if (!keep.has(t)) sql.run(`DELETE FROM ${t}`);
  for (const t of DERIVED_TABLES) sql.run(`DELETE FROM ${t}`);
}

/** Columns in the copy that this database doesn't have, as errors (none = safe to `replaceAll`). */
export function unknownColumns(sql: Sql, tables: BackupFile["tables"]): string[] {
  const errors: string[] = [];
  for (const t of BACKUP_ORDER) {
    const rows = tables[t];
    if (!rows?.length) continue;
    const have = new Set(
      sql.all<{ name: string }>(`SELECT name FROM pragma_table_info('${t}') LIMIT 200`).map((c) => c.name),
    );
    const unknown = new Set(rows.flatMap((row) => Object.keys(row)).filter((k) => !have.has(k)));
    if (unknown.size) errors.push(`Table "${t}" has columns this Orbit doesn't know: ${[...unknown].join(", ")}.`);
  }
  return errors;
}

/** 🔴 Replaces everything in the database with the copy's rows, except the parts it leaves out. The caller has
 *  checked it (parseBackup, unknownColumns). A copy from an older database version gets the same row repairs its
 *  migrations make. Pictures already stored are not written again: a picture's name is the hash of its bytes.
 *  `images`: the pictures to end up with when the copy has no picture rows (a restore point); the missing ones come
 *  back from `restore_images`. */
export function replaceAll(sql: Sql, backup: BackupFile, images?: readonly string[]) {
  wipeAll(sql, new Set([...leftOutTables(backup), "images"]));
  const want = new Set(images ?? (backup.tables.images ?? []).map((r) => String(r.hash)));
  for (const { hash } of sql.all<{ hash: string }>("SELECT hash FROM images LIMIT 1000000"))
    if (!want.has(hash)) sql.run("DELETE FROM images WHERE hash = ?", [hash]);
  for (const hash of images ?? [])
    sql.run(
      `INSERT INTO images (hash, mime, width, height, added_at, bytes)
       SELECT hash, mime, width, height, added_at, bytes FROM restore_images r
       WHERE r.hash = ? AND NOT EXISTS (SELECT 1 FROM images i WHERE i.hash = r.hash)`,
      [hash],
    );
  for (const t of BACKUP_ORDER)
    for (const row of backup.tables[t] ?? []) {
      const cols = Object.keys(row);
      sql.run(
        `INSERT ${t === "images" ? "OR IGNORE " : ""}INTO ${t} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
        cols.map((c) => decodeValue(row[c])),
      );
    }
  if (backup.schema_version < 2) sql.run(EARLY_TICKS_SQL);
}
