-- Version 9: a question suspended as a repeat ("duplicate", lib/suspend.ts) remembers which question it repeats. The id
-- is asked for whenever a question is newly suspended as a repeat; questions suspended so before this have none, which
-- is fine. No foreign key: the original may be deleted later, and the note then just names an id that is gone.
ALTER TABLE questions ADD COLUMN suspend_of TEXT CHECK (suspend_of IS NULL OR suspend_reason = 'duplicate');
