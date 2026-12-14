-- Version 8: day routines (docs/PLANS.md §6). A routine is one day broken into quests and a timeline, written by an AI
-- chat as an `orbit-routine` file (lib/routineFile.ts) and pasted on the Planner's Routine view. It belongs to a date,
-- not to a plan day, so it works on any date and stays when the plan is replaced. The file is checked before it is
-- saved and kept as JSON text; the ticks on its steps are rows of their own, so they survive a routine being replaced
-- with one that keeps the same quest ids.
CREATE TABLE day_routines (
  on_date   TEXT PRIMARY KEY CHECK (on_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  routine   TEXT NOT NULL CHECK (json_valid(routine)),
  saved_at  INTEGER NOT NULL
) STRICT;
CREATE TABLE day_routine_ticks (
  on_date   TEXT NOT NULL REFERENCES day_routines(on_date) ON DELETE CASCADE,
  step      TEXT NOT NULL CHECK (length(step) BETWEEN 3 AND 60),
  done_at   INTEGER NOT NULL,
  PRIMARY KEY (on_date, step)
) STRICT;
