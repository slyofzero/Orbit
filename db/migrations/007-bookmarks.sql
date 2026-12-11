-- Version 7: bookmarked questions (docs/STATS.md §7). A bookmark is a mark you set yourself, with an optional note on
-- why; it changes nothing else (counts, stats, the plan). The Practice page's Bookmarks tab lists them, and the note
-- shows above the question wherever it comes up again. The note is kept only while bookmarked.
ALTER TABLE questions ADD COLUMN bookmarked_at INTEGER;
ALTER TABLE questions ADD COLUMN bookmark_note TEXT
  CHECK (bookmark_note IS NULL OR (bookmarked_at IS NOT NULL AND length(bookmark_note) BETWEEN 1 AND 1000));
CREATE INDEX questions_bookmarked ON questions(bookmarked_at) WHERE bookmarked_at IS NOT NULL;
