// Makes a new platform database file ready (db/platform/): its tables, and everything the browser's old database holds.
// All in one transaction and checked row by row, so it is either complete or not there at all. The old file is only
// read from: it stays as it was, and an older Orbit still opens it.

import { bulkLoad } from "@/lib/platform/bulk";
import { transaction, type Sql } from "@/lib/db/sql";
import { compareData } from "@/lib/platform/compareData";
import { moveData } from "@/lib/platform/moveData";

/** The version db/platform/*.sql sets. */
export const PLATFORM_VERSION = 1;

/** Returns the version the file had (0 = it was new). `openOld`: the old database, or null when there is none. */
export function openPlatform(sql: Sql, schema: string, openOld: () => Sql | null): number {
  const from = sql.get<{ user_version: number }>("PRAGMA user_version")!.user_version;
  if (from > PLATFORM_VERSION)
    throw new Error(
      `This data was saved by a newer version of Orbit (schema ${from}; this one knows ${PLATFORM_VERSION}). Reload the page.`,
    );
  if (from > 0) return from;
  const old = openOld();
  transaction(sql, () => {
    sql.exec(schema);
    if (!old) return;
    bulkLoad(sql, () => moveData(old, sql));
    const wrong = compareData(old, sql).filter((c) => !c.same);
    if (wrong.length)
      throw new Error(
        `Your saved data couldn't be moved to the new database (${wrong.map((c) => c.what).join(", ")}). Nothing was changed: it is still where it was.`,
      );
  });
  return 0;
}
