// Pictures (table `files`, stored once by content hash; docs/COMPONENTS.md "Pictures"). Named queries
// (docs/STORAGE.md §2); how to write one: lib/db/queries/index.ts. The editor saves a picked or pasted file with
// `image.add` and writes `![alt](img:<hash>)` into the text; screens show it through `image.get`.
//
// How often a picture is used = its rows in `question_images` (one per question using it; filled when a question is
// saved, removed with the question). That is the count, so it can never drift from the questions. A picture used 0
// times is deleted by `image.sweep`, which the database worker runs when it opens and every hour
// (lib/db/worker.ts), once the picture is older than UNUSED_IMAGE_GRACE_MS.

import { addFile } from "@/lib/db/queries/rows";
import { read, write } from "@/lib/db/queries/core";
import { UNUSED_IMAGE_GRACE_MS, imageProblem } from "@/lib/images";

export const imageQueries = {
  /** Saves a picture (checked: an image type, 1 byte to 5 MB, `hash` = lib/images.ts hashImage of the bytes, made by
   *  the caller because a query can't wait) and returns its name. The same bytes are stored once. */
  "image.add": write(
    ["files"],
    (
      sql,
      p: { hash: string; bytes: Uint8Array; mime: string; width?: number | null; height?: number | null },
    ): { ok: true; hash: string } | { ok: false; error: string } => {
      const problem = imageProblem({ type: p.mime, size: p.bytes.byteLength });
      if (problem) return { ok: false, error: problem };
      if (p.bytes.byteLength === 0) return { ok: false, error: "That picture is empty." };
      const hash = p.hash;
      if (!/^h[0-9a-f]{32}$/.test(hash)) return { ok: false, error: "That picture has no valid name." };
      addFile(
        sql,
        {
          hash,
          mime: p.mime,
          width: p.width && p.width > 0 ? Math.round(p.width) : null,
          height: p.height && p.height > 0 ? Math.round(p.height) : null,
          bytes: p.bytes,
        },
        Date.now(),
      );
      return { ok: true, hash };
    },
  ),

  /** One picture's type and bytes, or null when there is none by that name. */
  "image.get": read(
    ["files"],
    (sql, p: { hash: string }) =>
      sql.get<{ mime: string; bytes: Uint8Array }>("SELECT mime, bytes FROM files WHERE hash = ?", [p.hash]) ?? null,
  ),

  /** Stored pictures with how many questions use each (0 = unused, swept once old enough), most used first, a page
   *  at a time (`limit` at most 200). The picture bytes are not loaded. */
  "image.usage": read(["files", "question_images"], (sql, p: { limit: number; offset?: number }) =>
    sql.all<{ hash: string; mime: string; size: number; added_at: number; uses: number }>(
      `SELECT i.hash, i.mime, i.size, i.added_at,
              (SELECT count(*) FROM question_images qi WHERE qi.hash = i.hash) AS uses
       FROM files i ORDER BY uses DESC, i.added_at DESC LIMIT ? OFFSET ?`,
      [Math.max(1, Math.min(200, Math.floor(p.limit))), Math.max(0, Math.floor(p.offset ?? 0))],
    ),
  ),

  /** Deletes every picture no question uses that is older than UNUSED_IMAGE_GRACE_MS (`now` for tests).
   *  A picture named in a bookmark note (`img:<hash>` in `question_bookmarks.note`) counts as used too: notes have no
   *  `question_images` rows (saving the question rewrites those from its own text). Returns how many went. */
  "image.sweep": write(["files"], (sql, p: { now?: number } = {}): { removed: number } => {
    const before = (p?.now ?? Date.now()) - UNUSED_IMAGE_GRACE_MS;
    const removed = sql.run(
      `DELETE FROM files WHERE added_at < ?
         AND NOT EXISTS (SELECT 1 FROM question_images qi WHERE qi.hash = files.hash)
         AND NOT EXISTS (SELECT 1 FROM item_files f WHERE f.hash = files.hash)
         AND NOT EXISTS (SELECT 1 FROM question_bookmarks b WHERE b.note IS NOT NULL
                           AND instr(b.note, 'img:' || files.hash) > 0)`,
      [before],
    );
    return { removed };
  }),
};
