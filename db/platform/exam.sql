-- =============================================================================
-- Orbit platform schema: the EXAM app
-- Loaded right after db/platform/core.sql, into the same database. Holds everything only the exam app knows about:
-- subjects, questions, mock tests, answers, and which questions a plan's day asks for. Types: types/platform/exam.ts.
--
-- What moved to the core: a pack and a mock are `items` (name, position, dates, retired_at) with their own details
-- here; pictures are `files`; a plan's tasks are `tasks`; a day's linked questions are a `practice_sets` task, so
-- Today shows them next to every other app's work without knowing what a question is.
-- Questions are NOT items: there are thousands, and they are found inside this app.
-- =============================================================================

INSERT INTO apps(id, name, position) VALUES ('exam', 'Exam', 1);
INSERT INTO item_kinds(app_id, kind, name) VALUES ('exam', 'bank', 'Question bank'), ('exam', 'mock', 'Mock test');

-- =============================================================================
-- CATALOG
-- =============================================================================

CREATE TABLE subjects (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  position   REAL NOT NULL DEFAULT 0,
  legacy_id  TEXT UNIQUE
) STRICT;

CREATE TABLE topics (
  id          TEXT PRIMARY KEY,
  subject_id  TEXT NOT NULL REFERENCES subjects(id),
  name        TEXT NOT NULL,
  position    REAL NOT NULL DEFAULT 0,
  legacy_id   TEXT UNIQUE,
  retired_at  INTEGER,
  UNIQUE (subject_id, name)
) STRICT;
CREATE INDEX topics_by_subject ON topics(subject_id, position);

-- STATE: the user's own rating of a topic. No row = not rated.
CREATE TABLE topic_ratings (
  topic_id    TEXT PRIMARY KEY REFERENCES topics(id) ON DELETE CASCADE,
  rating      TEXT NOT NULL CHECK (rating IN ('know', 'shaky', 'no_idea')),
  updated_at  INTEGER NOT NULL
) STRICT;

-- A question bank (a pack in the first Orbit): the file its questions came from. Name and dates: items.
CREATE TABLE question_banks (
  id         TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
  file_name  TEXT,
  file_hash  TEXT                          -- SHA-256 of the imported file
) STRICT;
CREATE INDEX question_banks_by_file_hash ON question_banks(file_hash) WHERE file_hash IS NOT NULL;
CREATE TRIGGER question_banks_kind BEFORE INSERT ON question_banks
WHEN NOT EXISTS (SELECT 1 FROM items WHERE id = new.id AND app_id = 'exam' AND kind = 'bank') BEGIN
  SELECT RAISE(ABORT, 'question_banks: the item is not a question bank');
END;

-- =============================================================================
-- QUESTIONS
-- =============================================================================

CREATE TABLE questions (
  id              TEXT PRIMARY KEY,
  type            TEXT NOT NULL CHECK (type IN ('mcq', 'msq', 'nat', 'str', 'code')),
  topic_id        TEXT NOT NULL REFERENCES topics(id),
  bank_id         TEXT REFERENCES question_banks(id) ON DELETE SET NULL,   -- NULL = added by hand
  pool            TEXT NOT NULL DEFAULT 'practice' CHECK (pool IN ('practice', 'mock')),
  marks           REAL NOT NULL CHECK (marks > 0),
  negative_marks  REAL NOT NULL DEFAULT 0 CHECK (negative_marks >= 0),
  difficulty      TEXT NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  stem            TEXT NOT NULL,
  explanation     TEXT,
  content_hash    TEXT NOT NULL,
  legacy_id       TEXT UNIQUE,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL,
  retired_at      INTEGER
) STRICT;
CREATE INDEX questions_by_topic ON questions(topic_id, difficulty);
CREATE INDEX questions_by_bank ON questions(bank_id) WHERE bank_id IS NOT NULL;
CREATE INDEX questions_by_hash ON questions(content_hash);

-- STATE: a suspended question is dimmed in practice and left out of new mock attempts, the plan and every statistic
-- until the row is deleted (docs/STATS.md §6). Reasons: lib/suspend.ts. links = the plan days it was on, with their
-- ticks, to put them back. of_id has no foreign key: the original may be deleted later.
CREATE TABLE question_suspensions (
  question_id   TEXT PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
  reason        TEXT NOT NULL,
  of_id         TEXT CHECK (of_id IS NULL OR reason = 'duplicate'),
  links         TEXT CHECK (links IS NULL OR (json_valid(links) AND json_type(links) = 'array')),
  suspended_at  INTEGER NOT NULL
) STRICT;

