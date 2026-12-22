// Puts a progress.json's rows into an old database (lib/platform/oldSchema.ts), with the repairs its migrations make to
// rows from older versions. From there lib/platform/moveData.ts takes them to the platform database.

import { BACKUP_ORDER, decodeValue, type BackupFile } from "@/lib/backup";
import { EARLY_TICKS_SQL } from "@/lib/db/earlyTicks";
import type { Sql } from "@/lib/db/sql";

/** Columns in the file that database doesn't have, as errors (none = safe to `fillOld`). */
export function unknownOldColumns(old: Sql, tables: BackupFile["tables"]): string[] {
  const errors: string[] = [];
  for (const t of BACKUP_ORDER) {
    const rows = tables[t];
    if (!rows?.length) continue;
    const have = new Set(
      old.all<{ name: string }>(`SELECT name FROM pragma_table_info('${t}') LIMIT 200`).map((c) => c.name),
    );
    const unknown = new Set(rows.flatMap((row) => Object.keys(row)).filter((k) => !have.has(k)));
    if (unknown.size) errors.push(`Table "${t}" has columns this Orbit doesn't know: ${[...unknown].join(", ")}.`);
  }
  return errors;
}

/** Fills an empty old database with a checked backup's rows. */
export function fillOld(old: Sql, backup: BackupFile) {
  for (const t of BACKUP_ORDER)
    for (const row of backup.tables[t] ?? []) {
      const cols = Object.keys(row);
      old.run(
        `INSERT INTO ${t} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
        cols.map((c) => decodeValue(row[c])),
      );
    }
  if (backup.schema_version < 2) old.run(EARLY_TICKS_SQL);
}
