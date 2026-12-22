/// <reference lib="webworker" />
// The database worker. Started by lib/db/client.ts in the ONE tab that holds the database lock
// (the leader); other tabs reach it through that tab. It is the only code that touches SQLite.
//
//   1. Loads SQLite WASM and the OPFS "opfs-sahpool" storage, opens /orbit-<profile>-platform.sqlite3.
//   2. Sets the connection PRAGMAs. A new file gets the tables of db/platform/ and everything the first Orbit saved in
//      /orbit-<profile>.sqlite3, which stays as it is (lib/platform/open.ts).
//   3. Runs named queries (lib/db/queries/): reads directly, writes in one transaction, and
//      reports every table a write may have changed (lib/db/effects.ts).
//   4. Deletes pictures no question uses (`image.sweep`, lib/db/queries/image.ts) when it opens and every hour.

import sqlite3InitModule from "@sqlite.org/sqlite-wasm";
import coreSql from "@/db/platform/core.sql";
import examSql from "@/db/platform/exam.sql";
import oldSchemaSql from "@/db/schema.sql";
import { readEffects, affectedTables, type Effects } from "@/lib/db/effects";
import { migrate } from "@/lib/db/migrate";
import { IMAGE_SWEEP_EVERY_MS } from "@/lib/images";
import { MIGRATIONS } from "@/lib/db/migrations";
import { QUERIES, type QueryDef } from "@/lib/db/queries";
import { transaction, type Sql } from "@/lib/db/sql";
import { wrap, type Sqlite3 } from "@/lib/db/wasm";
import { PLATFORM_VERSION, openPlatform } from "@/lib/platform/open";
import { setOldDatabase } from "@/lib/platform/oldSchema";
import type { OpenInfo, Reply, WorkerReply, WorkerRequest } from "@/lib/db/protocol";

const scope = self as unknown as DedicatedWorkerGlobalScope;
const post = (msg: WorkerReply) => scope.postMessage(msg);

let sql: Sql | null = null;
let effects: Effects = new Map();

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The storage pool. Retries for a few seconds: when the previous leader tab has just closed,
 *  the browser may not have released its file handles yet. */
async function installPool(sqlite3: Sqlite3) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      return await sqlite3.installOpfsSAHPoolVfs({
        name: "orbit",
        initialCapacity: 12, // each profile uses ~2 files (database + journal)
        preserveOnInitFailure: true, // a failed try must never wipe the stored files
        forceReinitIfPreviouslyFailed: true,
      } as Parameters<Sqlite3["installOpfsSAHPoolVfs"]>[0]);
    } catch (e) {
      lastError = e;
      await wait(250);
    }
  }
  throw lastError;
}

async function open(profile: string): Promise<OpenInfo> {
  const t0 = performance.now();
  if (!/^[a-z0-9_-]{1,40}$/i.test(profile)) throw new Error(`Bad profile name: ${profile}`);
  if (!navigator.storage?.getDirectory) throw new Error("This browser has no private file storage (OPFS).");
  const sqlite3 = await sqlite3InitModule();
  const pool = await installPool(sqlite3);
  const file = `/orbit-${profile}-platform.sqlite3`;
  const oldFile = `/orbit-${profile}.sqlite3`;
  const db = new pool.OpfsSAHPoolDb(file);
  sql = wrap(db);
  sql.exec(`PRAGMA foreign_keys = ON;
            PRAGMA synchronous = NORMAL;
            PRAGMA temp_store = MEMORY;
            PRAGMA cache_size = -4000;`);
  setOldDatabase(() => {
    const memory = new sqlite3.oo1.DB(":memory:");
    const old = wrap(memory);
    old.exec("PRAGMA foreign_keys = ON;");
    migrate(old, oldSchemaSql, MIGRATIONS);
    return { sql: old, close: () => memory.close() };
  });
  let oldDb: InstanceType<typeof pool.OpfsSAHPoolDb> | null = null;
  let from: number;
  try {
    from = openPlatform(sql, coreSql + examSql, () => {
      if (!pool.getFileNames().includes(oldFile)) return null;
      oldDb = new pool.OpfsSAHPoolDb(oldFile);
      const old = wrap(oldDb);
      old.exec("PRAGMA foreign_keys = ON;");
      migrate(old, oldSchemaSql, MIGRATIONS);
      return old;
    });
  } finally {
    (oldDb as { close(): void } | null)?.close();
  }
  const to = PLATFORM_VERSION;
  effects = readEffects(sql);
  sweepImages();
  setInterval(sweepImages, IMAGE_SWEEP_EVERY_MS);
  const reads: Record<string, string[]> = {};
  for (const [name, def] of Object.entries(QUERIES) as [string, QueryDef<unknown, unknown>][])
    if (def.kind === "read") reads[name] = [...def.tables];
  return {
    file,
    sqliteVersion: sqlite3.version.libVersion,
    schemaVersion: to,
    migratedFrom: from,
    reads,
    openMs: Math.round(performance.now() - t0),
  };
}

/** Deletes pictures no question uses (`image.sweep`). Housekeeping: a failure is logged, never shown. */
function sweepImages() {
  const r = call("image.sweep", {});
  if (!r.ok) console.warn("Orbit: picture clean-up failed:", r.error);
}

function call(name: string, params: unknown): Reply {
  if (!sql) return { ok: false, error: "The database is not open." };
  const def = (QUERIES as unknown as Record<string, QueryDef<unknown, unknown>>)[name];
  if (!def) return { ok: false, error: `Unknown query "${name}".` };
  const db = sql;
  try {
    if (def.kind === "read") return { ok: true, data: def.run(db, params), changed: [] };
    const data = transaction(db, () => def.run(db, params));
    return { ok: true, data, changed: affectedTables(def.tables, effects) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

scope.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data;
  if (msg.type === "open") {
    try {
      post({ type: "ready", info: await open(msg.profile) });
    } catch (err) {
      post({ type: "open-failed", error: err instanceof Error ? err.message : String(err) });
    }
  } else if (msg.type === "call") {
    post({ type: "reply", wid: msg.wid, reply: call(msg.name, msg.params) });
  }
};
