-- Version 6: suspended questions (docs/STATS.md §6). A suspended question is dimmed in practice and left out
-- of new mock attempts, the plan and every statistic until it is brought back; its answers are kept.
-- Reasons: lib/suspend.ts (checked there, so a new one needs no migration). suspended_links remembers the plan days it was on, with their ticks, to put them back.
ALTER TABLE questions ADD COLUMN suspended_at INTEGER;
ALTER TABLE questions ADD COLUMN suspend_reason TEXT CHECK ((suspend_reason IS NULL) = (suspended_at IS NULL));
ALTER TABLE questions ADD COLUMN suspended_links TEXT
  CHECK (suspended_links IS NULL OR (json_valid(suspended_links) AND json_type(suspended_links) = 'array'));
