// Every schema change after version 1, in order. Only the worker imports this file.
//
// To change the schema:
//   1. Write db/migrations/002-what-it-does.sql (ALTER TABLE / CREATE … ; no PRAGMA needed).
//   2. Add it below:  import m002 from "@/db/migrations/002-what-it-does.sql";
//                     { version: 2, sql: m002 },
//   3. Update the matching types in types/tables/, add it to MIGRATIONS in scripts/checks/helpers.ts (bun can't import
//      .sql as text) and run bun run check.
//   4. Older backups must still restore: if the migration changes rows, `replaceAll`
//      (lib/db/queries/replace.ts: backups and restore points) does the same to them.
// Never edit db/schema.sql or a migration once it has shipped.

import m002 from "@/db/migrations/002-ticks-from-day-page.sql";
import m003 from "@/db/migrations/003-day-revisits.sql";
import m004 from "@/db/migrations/004-revisit-default.sql";
import m005 from "@/db/migrations/005-revisit-chosen-at.sql";
import m006 from "@/db/migrations/006-suspend-questions.sql";
import m007 from "@/db/migrations/007-bookmarks.sql";
import m008 from "@/db/migrations/008-day-routines.sql";
import m009 from "@/db/migrations/009-suspend-duplicate-of.sql";
import m010 from "@/db/migrations/010-day-catch-up.sql";
import m011 from "@/db/migrations/011-link-groups.sql";
import m012 from "@/db/migrations/012-restore-points.sql";
import m013 from "@/db/migrations/013-restore-current.sql";
import m014 from "@/db/migrations/014-restore-edits.sql";
import { EARLY_TICKS_SQL } from "@/lib/db/earlyTicks";
import type { Migration } from "@/lib/db/migrate";

export const MIGRATIONS: Migration[] = [
  { version: 2, sql: m002 + EARLY_TICKS_SQL },
  { version: 3, sql: m003 },
  { version: 4, sql: m004 },
  { version: 5, sql: m005 },
  { version: 6, sql: m006 },
  { version: 7, sql: m007 },
  { version: 8, sql: m008 },
  { version: 9, sql: m009 },
  { version: 10, sql: m010 },
  { version: 11, sql: m011 },
  { version: 12, sql: m012 },
  { version: 13, sql: m013 },
  { version: 14, sql: m014 },
];
