// Building blocks for the named queries: the QueryDef shape and the read() / write() helpers.

import type { Sql, TableName } from "@/lib/db/sql";

/** A condition on rows of `question_answers`: not an answer to a suspended question. Every statistic needs it
 *  (docs/STATS.md §6); the query must list `questions` among its tables. */
export const ANSWER_COUNTS = "question_id NOT IN (SELECT id FROM v_questions WHERE suspended_at IS NOT NULL)";

export interface QueryDef<P, R> {
  kind: "read" | "write";
  tables: readonly TableName[];
  run: (sql: Sql, params: P) => R;
}

export function read<P = void, R = unknown>(
  tables: readonly TableName[],
  run: (sql: Sql, params: P) => R,
): QueryDef<P, R> {
  return { kind: "read", tables, run };
}
export function write<P = void, R = unknown>(
  tables: readonly TableName[],
  run: (sql: Sql, params: P) => R,
): QueryDef<P, R> {
  return { kind: "write", tables, run };
}
