// Backup, restore and "start fresh".
// Named queries (docs/STORAGE.md §2); how to write one: lib/db/queries/index.ts.

import { read, write } from "@/lib/db/queries/core";

import { EVERY_TABLE, keepFiles, wipeAll, wipeCourses } from "@/lib/db/queries/replace";
import { guarded } from "@/lib/db/queries/restorePoints";
import { settingsIn } from "@/lib/db/queries/settings";
import { CONTEXT_TABLES, studyContextInput } from "@/lib/db/queries/studyContext";
import { type TableName } from "@/lib/db/sql";
import { bulkLoad, dropCounting } from "@/lib/platform/bulk";
import { moveData } from "@/lib/platform/moveData";
import { fillOld, unknownOldColumns } from "@/lib/platform/oldRestore";
import { OLD_SCHEMA_VERSION, withOldDatabase } from "@/lib/platform/oldSchema";
import { oldRows } from "@/lib/platform/oldTables";
import { exportOptions } from "@/lib/export/options";
import { routinesToFile, type RoutineRow, type RoutineTickRow } from "@/lib/export/routines";
import { studyContextToFile } from "@/lib/studyContext";

import {
  BACKUP_FORMAT,
  BACKUP_ORDER,
  BACKUP_PARTS,
  BACKUP_VERSION,
  MAX_ROWS,
  encodeRow,
  leftOutTables,
  parseBackup,
  type BackupFile,
  type BackupPart,
} from "@/lib/backup";

export const backupQueries = {
  /** 🔴 "Start fresh": deletes everything the user owns (plan, questions, mocks, answers, ticks, milestones, courses…).
   *  The screen clears the browser's own storage after this and goes back to /onboarding. */
  "app.startFresh": guarded(
    "starting fresh",
    write(EVERY_TABLE, (sql) => {
      wipeCourses(sql);
      wipeAll(sql);
      return true;
    }),
  ),

  /** "Export progress": everything as one JSON text (lib/backup.ts), the Mistake log in it on its own,
   *  study-context.json's object (lib/studyContext.ts; null with neither a plan nor a question) and routines.json's
   *  (lib/export/routines.ts; null when it is turned off or there are none). Follows the user's export choices
   *  (lib/export/options.ts), returned as `options`: with "Routines in progress.json" off, the routine tables stay
   *  out and the file says so in `left_out`. `now`: tests only. */
  "backup.export": read([...new Set<TableName>([...EVERY_TABLE, ...CONTEXT_TABLES])], (sql, p?: { now?: number }) => {
    const now = p?.now ?? Date.now();
    const options = exportOptions(settingsIn(sql));
    const leftOut: BackupPart[] = options.routinesInProgress ? [] : ["routines"];
    const skip = leftOutTables({ left_out: leftOut });
    const tables: BackupFile["tables"] = {};
    let questions = 0;
    let answers = 0;
    for (const t of BACKUP_ORDER) {
      if (skip.has(t)) continue;
      const rows = oldRows(sql, t);
      if (!rows.length) continue;
      tables[t] = rows.map((r) => encodeRow(r));
      if (t === "questions") questions = rows.length;
      if (t === "question_answers") answers = rows.length;
    }
    const input = studyContextInput(sql, now);
    const mistakes = input?.mistakes ?? null;
    const file: BackupFile = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      schema_version: OLD_SCHEMA_VERSION,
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
  }),

  /** 🔴 Restores a backup: REPLACES everything in the database with the file's rows, except the parts the file
   *  says it leaves out (`left_out`: those keep what the browser has). The file and its column names are checked
   *  first, so a refused file deletes nothing; a database error part-way rolls it all back. A backup from an older
   *  database version gets the same row repairs its migrations make. */
  "backup.import": guarded(
    "importing progress",
    write(EVERY_TABLE, (sql, p: { text: string }) => {
      const { backup, errors, summary } = parseBackup(p.text, OLD_SCHEMA_VERSION);
      if (!backup) return { ok: false as const, errors };
      return withOldDatabase((old) => {
        const unknown = unknownOldColumns(old, backup.tables);
        if (unknown.length) return { ok: false as const, errors: unknown };
        dropCounting(old);
        fillOld(old, backup);
        bulkLoad(sql, () => {
          wipeAll(sql, new Set<TableName>([...leftOutTables(backup), "files"] as TableName[]));
          keepFiles(sql, new Set((backup.tables.images ?? []).map((r) => String(r.hash))));
          moveData(old, sql);
        });
        return { ok: true as const, ...summary! };
      });
    }),
  ),
};
