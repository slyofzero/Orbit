// The way out when a browser's data can't be moved to new tables: a file with all of it, made straight from the
// database that is still there.

import { BACKUP_FORMAT, BACKUP_ORDER, BACKUP_VERSION, encodeRow, type BackupFile } from "@/lib/backup";
import type { Sql } from "@/lib/db/sql";

/** The first database as a progress.json: every Orbit can import it. */
export function rescueProgress(old: Sql, now = Date.now()): string {
  const tables: BackupFile["tables"] = {};
  for (const t of BACKUP_ORDER) {
    const rows = old.all(`SELECT * FROM ${t} LIMIT 2000000`);
    if (rows.length) tables[t] = rows.map((r) => encodeRow(r));
  }
  const file: BackupFile = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schema_version: old.get<{ user_version: number }>("PRAGMA user_version")!.user_version,
    exported_at: now,
    tables,
  };
  return JSON.stringify(file);
}
