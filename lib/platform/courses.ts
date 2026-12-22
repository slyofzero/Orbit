// The tables of the Courses app (docs/COURSES.md): change 2 of the platform database (lib/platform/upgrade.ts).
// 🔴 Once this is on `main`, never edit it: add another Change instead.
//
// Types: types/platform/courses.ts (same names and columns; `name` lives in `items`). It refers to the core tables and
// its own only, never to the Exam app's. A course and each thing in it is an `items` row with the same id, so it can be
// found, tagged, linked and planned later. Its PDFs and pictures are `files` rows named in `item_files`.
//
// Exam's restore points never touch these rows (lib/db/queries/replace.ts): taking back a change to a plan must not
// take back an answer to somebody's assignment.

import type { Change } from "@/lib/platform/upgrade";

export const COURSES_SQL = `
INSERT INTO apps (id, name, position) VALUES ('courses', 'Courses', 2);
INSERT INTO item_kinds (app_id, kind, name) VALUES
  ('courses', 'course', 'Course'),
  ('courses', 'pdf', 'PDF'),
  ('courses', 'video', 'Video'),
  ('courses', 'link', 'Web page'),
  ('courses', 'page', 'Page'),
  ('courses', 'assignment', 'Assignment');

CREATE TABLE courses (
  id          TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN ('teach', 'take')),
  code        TEXT NOT NULL CHECK (length(code) = 5),
  about       TEXT,
  teacher     TEXT NOT NULL CHECK (length(teacher) > 0),
  owner_id    TEXT NOT NULL,
  me_id       TEXT NOT NULL,
  revision    INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  online_at   INTEGER,
  shared_at   INTEGER,
  changed_at  INTEGER NOT NULL,
  synced      TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(synced)),
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  CHECK (role = 'take' OR me_id = owner_id)
) STRICT;
CREATE INDEX courses_by_code ON courses(code);

CREATE TABLE course_items (
  id           TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
  course_id    TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL CHECK (kind IN ('pdf', 'video', 'link', 'page', 'assignment')),
  topic        TEXT NOT NULL,
  on_date      TEXT CHECK (on_date IS NULL OR on_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  note         TEXT,
  url          TEXT CHECK (url IS NULL OR url GLOB 'http://*' OR url GLOB 'https://*'),
  from_sec     REAL,
  to_sec       REAL,
  file_hash    TEXT,                                     -- may name a PDF this browser hasn't fetched yet
  file_name    TEXT,
  file_size    INTEGER,
  attachments  TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(attachments)),
  results      TEXT NOT NULL CHECK (results IN ('now', 'later')),
  position     REAL NOT NULL,
  shared_at    INTEGER,                                  -- NULL = a draft: it never leaves this browser
  gone_at      INTEGER,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
) STRICT;
CREATE INDEX course_items_by_course ON course_items(course_id, position);

-- deleting a course or a thing in it also deletes its row in items
CREATE TRIGGER courses_items_gone AFTER DELETE ON courses BEGIN
  DELETE FROM items WHERE id = OLD.id;
END;
CREATE TRIGGER course_items_items_gone AFTER DELETE ON course_items BEGIN
  DELETE FROM items WHERE id = OLD.id;
END;

CREATE TABLE course_questions (
  id              TEXT PRIMARY KEY,
  course_id       TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  item_id         TEXT NOT NULL REFERENCES course_items(id) ON DELETE CASCADE,
  type            TEXT NOT NULL CHECK (type IN ('mcq', 'msq', 'nat', 'str', 'code')),
  stem            TEXT NOT NULL CHECK (length(stem) > 0),
  marks           REAL NOT NULL CHECK (marks > 0),
  negative_marks  REAL NOT NULL DEFAULT 0 CHECK (negative_marks >= 0),
  body            TEXT NOT NULL CHECK (json_valid(body)),
  answer          TEXT CHECK (answer IS NULL OR json_valid(answer)),  -- NULL = this browser hasn't got it
  position        REAL NOT NULL,
  updated_at      INTEGER NOT NULL
) STRICT;
CREATE INDEX course_questions_by_item ON course_questions(item_id, position);
CREATE INDEX course_questions_by_course ON course_questions(course_id);

CREATE TABLE course_submissions (
  id            TEXT PRIMARY KEY,
  course_id     TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  item_id       TEXT NOT NULL REFERENCES course_items(id) ON DELETE CASCADE,
  student_id    TEXT NOT NULL,
  student       TEXT NOT NULL,
  answers       TEXT NOT NULL CHECK (json_valid(answers)),
  started_at    INTEGER NOT NULL,
  submitted_at  INTEGER,
  sent_at       INTEGER,
  updated_at    INTEGER NOT NULL,
  UNIQUE (item_id, student_id)
) STRICT;
CREATE INDEX course_submissions_by_course ON course_submissions(course_id);

CREATE TABLE course_marks (
  submission_id  TEXT PRIMARY KEY REFERENCES course_submissions(id) ON DELETE CASCADE,
  course_id      TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  item_id        TEXT NOT NULL REFERENCES course_items(id) ON DELETE CASCADE,
  student_id     TEXT NOT NULL,
  marks          TEXT NOT NULL CHECK (json_valid(marks)),
  feedback       TEXT,
  keys           TEXT CHECK (keys IS NULL OR json_valid(keys)),
  returned_at    INTEGER,
  sent_at        INTEGER,
  updated_at     INTEGER NOT NULL
) STRICT;
CREATE INDEX course_marks_by_course ON course_marks(course_id);

CREATE TABLE course_posts (
  id          TEXT PRIMARY KEY,
  course_id   TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  item_id     TEXT REFERENCES course_items(id) ON DELETE CASCADE,
  parent_id   TEXT,                                      -- a deleted post keeps its row, so this always leads somewhere
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  author_id   TEXT NOT NULL,
  author      TEXT NOT NULL,
  teacher     INTEGER NOT NULL CHECK (teacher IN (0, 1)),
  anchor      TEXT CHECK (anchor IS NULL OR json_valid(anchor)),
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  deleted_at  INTEGER,
  pinned      INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  answer_id   TEXT,
  flags_at    INTEGER NOT NULL DEFAULT 0,
  sent_at     INTEGER                                    -- NULL = only in this browser so far
) STRICT;
CREATE INDEX course_posts_by_course ON course_posts(course_id, created_at);
CREATE INDEX course_posts_by_item ON course_posts(item_id);
CREATE INDEX course_posts_by_parent ON course_posts(parent_id);

-- private: these two never leave the browser, except in the user's own backup
CREATE TABLE course_notes (
  id          TEXT PRIMARY KEY,
  course_id   TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  item_id     TEXT NOT NULL REFERENCES course_items(id) ON DELETE CASCADE,
  label       TEXT NOT NULL CHECK (label IN ('key', 'method', 'result', 'question')),
  anchor      TEXT NOT NULL CHECK (json_valid(anchor)),
  body        TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
) STRICT;
CREATE INDEX course_notes_by_item ON course_notes(item_id);
CREATE INDEX course_notes_by_course ON course_notes(course_id);
CREATE TABLE course_item_states (
  item_id     TEXT PRIMARY KEY REFERENCES course_items(id) ON DELETE CASCADE,
  course_id   TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  done_at     INTEGER,
  summary     TEXT NOT NULL DEFAULT '',
  page        INTEGER,
  sec         REAL,
  updated_at  INTEGER NOT NULL
) STRICT;
CREATE INDEX course_item_states_by_course ON course_item_states(course_id);

CREATE TABLE course_members (
  id         TEXT PRIMARY KEY,
  course_id  TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  member_id  TEXT NOT NULL,
  name       TEXT NOT NULL,
  joined_at  INTEGER NOT NULL,
  UNIQUE (course_id, member_id)
) STRICT;
`;

export const COURSES_CHANGE: Change = {
  version: 2,
  label: "Adding room for courses",
  run: (sql) => sql.exec(COURSES_SQL),
};