-- STATE: bookmarked questions, with an optional note on why (docs/STATS.md §7).
CREATE TABLE question_bookmarks (
  question_id    TEXT PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
  note           TEXT CHECK (length(note) BETWEEN 1 AND 1000),
  bookmarked_at  INTEGER NOT NULL
) STRICT;
CREATE INDEX question_bookmarks_by_time ON question_bookmarks(bookmarked_at);

-- One table per type. Each row must belong to a question of that type (triggers below);
-- the importer writes the question and its type row in one transaction.
-- Deeper rules a CHECK can't express (msq indexes in range and unique) are checked by
-- the importer before saving (AGENTS.md rule 5).
CREATE TABLE question_mcq (
  question_id  TEXT PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
  options      TEXT NOT NULL CHECK (json_valid(options) AND json_type(options) = 'array'
                                    AND json_array_length(options) >= 2),
  correct      INTEGER NOT NULL CHECK (correct >= 0 AND correct < json_array_length(options))
) STRICT;

CREATE TABLE question_msq (
  question_id  TEXT PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
  options      TEXT NOT NULL CHECK (json_valid(options) AND json_type(options) = 'array'
                                    AND json_array_length(options) >= 2),
  correct      TEXT NOT NULL CHECK (json_valid(correct) AND json_type(correct) = 'array'
                                    AND json_array_length(correct) >= 1)
) STRICT;

CREATE TABLE question_nat (
  question_id  TEXT PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
  value        REAL NOT NULL,
  tolerance    REAL NOT NULL DEFAULT 0 CHECK (tolerance >= 0)
) STRICT;

CREATE TABLE question_str (
  question_id     TEXT PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
  match           TEXT NOT NULL DEFAULT 'exact' CHECK (match IN ('exact', 'list', 'set')),
  case_sensitive  INTEGER NOT NULL DEFAULT 0 CHECK (case_sensitive IN (0, 1)),
  accepted        TEXT NOT NULL CHECK (json_valid(accepted) AND json_type(accepted) = 'array'
                                       AND json_array_length(accepted) >= 1)
) STRICT;

CREATE TABLE question_code (
  question_id  TEXT PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
  starter      TEXT
) STRICT;

CREATE TRIGGER question_mcq_type BEFORE INSERT ON question_mcq
WHEN (SELECT type FROM questions WHERE id = new.question_id) IS NOT 'mcq' BEGIN
  SELECT RAISE(ABORT, 'question_mcq: the question is not an mcq');
END;
CREATE TRIGGER question_msq_type BEFORE INSERT ON question_msq
WHEN (SELECT type FROM questions WHERE id = new.question_id) IS NOT 'msq' BEGIN
  SELECT RAISE(ABORT, 'question_msq: the question is not an msq');
END;
CREATE TRIGGER question_nat_type BEFORE INSERT ON question_nat
WHEN (SELECT type FROM questions WHERE id = new.question_id) IS NOT 'nat' BEGIN
  SELECT RAISE(ABORT, 'question_nat: the question is not a nat');
END;
CREATE TRIGGER question_str_type BEFORE INSERT ON question_str
WHEN (SELECT type FROM questions WHERE id = new.question_id) IS NOT 'str' BEGIN
  SELECT RAISE(ABORT, 'question_str: the question is not a str');
END;
CREATE TRIGGER question_code_type BEFORE INSERT ON question_code
WHEN (SELECT type FROM questions WHERE id = new.question_id) IS NOT 'code' BEGIN
  SELECT RAISE(ABORT, 'question_code: the question is not a code question');
END;
-- Changing a question's type would orphan its type row: change it by deleting and re-adding.
CREATE TRIGGER questions_type_fixed BEFORE UPDATE OF type ON questions
WHEN new.type IS NOT old.type BEGIN
  SELECT RAISE(ABORT, 'questions: type can not change');
END;

