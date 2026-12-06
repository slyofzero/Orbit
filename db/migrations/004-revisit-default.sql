-- Version 4: a day's mistakes come back 3 days later unless the user chose otherwise (docs/PLANS.md §2b), so "no row"
-- now means the default and "off" has to be saved: revisit_on may be NULL (= off). SQLite can't drop a NOT NULL, so
-- the table is made again. Dates already chosen stay.
CREATE TABLE plan_day_revisits_new (
  day_id      INTEGER PRIMARY KEY REFERENCES plan_days(id) ON DELETE CASCADE,
  revisit_on  TEXT CHECK (revisit_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')
) STRICT;
INSERT INTO plan_day_revisits_new SELECT day_id, revisit_on FROM plan_day_revisits;
DROP TABLE plan_day_revisits;
ALTER TABLE plan_day_revisits_new RENAME TO plan_day_revisits;
