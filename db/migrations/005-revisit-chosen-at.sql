-- Version 5: when a day's Revisit date was chosen (docs/PLANS.md §2b). A plan can repeat a question on several days; the
-- day it was last ticked on, or whose date was chosen later than that, decides when it comes back. Choices made before
-- this have 0 (unknown), so for those only the ticks decide.
ALTER TABLE plan_day_revisits ADD COLUMN chosen_at INTEGER NOT NULL DEFAULT 0;
