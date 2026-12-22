-- =============================================================================
-- Orbit platform schema, version 1: the SHARED CORE
-- Orbit as a shell that holds several apps (exam, documents, assignments…). This file is what they all share;
-- each app adds its own tables in its own file (db/platform/exam.sql), loaded after this one into the SAME database.
-- The app runs on it (lib/db/worker.ts); db/schema.sql + db/migrations/ only read old data and backups. Why it looks
-- like this, and how it is filled: docs/PLATFORM_DATABASE.md.
--
-- Every table here has a TypeScript type in types/platform/core.ts (same name, same columns). Change both together.
--
-- Conventions: the ones of db/schema.sql (STRICT tables, times in Unix ms, dates as TEXT 'YYYY-MM-DD' in IST, JSON
-- arrays as TEXT, booleans as INTEGER 0/1, REAL positions, content is retired and not deleted, caches kept exact by
-- triggers), plus:
--   * An app only refers to core tables and its own. The core never names an app's table.
--   * Every id is opaque random TEXT with a prefix ('tk_8f2a1c0d9b31'), never a counter, so two devices never make the
--     same one. A plan's day is (plan_id, on_date); its id is
--     generated from them ('pl_…@2026-12-22').
--   * Something an app wants found, tagged, linked or planned is an `items` row; the app's own table holds the rest
--     and has the SAME id (mocks.id = items.id).
--   * The worker sets the same PRAGMAs as today (foreign_keys = ON is required).
-- =============================================================================

PRAGMA user_version = 1;

-- =============================================================================
-- APPS
-- =============================================================================

-- CONTENT: the apps this Orbit has. Each app's own file adds its row and its kinds of item.
CREATE TABLE apps (
  id        TEXT PRIMARY KEY CHECK (id GLOB '[a-z]*'),   -- 'exam': also its route, /exam
  name      TEXT NOT NULL UNIQUE,
  position  REAL NOT NULL DEFAULT 0
) STRICT;

-- STATE: the apps the user turned on. No row = off.
CREATE TABLE app_setups (
  app_id        TEXT PRIMARY KEY REFERENCES apps(id) ON DELETE CASCADE,
  turned_on_at  INTEGER NOT NULL,
  onboarded_at  INTEGER                                  -- NULL = its own onboarding is not finished
) STRICT;

CREATE TABLE item_kinds (
  app_id  TEXT NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
  kind    TEXT NOT NULL CHECK (kind GLOB '[a-z]*'),      -- 'mock', 'bank'
  name    TEXT NOT NULL,                                 -- 'Mock test'
  PRIMARY KEY (app_id, kind)
) STRICT, WITHOUT ROWID;

-- STATE: the user's own settings, one row per key. No row = the default. Checked by lib/settings.ts.
CREATE TABLE settings (
  key         TEXT PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_at  INTEGER NOT NULL
) STRICT;

-- =============================================================================
-- ITEMS: one row per thing an app holds
-- =============================================================================

CREATE TABLE items (
  id          TEXT PRIMARY KEY,
  app_id      TEXT NOT NULL,
  kind        TEXT NOT NULL,
  name        TEXT NOT NULL CHECK (length(name) > 0),
  position    REAL NOT NULL DEFAULT 0,
  legacy_id   TEXT UNIQUE,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  retired_at  INTEGER,
  FOREIGN KEY (app_id, kind) REFERENCES item_kinds(app_id, kind)
) STRICT;
CREATE INDEX items_by_kind ON items(app_id, kind, position);

-- Changing what an item is would orphan its app's own row: delete it and add a new one.
CREATE TRIGGER items_kind_fixed BEFORE UPDATE OF app_id, kind ON items
WHEN new.app_id IS NOT old.app_id OR new.kind IS NOT old.kind BEGIN
  SELECT RAISE(ABORT, 'items: the app and kind can not change');
END;

CREATE TABLE tags (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL UNIQUE COLLATE NOCASE
) STRICT;

