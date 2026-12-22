/// <reference lib="webworker" />
// Opens a restore point as a database of its own, in memory, and runs READ queries on it, so an old version can be
// exported by the same code as the live data (lib/export/progress.ts). Never touches the stored database, and the app
// stays usable meanwhile. Started by lib/db/version.ts, one per version.

import sqlite3InitModule from "@sqlite.org/sqlite-wasm";
import coreSql from "@/db/platform/core.sql";
import examSql from "@/db/platform/exam.sql";
import { createPlatform } from "@/lib/platform/open";
import { QUERIES, type QueryDef } from "@/lib/db/queries";
import { openVersion, type VersionFile } from "@/lib/db/queries/restorePoints";
import { transaction, type Sql } from "@/lib/db/sql";
import { wrap } from "@/lib/db/wasm";

export type VersionRequest =
  | { type: "open"; id: number; file: VersionFile }
  | { type: "call"; id: number; name: string; params: unknown };
export type VersionReply = { id: number; data: unknown } | { id: number; error: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;
let sql: Sql | null = null;

async function open(file: VersionFile) {
  const sqlite3 = await sqlite3InitModule();
  const db = wrap(new sqlite3.oo1.DB(":memory:"));
  db.exec("PRAGMA foreign_keys = ON;");
  transaction(db, () => {
    createPlatform(db, coreSql + examSql);
    openVersion(db, file);
  });
  sql = db;
  return true;
}

function call(name: string, params: unknown) {
  const def = (QUERIES as unknown as Record<string, QueryDef<unknown, unknown>>)[name];
  if (!sql || def?.kind !== "read") throw new Error(`Can't run "${name}" on a restore point.`);
  return def.run(sql, params);
}

scope.onmessage = async (e: MessageEvent<VersionRequest>) => {
  const m = e.data;
  try {
    const data = m.type === "open" ? await open(m.file) : call(m.name, m.params);
    scope.postMessage({ id: m.id, data } satisfies VersionReply);
  } catch (err) {
    scope.postMessage({ id: m.id, error: err instanceof Error ? err.message : String(err) } satisfies VersionReply);
  }
};
