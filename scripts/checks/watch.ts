// Watches every named query the other checks run (imported first in scripts/check.ts): which ran, and which tables their
// SQL names. scripts/checks/coverage.ts (imported last) then checks that all ran and that each lists its tables: a
// screen refreshes only when a table its query lists changes, so a missing one shows old data.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { affectedTables, readEffects } from "@/lib/db/effects";
import { QUERIES, type QueryDef } from "@/lib/db/queries";
import { COURSES_SQL } from "@/lib/platform/courses";
import { TABLES, type Sql } from "@/lib/db/sql";

const folder = join(import.meta.dir, "..", "..", "db", "platform");
const ddl = ["core.sql", "exam.sql"]
  .map((f) => readFileSync(join(folder, f), "utf8"))
  .concat(COURSES_SQL)
  .join("\n");
const real = new Set<string>(TABLES);
const views = new Map(
  [...ddl.replace(/--.*/g, "").matchAll(/CREATE VIEW (\w+) AS([\s\S]*?);/g)].map((m) => [m[1], m[2]]),
);

/** The real tables a SELECT reads, looking through views. */
export function tablesRead(query: string, seen = new Set<string>()): Set<string> {
  const out = new Set<string>();
  for (const [, name] of query.matchAll(/\b(?:FROM|JOIN)\s+(\w+)/gi)) {
    if (real.has(name)) out.add(name);
    const view = views.get(name);
    if (!view || seen.has(name)) continue;
    seen.add(name);
    for (const t of tablesRead(view, seen)) out.add(t);
  }
  return out;
}

/** The real table a statement writes to. */
export function tableWritten(statement: string): string | null {
  const m = /^\s*(?:INSERT\s+(?:OR\s+\w+\s+)?INTO|UPDATE(?:\s+OR\s+\w+)?|DELETE\s+FROM)\s+(\w+)/i.exec(statement);
  return m && real.has(m[1]) ? m[1] : null;
}

export const ran = new Set<string>();
/** "query: table" for each one missing from a query's `tables`. */
export const unlisted = new Set<string>();

let inside = false; // a query run by another one is part of that one
for (const [name, def] of Object.entries(QUERIES) as [string, QueryDef<unknown, unknown>][]) {
  const run = def.run;
  def.run = (sql: Sql, params: unknown) => {
    if (inside) return run(sql, params);
    const used = new Set<string>();
    const note = (q: string) => {
      if (def.kind === "read") for (const t of tablesRead(q)) used.add(t);
      const written = tableWritten(q);
      if (written) used.add(written);
    };
    const watched: Sql = {
      ...sql,
      all: (q, p) => (note(q), sql.all(q, p)),
      get: (q, p) => (note(q), sql.get(q, p)),
      run: (q, p) => (note(q), sql.run(q, p)),
    };
    inside = true;
    try {
      const result = run(watched, params);
      ran.add(name);
      return result;
    } finally {
      inside = false;
      const listed = new Set(def.kind === "read" ? def.tables : affectedTables(def.tables, readEffects(sql)));
      for (const t of used) if (!listed.has(t)) unlisted.add(`${name}: ${t}`);
    }
  };
}