CREATE TABLE item_tags (
  item_id  TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  tag_id   TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (item_id, tag_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX item_tags_by_tag ON item_tags(tag_id, item_id);

-- "This goes with that", across apps: an assignment and the paper it is about. Kept once, shown from both sides.
CREATE TABLE item_links (
  from_id   TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  to_id     TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  added_at  INTEGER NOT NULL,
  PRIMARY KEY (from_id, to_id),
  CHECK (from_id <> to_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX item_links_by_to ON item_links(to_id);
CREATE TRIGGER item_links_once BEFORE INSERT ON item_links
WHEN EXISTS (SELECT 1 FROM item_links WHERE from_id = new.to_id AND to_id = new.from_id) BEGIN
  SELECT RAISE(ABORT, 'item_links: these two are already linked');
END;

-- Pictures, PDFs and any other file, stored once by content hash. `bytes` is the LAST column on purpose: listing files
-- (name, size…) never loads the file itself.
CREATE TABLE files (
  hash      TEXT PRIMARY KEY,                            -- the name used in img:<hash> links
  mime      TEXT NOT NULL CHECK (mime LIKE '%_/_%'),
  size      INTEGER NOT NULL,
  width     INTEGER CHECK (width > 0),                   -- pictures only
  height    INTEGER CHECK (height > 0),
  added_at  INTEGER NOT NULL,
  bytes     BLOB NOT NULL CHECK (length(bytes) > 0),
  CHECK (size = length(bytes))
) STRICT;

-- The files attached to an item, each under the name the user sees.
CREATE TABLE item_files (
  item_id   TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  hash      TEXT NOT NULL REFERENCES files(hash),
  name      TEXT NOT NULL CHECK (length(name) > 0),
  position  REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (item_id, hash)
) STRICT, WITHOUT ROWID;
CREATE INDEX item_files_by_hash ON item_files(hash);

-- =============================================================================
-- PLANS
-- =============================================================================

CREATE TABLE plans (
  id           TEXT PRIMARY KEY,
  app_id       TEXT NOT NULL REFERENCES apps(id),
  name         TEXT NOT NULL,
  description  TEXT,
  starts_on    TEXT NOT NULL CHECK (starts_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ends_on      TEXT NOT NULL CHECK (ends_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  is_active    INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0, 1)),
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL,
  -- the plan file's own milestones, kept so "Reset milestones" can put them back; NULL = none kept
  original_milestones  TEXT CHECK (original_milestones IS NULL OR (json_valid(original_milestones)
                                   AND json_type(original_milestones) = 'array')),
  CHECK (ends_on >= starts_on)
) STRICT;
-- One active plan per app, so an exam plan and a course plan can run side by side.
CREATE UNIQUE INDEX plans_one_active ON plans(app_id) WHERE is_active = 1;

CREATE TABLE plan_days (
  plan_id  TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  on_date  TEXT NOT NULL CHECK (on_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  title    TEXT,
  note     TEXT,
  hours    REAL CHECK (hours BETWEEN 0 AND 24),          -- NULL = not given
  id       TEXT GENERATED ALWAYS AS (plan_id || '@' || on_date) VIRTUAL,   -- both halves of the key as one text, for screens and joins
  PRIMARY KEY (plan_id, on_date)
) STRICT, WITHOUT ROWID;
CREATE UNIQUE INDEX plan_days_by_id ON plan_days(id);

-- The dates a plan counts down to (exam, submission…). May fall outside the plan's own dates.
CREATE TABLE milestones (
  id       TEXT PRIMARY KEY,
  plan_id  TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  name     TEXT NOT NULL,
  short    TEXT,                                         -- calendar tag; NULL = use name
  on_date  TEXT NOT NULL CHECK (on_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  note     TEXT
) STRICT;
CREATE INDEX milestones_by_date ON milestones(plan_id, on_date);

-- A day must fall inside its plan's dates, and a plan can't shrink past its days.
CREATE TRIGGER plan_days_in_range_ins BEFORE INSERT ON plan_days
WHEN NOT EXISTS (SELECT 1 FROM plans WHERE id = new.plan_id AND new.on_date BETWEEN starts_on AND ends_on) BEGIN
  SELECT RAISE(ABORT, 'plan_days: the date is outside the plan');
END;
CREATE TRIGGER plan_days_in_range_upd BEFORE UPDATE OF plan_id, on_date ON plan_days
WHEN NOT EXISTS (SELECT 1 FROM plans WHERE id = new.plan_id AND new.on_date BETWEEN starts_on AND ends_on) BEGIN
  SELECT RAISE(ABORT, 'plan_days: the date is outside the plan');
END;
CREATE TRIGGER plans_keep_days_in_range BEFORE UPDATE OF starts_on, ends_on ON plans
WHEN EXISTS (SELECT 1 FROM plan_days WHERE plan_id = new.id AND on_date NOT BETWEEN new.starts_on AND new.ends_on) BEGIN
  SELECT RAISE(ABORT, 'plans: some days would fall outside the new dates');
END;

-- =============================================================================
-- TASKS: everything to do, from every app. Today and the planner read only v_tasks.
-- =============================================================================

-- A task may stand alone (no plan), have no date yet, or be on a plan's day (that day must exist, and the task moves
-- and goes with it).
CREATE TABLE tasks (
  id          TEXT PRIMARY KEY,
  app_id      TEXT NOT NULL REFERENCES apps(id),
  plan_id     TEXT REFERENCES plans(id) ON DELETE CASCADE,
  on_date     TEXT CHECK (on_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  position    REAL NOT NULL DEFAULT 0,
  body        TEXT NOT NULL CHECK (length(body) > 0),
  item_id     TEXT REFERENCES items(id) ON DELETE SET NULL,   -- what it is about; NULL = just the text
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  day_id      TEXT GENERATED ALWAYS AS (plan_id || '@' || on_date) VIRTUAL,   -- its plan_days.id; NULL = on no plan's day
  FOREIGN KEY (plan_id, on_date) REFERENCES plan_days(plan_id, on_date) ON DELETE CASCADE ON UPDATE CASCADE
) STRICT;
CREATE INDEX tasks_by_day ON tasks(day_id, position) WHERE day_id IS NOT NULL;
CREATE INDEX tasks_by_date ON tasks(on_date, position);
CREATE INDEX tasks_by_plan_day ON tasks(plan_id, on_date, position) WHERE plan_id IS NOT NULL;
CREATE INDEX tasks_by_item ON tasks(item_id) WHERE item_id IS NOT NULL;

-- STATE: ticked tasks. Unticking deletes the row.
CREATE TABLE task_ticks (
  task_id  TEXT PRIMARY KEY REFERENCES tasks(id) ON DELETE CASCADE,
  done_at  INTEGER NOT NULL
) STRICT;

-- STATE (cache): a task made of steps its app keeps (12 of 20 questions answered). The app's triggers write it; a row
-- here means the task is done when its steps are, never by a tick. This is how an app's own work reaches Today.
CREATE TABLE task_steps (
  task_id  TEXT PRIMARY KEY REFERENCES tasks(id) ON DELETE CASCADE,
  total    INTEGER NOT NULL CHECK (total >= 0),          -- 0 = nothing in it now: counts as nothing to do
  done     INTEGER NOT NULL CHECK (done BETWEEN 0 AND total),
  done_at  INTEGER,                                      -- when the last step was done; NULL = not all done
  CHECK ((done_at IS NOT NULL) = (total > 0 AND done = total))
) STRICT;

CREATE TRIGGER task_ticks_not_steps BEFORE INSERT ON task_ticks
WHEN EXISTS (SELECT 1 FROM task_steps WHERE task_id = new.task_id) BEGIN
  SELECT RAISE(ABORT, 'task_ticks: this task is done by doing its steps');
END;

CREATE TRIGGER task_steps_no_tick AFTER INSERT ON task_steps BEGIN
  DELETE FROM task_ticks WHERE task_id = new.task_id;
END;

-- Every task with how far it is, whatever its app.
CREATE VIEW v_tasks AS
SELECT t.*, s.total AS steps_total, s.done AS steps_done,
       CASE WHEN s.task_id IS NULL THEN k.done_at ELSE s.done_at END AS done_at
FROM tasks t LEFT JOIN task_ticks k ON k.task_id = t.id LEFT JOIN task_steps s ON s.task_id = t.id;

-- What plan_day_progress should hold, worked out from scratch. Rebuild:
--   DELETE FROM plan_day_progress;
--   INSERT INTO plan_day_progress(plan_id, on_date, tasks_total, tasks_done, steps_total, steps_done, done_at)
--     SELECT * FROM v_plan_day_progress;
CREATE VIEW v_plan_day_progress AS
SELECT c.*,
       CASE WHEN c.tasks_total + c.steps_total > 0 AND c.tasks_done + c.steps_done = c.tasks_total + c.steps_total
            THEN (SELECT MAX(t) FROM (
                    SELECT MAX(k.done_at) AS t FROM tasks t JOIN task_ticks k ON k.task_id = t.id
                    WHERE t.plan_id = c.plan_id AND t.on_date = c.on_date
                    UNION ALL
                    SELECT MAX(s.done_at) FROM tasks t JOIN task_steps s ON s.task_id = t.id
                    WHERE t.plan_id = c.plan_id AND t.on_date = c.on_date))
       END AS done_at
FROM (
  SELECT d.plan_id, d.on_date,
         (SELECT COUNT(*) FROM tasks t WHERE t.plan_id = d.plan_id AND t.on_date = d.on_date
             AND NOT EXISTS (SELECT 1 FROM task_steps s WHERE s.task_id = t.id)) AS tasks_total,
         (SELECT COUNT(*) FROM tasks t JOIN task_ticks k ON k.task_id = t.id
           WHERE t.plan_id = d.plan_id AND t.on_date = d.on_date
             AND NOT EXISTS (SELECT 1 FROM task_steps s WHERE s.task_id = t.id)) AS tasks_done,
         (SELECT COALESCE(SUM(s.total), 0) FROM tasks t JOIN task_steps s ON s.task_id = t.id
           WHERE t.plan_id = d.plan_id AND t.on_date = d.on_date) AS steps_total,
         (SELECT COALESCE(SUM(s.done), 0) FROM tasks t JOIN task_steps s ON s.task_id = t.id
           WHERE t.plan_id = d.plan_id AND t.on_date = d.on_date) AS steps_done
  FROM plan_days d
) c;

-- STATE (cache): counts and status per plan day; the calendar, history and streak read only this table. A task with
-- steps counts as its steps. status is generated from the counts, never written.
CREATE TABLE plan_day_progress (
  plan_id      TEXT NOT NULL,
  on_date      TEXT NOT NULL,
  tasks_total  INTEGER NOT NULL DEFAULT 0 CHECK (tasks_total >= 0),
  tasks_done   INTEGER NOT NULL DEFAULT 0 CHECK (tasks_done BETWEEN 0 AND tasks_total),
  steps_total  INTEGER NOT NULL DEFAULT 0 CHECK (steps_total >= 0),
  steps_done   INTEGER NOT NULL DEFAULT 0 CHECK (steps_done BETWEEN 0 AND steps_total),
  status       TEXT GENERATED ALWAYS AS (
                 CASE WHEN tasks_total + steps_total = 0 THEN NULL
                      WHEN tasks_done + steps_done = tasks_total + steps_total THEN 'done'
                      WHEN tasks_done + steps_done > 0 THEN 'partial'
                      ELSE 'incomplete' END) VIRTUAL,
  done_at      INTEGER,
  PRIMARY KEY (plan_id, on_date),
  FOREIGN KEY (plan_id, on_date) REFERENCES plan_days(plan_id, on_date) ON DELETE CASCADE ON UPDATE CASCADE
) STRICT, WITHOUT ROWID;

-- Every change to a day's tasks, ticks or steps recomputes that day's row (one indexed lookup).
-- Triggers here never use INSERT OR REPLACE / OR IGNORE: SQLite lets the outer statement's
-- OR clause override the ones inside triggers, which would silently skip updates.
CREATE TRIGGER plan_progress_day_ai AFTER INSERT ON plan_days BEGIN
  DELETE FROM plan_day_progress WHERE plan_id = new.plan_id AND on_date = new.on_date;
  INSERT INTO plan_day_progress(plan_id, on_date, tasks_total, tasks_done, steps_total, steps_done, done_at)
    SELECT * FROM v_plan_day_progress WHERE plan_id = new.plan_id AND on_date = new.on_date;
END;
CREATE TRIGGER plan_progress_day_au AFTER UPDATE OF plan_id, on_date ON plan_days BEGIN
  DELETE FROM plan_day_progress WHERE plan_id = new.plan_id AND on_date = new.on_date;
  INSERT INTO plan_day_progress(plan_id, on_date, tasks_total, tasks_done, steps_total, steps_done, done_at)
    SELECT * FROM v_plan_day_progress WHERE plan_id = new.plan_id AND on_date = new.on_date;
END;
CREATE TRIGGER plan_progress_task_ai AFTER INSERT ON tasks WHEN new.plan_id IS NOT NULL BEGIN
  DELETE FROM plan_day_progress WHERE plan_id = new.plan_id AND on_date = new.on_date;
  INSERT INTO plan_day_progress(plan_id, on_date, tasks_total, tasks_done, steps_total, steps_done, done_at)
    SELECT * FROM v_plan_day_progress WHERE plan_id = new.plan_id AND on_date = new.on_date;
END;
CREATE TRIGGER plan_progress_task_ad AFTER DELETE ON tasks WHEN old.plan_id IS NOT NULL BEGIN
  DELETE FROM plan_day_progress WHERE plan_id = old.plan_id AND on_date = old.on_date;
  INSERT INTO plan_day_progress(plan_id, on_date, tasks_total, tasks_done, steps_total, steps_done, done_at)
    SELECT * FROM v_plan_day_progress WHERE plan_id = old.plan_id AND on_date = old.on_date;
END;
CREATE TRIGGER plan_progress_task_au AFTER UPDATE OF plan_id, on_date ON tasks BEGIN
  DELETE FROM plan_day_progress WHERE plan_id = old.plan_id AND on_date = old.on_date;
  INSERT INTO plan_day_progress(plan_id, on_date, tasks_total, tasks_done, steps_total, steps_done, done_at)
    SELECT * FROM v_plan_day_progress WHERE plan_id = old.plan_id AND on_date = old.on_date;
  DELETE FROM plan_day_progress WHERE plan_id = new.plan_id AND on_date = new.on_date;
  INSERT INTO plan_day_progress(plan_id, on_date, tasks_total, tasks_done, steps_total, steps_done, done_at)
    SELECT * FROM v_plan_day_progress WHERE plan_id = new.plan_id AND on_date = new.on_date;
END;
CREATE TRIGGER plan_progress_tick_ai AFTER INSERT ON task_ticks BEGIN
  DELETE FROM plan_day_progress
    WHERE plan_id = (SELECT plan_id FROM tasks WHERE id = new.task_id)
      AND on_date = (SELECT on_date FROM tasks WHERE id = new.task_id);
  INSERT INTO plan_day_progress(plan_id, on_date, tasks_total, tasks_done, steps_total, steps_done, done_at)
    SELECT * FROM v_plan_day_progress
    WHERE plan_id = (SELECT plan_id FROM tasks WHERE id = new.task_id)
      AND on_date = (SELECT on_date FROM tasks WHERE id = new.task_id);
END;
CREATE TRIGGER plan_progress_tick_ad AFTER DELETE ON task_ticks BEGIN
  DELETE FROM plan_day_progress
    WHERE plan_id = (SELECT plan_id FROM tasks WHERE id = old.task_id)
      AND on_date = (SELECT on_date FROM tasks WHERE id = old.task_id);
  INSERT INTO plan_day_progress(plan_id, on_date, tasks_total, tasks_done, steps_total, steps_done, done_at)
    SELECT * FROM v_plan_day_progress
    WHERE plan_id = (SELECT plan_id FROM tasks WHERE id = old.task_id)
      AND on_date = (SELECT on_date FROM tasks WHERE id = old.task_id);
END;
CREATE TRIGGER plan_progress_steps_ai AFTER INSERT ON task_steps BEGIN
  DELETE FROM plan_day_progress
    WHERE plan_id = (SELECT plan_id FROM tasks WHERE id = new.task_id)
      AND on_date = (SELECT on_date FROM tasks WHERE id = new.task_id);
  INSERT INTO plan_day_progress(plan_id, on_date, tasks_total, tasks_done, steps_total, steps_done, done_at)
    SELECT * FROM v_plan_day_progress
    WHERE plan_id = (SELECT plan_id FROM tasks WHERE id = new.task_id)
      AND on_date = (SELECT on_date FROM tasks WHERE id = new.task_id);
END;
CREATE TRIGGER plan_progress_steps_ad AFTER DELETE ON task_steps BEGIN
  DELETE FROM plan_day_progress
    WHERE plan_id = (SELECT plan_id FROM tasks WHERE id = old.task_id)
      AND on_date = (SELECT on_date FROM tasks WHERE id = old.task_id);
  INSERT INTO plan_day_progress(plan_id, on_date, tasks_total, tasks_done, steps_total, steps_done, done_at)
    SELECT * FROM v_plan_day_progress
    WHERE plan_id = (SELECT plan_id FROM tasks WHERE id = old.task_id)
      AND on_date = (SELECT on_date FROM tasks WHERE id = old.task_id);
END;
CREATE TRIGGER plan_progress_steps_au AFTER UPDATE ON task_steps BEGIN
  DELETE FROM plan_day_progress
    WHERE plan_id = (SELECT plan_id FROM tasks WHERE id = new.task_id)
      AND on_date = (SELECT on_date FROM tasks WHERE id = new.task_id);
  INSERT INTO plan_day_progress(plan_id, on_date, tasks_total, tasks_done, steps_total, steps_done, done_at)
    SELECT * FROM v_plan_day_progress
    WHERE plan_id = (SELECT plan_id FROM tasks WHERE id = new.task_id)
      AND on_date = (SELECT on_date FROM tasks WHERE id = new.task_id);
END;

-- =============================================================================
-- DAY ROUTINES: one date broken into quests, across every app (docs/PLANS.md §6)
-- =============================================================================

CREATE TABLE day_routines (
  on_date   TEXT PRIMARY KEY CHECK (on_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  routine   TEXT NOT NULL CHECK (json_valid(routine)),
  saved_at  INTEGER NOT NULL
) STRICT;
CREATE TABLE day_routine_ticks (
  on_date  TEXT NOT NULL REFERENCES day_routines(on_date) ON DELETE CASCADE,
  step     TEXT NOT NULL CHECK (length(step) BETWEEN 3 AND 60),
  done_at  INTEGER NOT NULL,
  PRIMARY KEY (on_date, step)
) STRICT;

-- =============================================================================
-- RESTORE POINTS (docs/STORAGE.md §6): this browser's own copies, never in a backup file
-- =============================================================================

-- Just before a change the whole database is kept as one compressed copy, so it can be rolled back in the app. The copy
-- leaves the files' bytes out: a file stays in `files`, and only when it is deleted there while a restore point still
-- needs it does the trigger below move it to `restore_images`. Queries: lib/db/queries/restorePoints.ts.
CREATE TABLE restore_points (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,          -- never reused, so an old Undo can't hit a newer one
  kind        TEXT NOT NULL CHECK (kind IN ('change', 'latest')),
  label       TEXT NOT NULL CHECK (length(label) > 0),
  created_at  INTEGER NOT NULL,
  plan        TEXT,
  questions   INTEGER NOT NULL,
  answers     INTEGER NOT NULL,
  data        BLOB NOT NULL CHECK (length(data) > 0)      -- last: reading the columns above never loads it
) STRICT;
CREATE UNIQUE INDEX restore_points_one_latest ON restore_points(kind) WHERE kind = 'latest';
CREATE TABLE restore_point_images (
  hash      TEXT NOT NULL,
  point_id  INTEGER NOT NULL REFERENCES restore_points(id) ON DELETE CASCADE,
  PRIMARY KEY (hash, point_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX restore_point_images_by_point ON restore_point_images(point_id);
CREATE TABLE restore_images (
  hash      TEXT PRIMARY KEY,
  mime      TEXT NOT NULL,
  width     INTEGER,
  height    INTEGER,
  added_at  INTEGER NOT NULL,
  bytes     BLOB NOT NULL
) STRICT;
CREATE TRIGGER files_keep_for_restore BEFORE DELETE ON files
WHEN EXISTS (SELECT 1 FROM restore_point_images p WHERE p.hash = OLD.hash)
BEGIN
  INSERT INTO restore_images (hash, mime, width, height, added_at, bytes)
  SELECT OLD.hash, OLD.mime, OLD.width, OLD.height, OLD.added_at, OLD.bytes
  WHERE NOT EXISTS (SELECT 1 FROM restore_images r WHERE r.hash = OLD.hash);
END;
-- The point the user rolled back to ("You are here"). One row at most.
CREATE TABLE restore_current (
  id        INTEGER PRIMARY KEY CHECK (id = 1),
  point_id  INTEGER NOT NULL REFERENCES restore_points(id) ON DELETE CASCADE
) STRICT;
-- The points made by a single edit, counted apart from the big changes.
CREATE TABLE restore_edits (
  point_id  INTEGER PRIMARY KEY REFERENCES restore_points(id) ON DELETE CASCADE
) STRICT;
