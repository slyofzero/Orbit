-- Version 13: which restore point the user rolled back to ("You are here" in Settings → Data → Restore points). One row
-- at most, only while rolled back. Its own table, not a column of restore_points: a column after the big `data` BLOB
-- would make every list read through it.
CREATE TABLE restore_current (
  id        INTEGER PRIMARY KEY CHECK (id = 1),
  point_id  INTEGER NOT NULL REFERENCES restore_points(id) ON DELETE CASCADE
) STRICT;
