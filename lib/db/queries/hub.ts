// Orbit Hub: which of its plans, mock tests and question banks this profile already has.
// Named queries (docs/STORAGE.md §2); how to write one: lib/db/queries/index.ts. Importing uses plan.import and
// pack.import, the same as an upload.

import { read } from "@/lib/db/queries/core";

const MAX_BANKS = 200;

export const hubQueries = {
  /** The active plan's name (null = none), the file hashes of the imported packs, the mock tests' names, and which of
   *  `banks` (a file and a few of its question ids, HubQuestions.probe) are here: every one of those ids is found. */
  "hub.have": read(
    ["plans", "question_banks", "items", "mocks", "questions", "question_suspensions", "question_bookmarks"],
    (
      sql,
      p: { banks: { file: string; probe: string[] }[] },
    ): { plan: string | null; packs: string[]; mocks: string[]; banks: string[] } => ({
      plan: sql.get<{ name: string }>("SELECT name FROM v_active_plan LIMIT 1")?.name ?? null,
      packs: sql
        .all<{
          file_hash: string;
        }>("SELECT file_hash FROM v_banks WHERE file_hash IS NOT NULL ORDER BY imported_at DESC, id LIMIT 500")
        .map((r) => r.file_hash),
      mocks: sql
        .all<{ name: string }>("SELECT name FROM v_mocks WHERE retired_at IS NULL ORDER BY position, id LIMIT 500")
        .map((r) => r.name),
      banks: p.banks
        .slice(0, MAX_BANKS)
        .filter(
          (b) =>
            b.probe.length > 0 &&
            b.probe.every((id) =>
              sql.get("SELECT 1 FROM v_questions WHERE (id = ? OR legacy_id = ?) AND retired_at IS NULL LIMIT 1", [
                id,
                id,
              ]),
            ),
        )
        .map((b) => b.file),
    }),
  ),
};