CREATE TABLE question_tags (
  question_id  TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  tag_id       TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (question_id, tag_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX question_tags_by_tag ON question_tags(tag_id, question_id);

-- Filled when a question is saved, by scanning its stem, options and explanation.
-- Makes "unused pictures" a single query.
CREATE TABLE question_images (
  question_id  TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  hash         TEXT NOT NULL REFERENCES files(hash),
  PRIMARY KEY (question_id, hash)
) STRICT, WITHOUT ROWID;
CREATE INDEX question_images_by_hash ON question_images(hash);

-- Full-text search over stems and explanations (search box, admin editor, duplicates).
-- A normal FTS5 table with its own copy of the text, keyed by question_id. Rows are found
-- by MATCHing question_id (an FTS index lookup), never by rowid: a TEXT-keyed table's rowid
-- can change on VACUUM. '_' is a token character, so 'q_8f2a' is one token.
-- Searches should limit themselves to the text columns: '{stem explanation} : word'.
CREATE VIRTUAL TABLE questions_fts USING fts5(
  question_id, stem, explanation,
  tokenize = "unicode61 remove_diacritics 2 tokenchars '_'"
);
CREATE TRIGGER questions_fts_ai AFTER INSERT ON questions BEGIN
  INSERT INTO questions_fts(question_id, stem, explanation) VALUES (new.id, new.stem, new.explanation);
END;
CREATE TRIGGER questions_fts_ad AFTER DELETE ON questions BEGIN
  DELETE FROM questions_fts WHERE rowid IN
    (SELECT rowid FROM questions_fts WHERE questions_fts MATCH 'question_id : "' || old.id || '"');
END;
CREATE TRIGGER questions_fts_au AFTER UPDATE OF id, stem, explanation ON questions BEGIN
  DELETE FROM questions_fts WHERE rowid IN
    (SELECT rowid FROM questions_fts WHERE questions_fts MATCH 'question_id : "' || old.id || '"');
  INSERT INTO questions_fts(question_id, stem, explanation) VALUES (new.id, new.stem, new.explanation);
END;

-- =============================================================================
-- MOCK TESTS
-- =============================================================================

-- A mock's rules. Name, position, dates and retired_at: items.
CREATE TABLE mocks (
  id            TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
  bank_id       TEXT REFERENCES question_banks(id) ON DELETE SET NULL,     -- NULL = made by hand
  instructions  TEXT,
  minutes       INTEGER NOT NULL CHECK (minutes > 0),
  full_screen   INTEGER NOT NULL DEFAULT 0 CHECK (full_screen IN (0, 1))
) STRICT;
CREATE TRIGGER mocks_kind BEFORE INSERT ON mocks
WHEN NOT EXISTS (SELECT 1 FROM items WHERE id = new.id AND app_id = 'exam' AND kind = 'mock') BEGIN
  SELECT RAISE(ABORT, 'mocks: the item is not a mock test');
END;

CREATE TABLE mock_sections (
  id        TEXT PRIMARY KEY,
  mock_id   TEXT NOT NULL REFERENCES mocks(id) ON DELETE CASCADE,
  name      TEXT NOT NULL,
  position  REAL NOT NULL,
  minutes   INTEGER CHECK (minutes > 0)    -- NULL = shares the mock's clock
) STRICT;
CREATE INDEX mock_sections_by_mock ON mock_sections(mock_id, position);

CREATE TABLE mock_items (
  section_id   TEXT NOT NULL REFERENCES mock_sections(id) ON DELETE CASCADE,
  question_id  TEXT NOT NULL REFERENCES questions(id),
  position     REAL NOT NULL,
  PRIMARY KEY (section_id, question_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX mock_items_by_question ON mock_items(question_id);

-- The same question may not be in two sections of one mock.
CREATE TRIGGER mock_items_once_per_mock BEFORE INSERT ON mock_items
WHEN EXISTS (
  SELECT 1 FROM mock_items i JOIN mock_sections s ON s.id = i.section_id
  WHERE i.question_id = new.question_id
    AND s.mock_id = (SELECT mock_id FROM mock_sections WHERE id = new.section_id)
) BEGIN
  SELECT RAISE(ABORT, 'mock_items: the question is already in this mock');
END;

-- STATE: one row per time a mock is taken. Layout copied in at the start.
CREATE TABLE mock_attempts (
  id             TEXT PRIMARY KEY,
  mock_id        TEXT NOT NULL REFERENCES mocks(id),   -- mocks are retired, never deleted
  status         TEXT NOT NULL DEFAULT 'in_progress'
                 CHECK (status IN ('in_progress', 'submitted', 'abandoned', 'failed')),
  sections       TEXT NOT NULL CHECK (json_valid(sections) AND json_type(sections) = 'array'
                                      AND json_array_length(sections) >= 1),
  minutes        INTEGER NOT NULL CHECK (minutes > 0),
  started_at     INTEGER NOT NULL,
  ended_at       INTEGER,
  current        INTEGER NOT NULL DEFAULT 0 CHECK (current >= 0),
  warnings       INTEGER NOT NULL DEFAULT 0 CHECK (warnings >= 0),
  failed_reason  TEXT,
  score          REAL,
  max_score      REAL,
  CHECK ((status = 'in_progress') = (ended_at IS NULL)),
  CHECK ((status = 'failed') = (failed_reason IS NOT NULL)),
  CHECK ((status = 'submitted') = (score IS NOT NULL AND max_score IS NOT NULL))
) STRICT;
CREATE INDEX mock_attempts_by_mock ON mock_attempts(mock_id, started_at);
CREATE INDEX mock_attempts_by_time ON mock_attempts(started_at);
-- One test at a time: at most one attempt in progress.
CREATE UNIQUE INDEX mock_attempts_one_open ON mock_attempts(status) WHERE status = 'in_progress';

-- A finished attempt stays finished (its answers are already in the stats).
CREATE TRIGGER mock_attempts_final BEFORE UPDATE OF status ON mock_attempts
WHEN old.status IS NOT 'in_progress' AND new.status IS NOT old.status BEGIN
  SELECT RAISE(ABORT, 'mock_attempts: a finished attempt can not change status');
END;

CREATE TABLE mock_attempt_items (
  attempt_id   TEXT NOT NULL REFERENCES mock_attempts(id) ON DELETE CASCADE,
  question_id  TEXT NOT NULL REFERENCES questions(id),
  section      INTEGER NOT NULL CHECK (section >= 0),   -- index into mock_attempts.sections
  position     INTEGER NOT NULL CHECK (position >= 0),
  choice       TEXT CHECK (choice IS NULL OR (json_valid(choice) AND json_type(choice) = 'array')),
  typed        TEXT,
  visited      INTEGER NOT NULL DEFAULT 0 CHECK (visited IN (0, 1)),
  marked       INTEGER NOT NULL DEFAULT 0 CHECK (marked IN (0, 1)),
  time_ms      INTEGER NOT NULL DEFAULT 0 CHECK (time_ms >= 0),
  marks        REAL,
  PRIMARY KEY (attempt_id, question_id),
  UNIQUE (attempt_id, position),
  CHECK (choice IS NULL OR typed IS NULL)
) STRICT, WITHOUT ROWID;
CREATE INDEX mock_attempt_items_by_question ON mock_attempt_items(question_id);

-- =============================================================================
-- ANSWERS AND STATS (docs/STATS.md)
-- =============================================================================

-- STATE: one row per question per sitting. Never edited after the sitting ends.
CREATE TABLE question_answers (
  id           TEXT PRIMARY KEY,
  question_id  TEXT NOT NULL REFERENCES questions(id),
  recorded_at  INTEGER NOT NULL,
  outcome      TEXT NOT NULL CHECK (outcome IN ('correct', 'incorrect', 'skipped')),
  time_ms      INTEGER NOT NULL DEFAULT 0 CHECK (time_ms >= 0),
  attempt_id   TEXT REFERENCES mock_attempts(id) ON DELETE CASCADE   -- NULL = practice
) STRICT;
CREATE INDEX question_answers_by_question ON question_answers(question_id, recorded_at);
CREATE INDEX question_answers_by_time ON question_answers(recorded_at);
-- One row per question per attempt.
CREATE UNIQUE INDEX question_answers_by_attempt ON question_answers(attempt_id, question_id)
  WHERE attempt_id IS NOT NULL;

-- Mock answers are written only for a submitted attempt.
CREATE TRIGGER question_answers_submitted_only BEFORE INSERT ON question_answers
WHEN new.attempt_id IS NOT NULL
 AND (SELECT status FROM mock_attempts WHERE id = new.attempt_id) IS NOT 'submitted' BEGIN
  SELECT RAISE(ABORT, 'question_answers: the mock attempt is not submitted');
END;

-- STATE (cache): running totals per question. Rebuild:
--   DELETE FROM question_stats;
--   INSERT INTO question_stats SELECT question_id, COUNT(*), SUM(outcome = 'correct'),
--     SUM(outcome = 'incorrect') FROM question_answers GROUP BY question_id;
-- The triggers RECOMPUTE the touched question's row from its answers (a few rows through
-- an index) instead of adding to counters, so they stay right when answers are deleted.
CREATE TABLE question_stats (
  question_id  TEXT PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
  visited      INTEGER NOT NULL CHECK (visited >= 1),
  correct      INTEGER NOT NULL CHECK (correct >= 0),
  incorrect    INTEGER NOT NULL CHECK (incorrect >= 0),
  CHECK (correct + incorrect <= visited)
) STRICT, WITHOUT ROWID;

CREATE TRIGGER question_stats_ai AFTER INSERT ON question_answers BEGIN
  DELETE FROM question_stats WHERE question_id = new.question_id;
  INSERT INTO question_stats
    SELECT question_id, COUNT(*), SUM(outcome = 'correct'), SUM(outcome = 'incorrect')
    FROM question_answers WHERE question_id = new.question_id GROUP BY question_id;
END;
-- Also fires for every answer of a deleted attempt (ON DELETE CASCADE).
CREATE TRIGGER question_stats_ad AFTER DELETE ON question_answers BEGIN
  DELETE FROM question_stats WHERE question_id = old.question_id;
  INSERT INTO question_stats
    SELECT question_id, COUNT(*), SUM(outcome = 'correct'), SUM(outcome = 'incorrect')
    FROM question_answers WHERE question_id = old.question_id GROUP BY question_id;
END;
CREATE TRIGGER question_stats_au AFTER UPDATE OF question_id, outcome ON question_answers BEGIN
  DELETE FROM question_stats WHERE question_id IN (old.question_id, new.question_id);
  INSERT INTO question_stats
    SELECT question_id, COUNT(*), SUM(outcome = 'correct'), SUM(outcome = 'incorrect')
    FROM question_answers WHERE question_id IN (old.question_id, new.question_id) GROUP BY question_id;
END;

-- =============================================================================
-- THE EXAM APP'S PART OF A PLAN (docs/PLANS.md)
-- =============================================================================

-- What sort of day it is; colours the calendar. No row = 'study'.
CREATE TABLE plan_day_kinds (
  plan_id  TEXT NOT NULL,
  on_date  TEXT NOT NULL,
  kind     TEXT NOT NULL CHECK (kind IN ('study', 'light', 'mock', 'crunch', 'buffer', 'exam', 'taper')),
  PRIMARY KEY (plan_id, on_date),
  FOREIGN KEY (plan_id, on_date) REFERENCES plan_days(plan_id, on_date) ON DELETE CASCADE ON UPDATE CASCADE
) STRICT, WITHOUT ROWID;

-- A task that is a set of questions to do. The task's body is the set's name; named = 0 when the plan gave the
-- questions no group, so the body is only a stand-in. Its steps (task_steps) are kept by the triggers below.
CREATE TABLE practice_sets (
  task_id  TEXT PRIMARY KEY REFERENCES tasks(id) ON DELETE CASCADE,
  named    INTEGER NOT NULL DEFAULT 1 CHECK (named IN (0, 1))
) STRICT;

CREATE TABLE practice_set_questions (
  task_id      TEXT NOT NULL REFERENCES practice_sets(task_id) ON DELETE CASCADE,
  question_id  TEXT NOT NULL REFERENCES questions(id),
  position     REAL NOT NULL,
  PRIMARY KEY (task_id, question_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX practice_set_questions_by_question ON practice_set_questions(question_id);

-- The same question may not be in two sets of one plan day.
CREATE TRIGGER practice_set_questions_once_per_day BEFORE INSERT ON practice_set_questions
WHEN EXISTS (
  SELECT 1 FROM tasks n JOIN practice_set_questions q ON q.question_id = new.question_id
    JOIN tasks t ON t.id = q.task_id
  WHERE n.id = new.task_id AND t.id <> n.id AND t.plan_id = n.plan_id AND t.on_date = n.on_date
) BEGIN
  SELECT RAISE(ABORT, 'practice_set_questions: the question is already on this day');
END;

-- STATE: questions of a set that got done. Written with the answer that did it, only from that day's own practice
-- page. Deleting the answer (e.g. deleting a mock attempt) removes its ticks.
CREATE TABLE practice_set_ticks (
  task_id      TEXT NOT NULL,
  question_id  TEXT NOT NULL,
  answer_id    TEXT NOT NULL REFERENCES question_answers(id) ON DELETE CASCADE,
  done_at      INTEGER NOT NULL,
  PRIMARY KEY (task_id, question_id),
  FOREIGN KEY (task_id, question_id) REFERENCES practice_set_questions(task_id, question_id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;
CREATE INDEX practice_set_ticks_by_answer ON practice_set_ticks(answer_id);

-- What task_steps should hold for each set. A set whose task is being deleted has no row, so the triggers leave it be.
CREATE VIEW v_practice_set_steps AS
SELECT c.task_id, c.total, c.done,
       CASE WHEN c.total > 0 AND c.done = c.total
            THEN (SELECT MAX(done_at) FROM practice_set_ticks WHERE task_id = c.task_id) END AS done_at
FROM (
  SELECT p.task_id,
         (SELECT COUNT(*) FROM practice_set_questions q WHERE q.task_id = p.task_id) AS total,
         (SELECT COUNT(*) FROM practice_set_ticks k WHERE k.task_id = p.task_id) AS done
  FROM practice_sets p JOIN tasks t ON t.id = p.task_id
) c;

CREATE TRIGGER practice_steps_set_ai AFTER INSERT ON practice_sets BEGIN
  DELETE FROM task_steps WHERE task_id = new.task_id;
  INSERT INTO task_steps(task_id, total, done, done_at)
    SELECT task_id, total, done, done_at FROM v_practice_set_steps WHERE task_id = new.task_id;
END;
CREATE TRIGGER practice_steps_set_ad AFTER DELETE ON practice_sets BEGIN
  DELETE FROM task_steps WHERE task_id = old.task_id;
  INSERT INTO task_steps(task_id, total, done, done_at)
    SELECT task_id, total, done, done_at FROM v_practice_set_steps WHERE task_id = old.task_id;
END;
CREATE TRIGGER practice_steps_question_ai AFTER INSERT ON practice_set_questions BEGIN
  DELETE FROM task_steps WHERE task_id = new.task_id;
  INSERT INTO task_steps(task_id, total, done, done_at)
    SELECT task_id, total, done, done_at FROM v_practice_set_steps WHERE task_id = new.task_id;
END;
CREATE TRIGGER practice_steps_question_ad AFTER DELETE ON practice_set_questions BEGIN
  DELETE FROM task_steps WHERE task_id = old.task_id;
  INSERT INTO task_steps(task_id, total, done, done_at)
    SELECT task_id, total, done, done_at FROM v_practice_set_steps WHERE task_id = old.task_id;
END;
CREATE TRIGGER practice_steps_tick_ai AFTER INSERT ON practice_set_ticks BEGIN
  DELETE FROM task_steps WHERE task_id = new.task_id;
  INSERT INTO task_steps(task_id, total, done, done_at)
    SELECT task_id, total, done, done_at FROM v_practice_set_steps WHERE task_id = new.task_id;
END;
CREATE TRIGGER practice_steps_tick_ad AFTER DELETE ON practice_set_ticks BEGIN
  DELETE FROM task_steps WHERE task_id = old.task_id;
  INSERT INTO task_steps(task_id, total, done, done_at)
    SELECT task_id, total, done, done_at FROM v_practice_set_steps WHERE task_id = old.task_id;
END;

-- STATE: when a day's mistakes come back. No row = the default (3 days later); revisit_on NULL = off.
CREATE TABLE plan_day_revisits (
  plan_id     TEXT NOT NULL,
  on_date     TEXT NOT NULL,
  revisit_on  TEXT CHECK (revisit_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  chosen_at   INTEGER NOT NULL DEFAULT 0,
  day_id      TEXT GENERATED ALWAYS AS (plan_id || '@' || on_date) VIRTUAL,
  PRIMARY KEY (plan_id, on_date),
  FOREIGN KEY (plan_id, on_date) REFERENCES plan_days(plan_id, on_date) ON DELETE CASCADE ON UPDATE CASCADE
) STRICT, WITHOUT ROWID;
CREATE INDEX plan_day_revisits_by_day ON plan_day_revisits(day_id);
CREATE INDEX plan_day_revisits_by_date ON plan_day_revisits(revisit_on);

-- STATE: one mistake's own Revisit date, which beats its day's when chosen later. NULL = off.
CREATE TABLE question_revisits (
  plan_id      TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  question_id  TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  revisit_on   TEXT CHECK (revisit_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  chosen_at    INTEGER NOT NULL,
  PRIMARY KEY (plan_id, question_id)
) STRICT, WITHOUT ROWID;

-- STATE: a question left undone on an earlier day, put on this day to catch up. It stays in its own day's set and
-- doesn't count on this one.
CREATE TABLE plan_day_pending (
  plan_id      TEXT NOT NULL,
  on_date      TEXT NOT NULL,
  question_id  TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  position     REAL NOT NULL,
  day_id      TEXT GENERATED ALWAYS AS (plan_id || '@' || on_date) VIRTUAL,
  PRIMARY KEY (plan_id, on_date, question_id),
  FOREIGN KEY (plan_id, on_date) REFERENCES plan_days(plan_id, on_date) ON DELETE CASCADE ON UPDATE CASCADE
) STRICT, WITHOUT ROWID;
CREATE INDEX plan_day_pending_by_day ON plan_day_pending(day_id);
CREATE INDEX plan_day_pending_by_question ON plan_day_pending(question_id);

-- =============================================================================
-- VIEWS FOR READING
-- What the exam app's screens ask for most, put back together from the core and the app's own tables. Read only: a
-- query that writes names the real tables.
-- =============================================================================

-- Question banks with their name and dates.
CREATE VIEW v_banks AS
SELECT b.id, i.name, b.file_name, b.file_hash, i.created_at AS imported_at, i.updated_at
FROM question_banks b JOIN items i ON i.id = b.id;

-- Mock tests with their name, order and dates.
CREATE VIEW v_mocks AS
SELECT m.id, m.bank_id, i.name, m.instructions, m.minutes, m.full_screen, i.position, i.legacy_id,
       i.created_at, i.updated_at, i.retired_at
FROM mocks m JOIN items i ON i.id = m.id;

-- Questions with their suspension and bookmark (NULLs = neither). seq: the order they were saved in.
CREATE VIEW v_questions AS
SELECT q.*, q.rowid AS seq, s.suspended_at, s.reason AS suspend_reason, s.of_id AS suspend_of,
       s.links AS suspended_links, b.bookmarked_at, b.note AS bookmark_note
FROM questions q
LEFT JOIN question_suspensions s ON s.question_id = q.id
LEFT JOIN question_bookmarks b ON b.question_id = q.id;

-- The exam plan in use (none or one row).
CREATE VIEW v_active_plan AS SELECT * FROM plans WHERE app_id = 'exam' AND is_active = 1;

-- Days of plans with their kind.
CREATE VIEW v_days AS
SELECT d.id, d.plan_id, d.on_date, d.title, d.note, d.hours, coalesce(k.kind, 'study') AS kind
FROM plan_days d LEFT JOIN plan_day_kinds k ON k.plan_id = d.plan_id AND k.on_date = d.on_date;

-- A day's written tasks (its sets of questions are in v_day_questions). Their ticks are task_ticks.
CREATE VIEW v_day_tasks AS
SELECT t.id, t.day_id, t.position, t.body FROM tasks t
WHERE t.app_id = 'exam' AND t.day_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM practice_sets s WHERE s.task_id = t.id);

-- A day's linked questions with their group (NULL = none).
CREATE VIEW v_day_questions AS
SELECT t.day_id, l.question_id, l.position, CASE WHEN s.named = 1 THEN t.body END AS group_name, l.task_id
FROM practice_set_questions l JOIN practice_sets s ON s.task_id = l.task_id JOIN tasks t ON t.id = l.task_id;

-- The linked questions that are done, on which day and by which answer.
CREATE VIEW v_day_question_ticks AS
SELECT t.day_id, k.question_id, k.answer_id, k.done_at, k.task_id
FROM practice_set_ticks k JOIN tasks t ON t.id = k.task_id;

-- A day's progress in the exam app's words: every step of its tasks is a linked question.
CREATE VIEW v_day_progress AS
SELECT d.id AS day_id, p.plan_id, p.on_date, p.tasks_total, p.tasks_done, p.steps_total AS questions_total,
       p.steps_done AS questions_done, p.status, p.done_at
FROM plan_day_progress p JOIN plan_days d ON d.plan_id = p.plan_id AND d.on_date = p.on_date;
