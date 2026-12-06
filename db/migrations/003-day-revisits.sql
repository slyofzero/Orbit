-- Version 3: the Mistake log's "Revisit" choice (docs/PLANS.md §2b). One row per plan day whose wrong questions should
-- come back on a later date; no row = off. The mistakes themselves are never stored: they follow from the answers.
CREATE TABLE plan_day_revisits (
  day_id      INTEGER PRIMARY KEY REFERENCES plan_days(id) ON DELETE CASCADE,
  revisit_on  TEXT NOT NULL CHECK (revisit_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
) STRICT;
CREATE INDEX plan_day_revisits_by_date ON plan_day_revisits(revisit_on);
