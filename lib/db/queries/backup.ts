// Backup, restore and "start fresh".
// Named queries (docs/STORAGE.md §2); how to write one: lib/db/queries/index.ts.

import { read, write } from "@/lib/db/queries/core";

import { EARLY_TICKS_SQL } from "@/lib/db/earlyTicks";
import { settingsIn } from "@/lib/db/queries/settings";
import { CONTEXT_TABLES, studyContextInput } from "@/lib/db/queries/studyContext";
import { type Sql, type TableName } from "@/lib/db/sql";
import { exportOptions } from "@/lib/export/options";
import { routinesToFile, type RoutineRow, type RoutineTickRow } from "@/lib/export/routines";
import { studyContextToFile } from "@/lib/studyContext";

import {
  BACKUP_FORMAT,
  BACKUP_ORDER,
  BACKUP_PARTS,
  BACKUP_VERSION,
  DERIVED_TABLES,
  MAX_ROWS,
  decodeValue,
  dropRetired,
  encodeRow,
  leftOutTables,
  parseBackup,
  type BackupFile,
  type BackupPart,
} from "@/lib/backup";

/** Every table a backup restore or "start fresh" writes (the backed-up ones and the caches). */
const EVERY_TABLE: readonly TableName[] = [...BACKUP_ORDER, ...DERIVED_TABLES];

/** Empties every table but `keep`: children before the tables they refer to, then the caches. The triggers keep the
 *  search index in step. Always called inside a write query (one transaction). */
function wipeAll(sql: Sql, keep: ReadonlySet<TableName> = new Set()) {
  for (const t of [...BACKUP_ORDER].reverse()) if (!keep.has(t)) sql.run(`DELETE FROM ${t}`);
  for (const t of DERIVED_TABLES) sql.run(`DELETE FROM ${t}`);
}

export const backupQueries = {
  /** 🔴 "Start fresh": deletes everything the user owns (plan, questions, mocks, answers, ticks, milestones…).
   *  The screen clears the browser's own storage after this and goes back to /onboarding. */
  "app.startFresh": write(EVERY_TABLE, (sql) => {
    wipeAll(sql);
    return true;
  }),

  /** "Export progress": every backed-up table as one JSON text (lib/backup.ts), the Mistake log in it on its own,
   *  study-context.json's object (lib/studyContext.ts; null with neither a plan nor a question) and routines.json's
   *  (lib/export/routines.ts; null when it is turned off or there are none). Follows the user's export choices
   *  (lib/export/options.ts), returned as `options`: with "Routines in progress.json" off, the routine tables stay
   *  out and the file says so in `left_out`. `now`: tests only. */
  "backup.export": read(
    [...new Set([...BACKUP_ORDER, ...CONTEXT_TABLES, "question_stats"] as TableName[])],
    (sql, p?: { now?: number }) => {
      const now = p?.now ?? Date.now();
      const options = exportOptions(settingsIn(sql));
      const leftOut: BackupPart[] = options.routinesInProgress ? [] : ["routines"];
      const skip = leftOutTables({ left_out: leftOut });
      const tables: BackupFile["tables"] = {};
      let questions = 0;
      let answers = 0;
      for (const t of BACKUP_ORDER) {
        if (skip.has(t)) continue;
        const rows = sql.all<Record<string, unknown>>(`SELECT * FROM ${t} LIMIT ${MAX_ROWS}`);
        if (!rows.length) continue;
        tables[t] = rows.map((r) => encodeRow(dropRetired(t, r)));
        if (t === "questions") questions = rows.length;
        if (t === "question_answers") answers = rows.length;
      }
      const input = studyContextInput(sql, now);
      const mistakes = input?.mistakes ?? null;
      const file: BackupFile = {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        schema_version: sql.get<{ user_version: number }>("PRAGMA user_version")!.user_version,
        exported_at: now,
        ...(mistakes ? { mistake_log: mistakes } : {}),
        ...(leftOut.length ? { left_out: leftOut } : {}),
        tables,
      };
      const context = input ? studyContextToFile(input) : null;
      const [routineTable, tickTable] = BACKUP_PARTS.routines;
      const routines = options.routinesFile
        ? routinesToFile(
            sql.all<RoutineRow>(`SELECT on_date, routine, saved_at FROM ${routineTable} LIMIT ${MAX_ROWS}`),
            sql.all<RoutineTickRow>(`SELECT on_date, step, done_at FROM ${tickTable} LIMIT ${MAX_ROWS}`),
            now,
          )
        : null;
      return { text: JSON.stringify(file), questions, answers, mistakes, context, routines, options };
    },
  ),

  /** 🔴 Restores a backup: REPLACES everything in the database with the file's rows, except the parts the file
   *  says it leaves out (`left_out`: those keep what the browser has). The file and its column names are checked
   *  first, so a refused file deletes nothing; a database error part-way rolls it all back. A backup from an older
   *  database version gets the same row repairs its migrations make. */
  "backup.import": write(EVERY_TABLE, (sql, p: { text: string }) => {
    const version = sql.get<{ user_version: number }>("PRAGMA user_version")!.user_version;
    const r = parseBackup(p.text, version);
    if (!r.backup) return { ok: false as const, errors: r.errors };
    const errors: string[] = [];
    for (const t of BACKUP_ORDER) {
      const rows = r.backup.tables[t];
      if (!rows?.length) continue;
      const have = new Set(
        sql.all<{ name: string }>(`SELECT name FROM pragma_table_info('${t}') LIMIT 200`).map((c) => c.name),
      );
      const unknown = new Set(rows.flatMap((row) => Object.keys(row)).filter((k) => !have.has(k)));
      if (unknown.size) errors.push(`Table "${t}" has columns this Orbit doesn't know: ${[...unknown].join(", ")}.`);
    }
    if (errors.length) return { ok: false as const, errors };

    wipeAll(sql, leftOutTables(r.backup));
    for (const t of BACKUP_ORDER)
      for (const row of r.backup.tables[t] ?? []) {
        const cols = Object.keys(row);
        sql.run(
          `INSERT INTO ${t} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
          cols.map((c) => decodeValue(row[c])),
        );
      }
    if (r.backup.schema_version < 2) sql.run(EARLY_TICKS_SQL);
    return { ok: true as const, ...r.summary! };
  }),
};
