-- Version 12: restore points (docs/STORAGE.md §6 "Restore points"). Just before a big change (an import, a bulk edit, a
-- delete-all) the whole database is kept as one compressed copy, so it can be rolled back in the app. The copy leaves
-- the picture bytes out: a picture stays in `images`, and only when it is deleted there while a restore point still
-- needs it does the trigger below move it to `restore_images`. Queries: lib/db/queries/restorePoints.ts. These tables
-- are never in a backup file, and restoring a backup or "Start fresh" leaves them alone.
CREATE TABLE restore_points (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,          -- never reused, so an old Undo can't hit a newer one
  kind        TEXT NOT NULL CHECK (kind IN ('change', 'latest')),
  label       TEXT NOT NULL CHECK (length(label) > 0),
  created_at  INTEGER NOT NULL,
  plan        TEXT,
  questions   INTEGER NOT NULL,
  answers     INTEGER NOT NULL,
  data        BLOB NOT NULL CHECK (length(data) > 0)      -- last: reading the columns above never loads it
) STRICT;
CREATE UNIQUE INDEX restore_points_one_latest ON restore_points(kind) WHERE kind = 'latest';
CREATE TABLE restore_point_images (
  hash      TEXT NOT NULL,
  point_id  INTEGER NOT NULL REFERENCES restore_points(id) ON DELETE CASCADE,
  PRIMARY KEY (hash, point_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX restore_point_images_by_point ON restore_point_images(point_id);
CREATE TABLE restore_images (
  hash      TEXT PRIMARY KEY,
  mime      TEXT NOT NULL,
  width     INTEGER,
  height    INTEGER,
  added_at  INTEGER NOT NULL,
  bytes     BLOB NOT NULL
) STRICT;
CREATE TRIGGER images_keep_for_restore BEFORE DELETE ON images
WHEN EXISTS (SELECT 1 FROM restore_point_images p WHERE p.hash = OLD.hash)
BEGIN
  INSERT INTO restore_images (hash, mime, width, height, added_at, bytes)
  SELECT OLD.hash, OLD.mime, OLD.width, OLD.height, OLD.added_at, OLD.bytes
  WHERE NOT EXISTS (SELECT 1 FROM restore_images r WHERE r.hash = OLD.hash);
END;
