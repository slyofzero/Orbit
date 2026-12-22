-- Version 11: a linked question's group (docs/PLANS.md §5c). Link questions and Add more questions let the AI put a
-- day's questions in named groups (at most 4 words, lib/planLinks.ts GROUP_LIMITS); the day's practice page shows
-- them as titled runs when the date has no routine (a routine's own groups win). NULL = in no group. Old rows and old
-- backups have none, so nothing changes for them.
ALTER TABLE plan_day_questions ADD COLUMN group_name TEXT
  CHECK (group_name IS NULL OR length(group_name) BETWEEN 1 AND 60);
