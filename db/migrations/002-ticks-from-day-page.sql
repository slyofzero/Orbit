-- Version 2: a plan day's question is ticked only when it is answered on that day's own practice page
-- (/practice/day?date=), whatever the date: past, today or future. `question.record` writes the tick
-- (lib/db/queries/question.ts), because only it knows which page the answer came from. Until now this trigger ticked
-- every linked day up to today, wherever the question was answered. Rules: docs/PLANS.md §2.
-- Ticks already there stay. lib/db/migrations.ts also runs EARLY_TICKS_SQL (lib/db/earlyTicks.ts) after this.
DROP TRIGGER IF EXISTS plan_question_ticks_from_answer;
