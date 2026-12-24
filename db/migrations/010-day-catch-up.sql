-- Version 10: catch-up work placed on a day (docs/PLANS.md §2c), both set through Edit plan → Change days with JSON.
-- question_revisits: one mistake's own Revisit date, which beats its day's (plan_day_revisits) when chosen later. NULL =
-- off. The mistakes themselves are still never stored: they follow from the answers.
CREATE TABLE question_revisits (
  plan_id      TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  question_id  TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  revisit_on   TEXT CHECK (revisit_on IS NULL OR revisit_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  chosen_at    INTEGER NOT NULL,
  PRIMARY KEY (plan_id, question_id)
) STRICT, WITHOUT ROWID;
-- plan_day_pending: a question left undone on an earlier day, put on this day to catch up. It stays linked to its own
-- day (it doesn't count on this one); answering it on this day's catch-up page ticks it there.
CREATE TABLE plan_day_pending (
  day_id       INTEGER NOT NULL REFERENCES plan_days(id) ON DELETE CASCADE,
  question_id  TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  position     REAL NOT NULL,
  PRIMARY KEY (day_id, question_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX plan_day_pending_by_question ON plan_day_pending(question_id);
