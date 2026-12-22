// The first Orbit database (db/schema.sql + db/migrations/), which the live app no longer uses. It is still opened in
// memory to read a progress.json (its `tables` are that database's rows, lib/backup.ts) and once per browser to move
// what it saved into the platform database (lib/platform/open.ts).

import type { Sql } from "@/lib/db/sql";

/** Its last version: what an exported progress.json says it is, and the newest one an import accepts. */
export const OLD_SCHEMA_VERSION = 14;

let opener: (() => { sql: Sql; close: () => void }) | null = null;

/** The database worker (and bun run check) says how to make an empty one: a query can't load SQLite itself. */
export function setOldDatabase(make: () => { sql: Sql; close: () => void }) {
  opener = make;
}

/** Runs `work` on an empty old database in memory, then throws it away. */
export function withOldDatabase<T>(work: (old: Sql) => T): T {
  if (!opener) throw new Error("This part of Orbit can't read backups.");
  const old = opener();
  try {
    return work(old.sql);
  } finally {
    old.close();
  }
}
