-- Version 14: every edit keeps a restore point, not only the big changes. The points made by a single edit (a plan day,
-- a question, a mock test…) are listed here and counted on their own, so a few small edits never push out the copy
-- from before an import. Its own table for the same reason as restore_current (013).
CREATE TABLE restore_edits (
  point_id  INTEGER PRIMARY KEY REFERENCES restore_points(id) ON DELETE CASCADE
) STRICT;
