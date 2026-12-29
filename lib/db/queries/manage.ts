// Manage pack (/practice/pack, v1's PackManager): list, edit, add and remove questions, topics, subjects and
// packs, and export them. Named queries (docs/STORAGE.md §2); how to write one: lib/db/queries/index.ts.
// Rules (form ↔ file question, export) are in lib/manage.ts.
// Removing follows db/schema.sql: content that anything refers to (answers, mock attempts, ticked plan days) is
// retired (retired_at set, hidden everywhere), never deleted; content nothing refers to is deleted.

import {
  addMock,
  addSection,
  insertRow,
  isLinked,
  linkQuestion,
  newId,
  setMock,
  setSuspendReason,
  tagId,
  tickLink,
  touchItem,
  unlinkEverywhere,
} from "@/lib/db/queries/rows";
import { edited, guarded } from "@/lib/db/queries/restorePoints";
import { read, write } from "@/lib/db/queries/core";
import { decode, insertSql } from "@/lib/db/codec";
import type { Sql, TableName } from "@/lib/db/sql";
import { DETAIL_TABLE } from "@/lib/db/queries/question";
import {
  QUESTION_BANKS,
  checkForm,
  checkMock,
  checkSectionName,
  exportFile,
  moveIn,
  type MockForm,
  type ExportImage,
  type ExportMock,
  type ExportQuestion,
  type QuestionBank,
  type QuestionForm,
} from "@/lib/manage";
import { b64encode } from "@/lib/backup";
import { imageHashes } from "@/lib/images";
import { LIMITS, QUESTION_TYPES, questionHash, type FileQuestion } from "@/lib/questionFile";
import type { QuestionDetail } from "@/lib/questions";
import { isSuspendReason, type SuspendReason, type SuspendedLink } from "@/lib/suspend";
import type { QuestionRow, QuestionType, TopicRating } from "@/types/tables";

const rid = newId;
const RATINGS: readonly TopicRating[] = ["know", "shaky", "no_idea"];
const DETAIL_TABLES = Object.values(DETAIL_TABLE) as TableName[];
/** The most rows any list here returns. */
const MAX_ROWS = 2000;
/** Subjects then topics in the order the owner gave them. */
const TOPIC_ORDER = "ORDER BY s.position, s.name, t.position, t.name";

type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });

const insert = insertRow;

/** Writes a question's type row and tags (after removing the old ones). Also used by lib/db/queries/mockEdit.ts. */
export function writeDetailAndTags(sql: Sql, id: string, q: FileQuestion) {
  for (const t of DETAIL_TABLES) sql.run(`DELETE FROM ${t} WHERE question_id = ?`, [id]);
  if (q.type === "mcq") insert(sql, "question_mcq", { question_id: id, options: q.options, correct: q.correct });
  else if (q.type === "msq") insert(sql, "question_msq", { question_id: id, options: q.options, correct: q.correct });
  else if (q.type === "nat") insert(sql, "question_nat", { question_id: id, value: q.value, tolerance: q.tolerance });
  else if (q.type === "str")
    insert(sql, "question_str", {
      question_id: id,
      match: q.match,
      case_sensitive: q.case_sensitive,
      accepted: q.accepted,
    });
  else insert(sql, "question_code", { question_id: id, starter: q.starter });
  // the pictures it uses (only ones that are stored: img:<hash> of a missing picture just shows as missing)
  sql.run("DELETE FROM question_images WHERE question_id = ?", [id]);
  const texts = [q.stem, q.explanation, ...(q.type === "mcq" || q.type === "msq" ? q.options : [])];
  for (const hash of imageHashes(texts))
    sql.run("INSERT OR IGNORE INTO question_images (question_id, hash) SELECT ?, hash FROM files WHERE hash = ?", [
      id,
      hash,
    ]);
  sql.run("DELETE FROM question_tags WHERE question_id = ?", [id]);
  for (const name of q.tags)
    sql.run("INSERT OR IGNORE INTO question_tags (question_id, tag_id) VALUES (?, ?)", [id, tagId(sql, name)]);
}

/** Where a question sits in a (not retired) mock: the first one, in the Mocks tab's order. */
function placeOf(sql: Sql, id: string) {
  return (
    sql.get<{ mockId: string; mockName: string; sectionId: string; sectionName: string }>(
      `SELECT m.id AS mockId, m.name AS mockName, ms.id AS sectionId, ms.name AS sectionName
       FROM mock_items i JOIN mock_sections ms ON ms.id = i.section_id JOIN v_mocks m ON m.id = ms.mock_id
       WHERE i.question_id = ? AND m.retired_at IS NULL ORDER BY m.position, m.created_at, ms.position LIMIT 1`,
      [id],
    ) ?? null
  );
}

/** Takes a question out of the bank: out of every mock, off every plan day it isn't ticked on yet, then deleted,
 *  or retired when its history (answers, attempts, ticked plan days) refers to it. Returns true when retired. */
export function removeQuestion(sql: Sql, id: string, now: number): boolean {
  sql.run("DELETE FROM mock_items WHERE question_id = ?", [id]);
  unlinkEverywhere(sql, id, true);
  const kept = sql.get<{ n: number }>(
    `SELECT EXISTS (SELECT 1 FROM question_answers WHERE question_id = ?1)
         OR EXISTS (SELECT 1 FROM mock_attempt_items WHERE question_id = ?1)
         OR EXISTS (SELECT 1 FROM v_day_questions WHERE question_id = ?1) AS n`,
    [id],
  )!.n;
  if (kept)
    sql.run("UPDATE questions SET retired_at = ?, updated_at = ? WHERE id = ? AND retired_at IS NULL", [now, now, id]);
  else sql.run("DELETE FROM questions WHERE id = ?", [id]);
  return kept === 1;
}

/** Suspends a live question that isn't suspended yet (lib/suspend.ts): off every plan day, ticked ones too, with the
 *  links and ticks kept in `suspended_links` to put back. Its answers and mock places stay. */
export function suspendQuestion(sql: Sql, id: string, reason: SuspendReason, of: string | null = null) {
  const links = sql.all<SuspendedLink>(
    `SELECT d.plan_id AS plan, d.on_date AS date, l.position, k.answer_id AS answer, k.done_at, l.group_name AS "group"
     FROM v_day_questions l JOIN v_days d ON d.id = l.day_id
     LEFT JOIN v_day_question_ticks k ON k.day_id = l.day_id AND k.question_id = l.question_id
     WHERE l.question_id = ? ORDER BY d.plan_id, d.on_date LIMIT ${MAX_ROWS}`,
    [id],
  );
  unlinkEverywhere(sql, id); // ticks go with them (cascade)
  insertRow(sql, "question_suspensions", {
    question_id: id,
    reason,
    of_id: reason === "duplicate" ? of : null,
    links: JSON.stringify(links),
    suspended_at: Date.now(),
  });
}

/** Brings a suspended question back, on the plan days it was on (`suspended_links`) with their ticks. Days or answers
 *  deleted since are skipped. */
export function restoreQuestion(sql: Sql, id: string, links: string | null) {
  sql.run("DELETE FROM question_suspensions WHERE question_id = ?", [id]);
  for (const l of JSON.parse(links ?? "[]") as SuspendedLink[]) {
    const day = sql.get<{ id: string }>("SELECT id FROM v_days WHERE plan_id = ? AND on_date = ?", [l.plan, l.date]);
    if (!day) continue;
    if (!isLinked(sql, day.id, id)) linkQuestion(sql, day.id, id, l.position, l.group ?? null);
    if (
      l.answer !== null &&
      sql.get("SELECT 1 FROM question_answers WHERE id = ? AND question_id = ? AND outcome <> 'skipped'", [
        l.answer,
        id,
      ])
    )
      tickLink(sql, day.id, id, l.answer, l.done_at!);
  }
}

/** Takes a mock out: retired when it has attempts (their history refers to it), else deleted with its sections.
 *  Its mock-only questions that no other mock uses go too (they belonged to it). */
export function removeMock(sql: Sql, id: string, now: number): void {
  const own = sql
    .all<{ id: string }>(
      `SELECT DISTINCT q.id FROM mock_items i JOIN mock_sections ms ON ms.id = i.section_id
       JOIN v_questions q ON q.id = i.question_id WHERE ms.mock_id = ? AND q.pool = 'mock' LIMIT ${MAX_ROWS}`,
      [id],
    )
    .map((r) => r.id);
  if (sql.get("SELECT 1 FROM mock_attempts WHERE mock_id = ? LIMIT 1", [id])) {
    sql.run("UPDATE items SET retired_at = ?, updated_at = ? WHERE id = ? AND retired_at IS NULL", [now, now, id]);
    sql.run("DELETE FROM mock_items WHERE section_id IN (SELECT id FROM mock_sections WHERE mock_id = ?)", [id]);
  } else sql.run("DELETE FROM items WHERE id = ?", [id]);
  for (const q of own)
    if (
      !sql.get(
        `SELECT 1 FROM mock_items i JOIN mock_sections ms ON ms.id = i.section_id JOIN v_mocks m ON m.id = ms.mock_id
         WHERE i.question_id = ? AND m.retired_at IS NULL LIMIT 1`,
        [q],
      )
    )
      removeQuestion(sql, q, now);
}

/** True when a question is in some mock that isn't retired. */
const inLiveMock = (sql: Sql, id: string) =>
  !!sql.get(
    `SELECT 1 FROM mock_items i JOIN mock_sections ms ON ms.id = i.section_id JOIN v_mocks m ON m.id = ms.mock_id
     WHERE i.question_id = ? AND m.retired_at IS NULL LIMIT 1`,
    [id],
  );

/** A mock that isn't retired, or null. */
const liveMock = (sql: Sql, id: string) =>
  sql.get<{ id: string }>("SELECT id FROM v_mocks WHERE id = ? AND retired_at IS NULL", [id]) ?? null;

/** Marks a mock as changed (its card and the Practice tab show it). */
const touchMock = (sql: Sql, id: string) => touchItem(sql, id, Date.now());

/** The most mock tests the Mock tests tab holds (its lists show up to 200). */
const MAX_MOCKS = 200;
/** The most questions one query reads from the bank (export, removing a pack): a guard, not a file limit. */
const BANK_CAP = 100_000;

/** Which questions each of the Questions tab's banks holds (lib/manage.ts QUESTION_BANKS). Every question is in
 *  exactly one: suspended ones in Suspended, mock-only questions in Mock, code questions in Programming, the rest in
 *  Practice. */
export const BANK_SQL: Record<QuestionBank, string> = {
  practice: "q.suspended_at IS NULL AND q.pool = 'practice' AND q.type <> 'code'",
  programming: "q.suspended_at IS NULL AND q.pool = 'practice' AND q.type = 'code'",
  mock: "q.suspended_at IS NULL AND q.pool = 'mock'",
  suspended: "q.suspended_at IS NOT NULL",
  bookmarked: "q.bookmarked_at IS NOT NULL",
};

/** The condition on `questions q` that picks what an export holds: one pack (its questions and every question
 *  its mocks use), or the whole bank. */
function exportWhere(packId: string | null): { where: string; params: string[] } {
  if (!packId) return { where: "q.retired_at IS NULL", params: [] };
  return {
    where: `q.retired_at IS NULL AND (q.bank_id = ?1 OR q.id IN (SELECT i.question_id FROM mock_items i
              JOIN mock_sections ms ON ms.id = i.section_id JOIN v_mocks m ON m.id = ms.mock_id
              WHERE m.bank_id = ?1 AND m.retired_at IS NULL))`,
    params: [packId],
  };
}

export const manageQueries = {
  /** The header and pickers of Manage pack: counts, subjects, topics (with how many questions use each and
   *  your rating) and the mocks with their sections (for the editor's Bank picker and the Bank filter). */
  "manage.overview": read(
    [
      "subjects",
      "topics",
      "topic_ratings",
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "mocks",
      "items",
      "mock_sections",
      "mock_items",
      "question_banks",
    ],
    (sql) => {
      const counts = sql.get<{
        practice: number;
        programming: number;
        mockQuestions: number;
        suspended: number;
        bookmarked: number;
        mocks: number;
        packs: number;
        total: number;
      }>(
        `SELECT
           (SELECT count(*) FROM v_questions q WHERE q.retired_at IS NULL AND ${BANK_SQL.practice}) AS practice,
           (SELECT count(*) FROM v_questions q WHERE q.retired_at IS NULL AND ${BANK_SQL.programming}) AS programming,
           (SELECT count(*) FROM v_questions q WHERE q.retired_at IS NULL AND ${BANK_SQL.mock}) AS mockQuestions,
           (SELECT count(*) FROM v_questions q WHERE q.retired_at IS NULL AND ${BANK_SQL.suspended}) AS suspended,
           (SELECT count(*) FROM v_questions q WHERE q.retired_at IS NULL AND ${BANK_SQL.bookmarked}) AS bookmarked,
           (SELECT count(*) FROM v_mocks WHERE retired_at IS NULL) AS mocks,
           (SELECT count(*) FROM v_banks) AS packs,
           (SELECT count(*) FROM v_questions WHERE retired_at IS NULL) AS total`,
      )!;
      const subjects = sql.all<{ id: string; name: string }>(
        `SELECT s.id, s.name FROM subjects s
         WHERE EXISTS (SELECT 1 FROM topics t WHERE t.subject_id = s.id AND t.retired_at IS NULL)
         ORDER BY s.position, s.name LIMIT ${MAX_ROWS}`,
      );
      const topics = sql.all<{
        id: string;
        name: string;
        subject_id: string;
        subject_name: string;
        rating: TopicRating | null;
        questions: number;
      }>(
        `SELECT t.id, t.name, t.subject_id, s.name AS subject_name, r.rating,
                (SELECT count(*) FROM v_questions q WHERE q.topic_id = t.id AND q.retired_at IS NULL) AS questions
         FROM topics t JOIN subjects s ON s.id = t.subject_id LEFT JOIN topic_ratings r ON r.topic_id = t.id
         WHERE t.retired_at IS NULL ${TOPIC_ORDER} LIMIT ${MAX_ROWS}`,
      );
      const mocks = sql.all<{ id: string; name: string }>(
        `SELECT id, name FROM v_mocks WHERE retired_at IS NULL ORDER BY position, created_at, id LIMIT 200`,
      );
      const sections = sql.all<{ id: string; mock_id: string; name: string; questions: number }>(
        `SELECT ms.id, ms.mock_id, ms.name, (SELECT count(*) FROM mock_items i WHERE i.section_id = ms.id) AS questions
         FROM mock_sections ms JOIN v_mocks m ON m.id = ms.mock_id WHERE m.retired_at IS NULL
         ORDER BY ms.position, ms.id LIMIT ${MAX_ROWS}`,
      );
      return {
        counts: { ...counts, topics: topics.length },
        subjects,
        topics,
        mocks: mocks.map((m) => ({ ...m, sections: sections.filter((s) => s.mock_id === m.id) })),
      };
    },
  ),

  /** The Questions tab's table: questions (not retired) of one bank (practice · programming · mock · suspended; in Mock,
   *  optionally one mock) matching the search (in the id or the text) and the topic; an exact id first, then in the Topics tab's order. One page:
   *  `limit` rows after skipping `offset` (lib/manage.ts MANAGE_PAGE); `matched` counts every match, `total`
   *  every question of the bank. */
  "manage.questions": read(
    [
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "topics",
      "subjects",
      "mocks",
      "items",
      "mock_sections",
      "mock_items",
      "question_answers",
    ],
    (
      sql,
      p: {
        search: string;
        bank: QuestionBank;
        mockId: string | null;
        topicId: string | null;
        limit: number;
        offset: number;
      },
    ) => {
      if (!QUESTION_BANKS.includes(p.bank)) throw new Error(`manage.questions: unknown bank "${p.bank}"`);
      const needle = p.search.trim().toLowerCase();
      const conds = ["q.retired_at IS NULL", BANK_SQL[p.bank]];
      const params: string[] = [];
      if (p.bank === "mock" && p.mockId) {
        conds.push(`q.id IN (SELECT i.question_id FROM mock_items i JOIN mock_sections ms ON ms.id = i.section_id
                             WHERE ms.mock_id = ?)`);
        params.push(p.mockId);
      }
      if (p.topicId) {
        conds.push("q.topic_id = ?");
        params.push(p.topicId);
      }
      if (needle) {
        conds.push("(instr(lower(q.id), ?) > 0 OR instr(lower(q.stem), ?) > 0)");
        params.push(needle, needle);
      }
      const where = conds.join(" AND ");
      const from = "FROM v_questions q JOIN topics t ON t.id = q.topic_id JOIN subjects s ON s.id = t.subject_id";
      const limit = Math.max(1, Math.min(MAX_ROWS, Math.floor(p.limit) || 1));
      const offset = Math.max(0, Math.floor(p.offset) || 0);
      const rows = sql.all<{
        id: string;
        type: QuestionType;
        marks: number;
        negative_marks: number;
        difficulty: QuestionRow["difficulty"];
        stem: string;
        pool: QuestionRow["pool"];
        topic_name: string;
        subject_name: string;
        suspend_reason: string | null;
        suspend_of: string | null;
        bookmark_note: string | null;
        place: string | null;
        latest: "correct" | "incorrect" | null;
      }>(
        `SELECT q.id, q.type, q.marks, q.negative_marks, q.difficulty, substr(q.stem, 1, 400) AS stem, q.pool,
                t.name AS topic_name, s.name AS subject_name, q.suspend_reason, q.suspend_of, q.bookmark_note,
                (SELECT m.name || ' · ' || ms.name FROM mock_items i JOIN mock_sections ms ON ms.id = i.section_id
                 JOIN v_mocks m ON m.id = ms.mock_id WHERE i.question_id = q.id AND m.retired_at IS NULL
                 ORDER BY m.position, m.created_at, ms.position LIMIT 1) AS place,
                (SELECT outcome FROM question_answers WHERE question_id = q.id AND outcome <> 'skipped'
                 ORDER BY recorded_at DESC, rowid DESC LIMIT 1) AS latest
         ${from} WHERE ${where}
         ORDER BY lower(q.id) = ? DESC, ${p.bank === "bookmarked" ? "q.bookmarked_at DESC, " : ""}s.position, s.name, t.position, t.name, q.created_at, q.seq LIMIT ${limit} OFFSET ${offset}`,
        [...params, needle],
      );
      const matched = sql.get<{ n: number }>(`SELECT count(*) AS n ${from} WHERE ${where}`, params)!.n;
      const total = sql.get<{ n: number }>(
        `SELECT count(*) AS n FROM v_questions q WHERE q.retired_at IS NULL AND ${BANK_SQL[p.bank]}`,
      )!.n;
      return { rows, matched, total };
    },
  ),

  /** One question for the editor: its row, type row, tags, where it sits in a mock, and how often it was
   *  answered. null when it is gone (deleted or retired). */
  "manage.question": read(
    [
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "question_mcq",
      "question_msq",
      "question_nat",
      "question_str",
      "question_code",
      "question_tags",
      "tags",
      "mocks",
      "items",
      "mock_sections",
      "mock_items",
      "question_answers",
    ],
    (sql, p: { id: string }) => {
      const question = sql.get<QuestionRow>("SELECT * FROM v_questions WHERE id = ? AND retired_at IS NULL", [p.id]);
      if (!question) return null;
      const d = sql.get(`SELECT * FROM ${DETAIL_TABLE[question.type]} WHERE question_id = ?`, [p.id]);
      if (!d) return null;
      const tags = sql
        .all<{
          name: string;
        }>(
          "SELECT t.name FROM question_tags qt JOIN tags t ON t.id = qt.tag_id WHERE qt.question_id = ? ORDER BY t.name LIMIT 20",
          [p.id],
        )
        .map((t) => t.name);
      const answers = sql.get<{ n: number }>("SELECT count(*) AS n FROM question_answers WHERE question_id = ?", [
        p.id,
      ])!.n;
      return {
        question,
        detail: decode<QuestionDetail>(DETAIL_TABLE[question.type], d),
        tags,
        place: placeOf(sql, p.id),
        answers,
      };
    },
  ),

  /** Adds (id null) or saves a question from the editor (lib/manage.ts QuestionForm). Checked exactly like an
   *  import; on any problem nothing is written. `target` = a mock section (an existing one, or a new one by
   *  name) makes it a mock question there; null = Practice. Moving out of the mock it was shown in takes it out
   *  of that mock; a practice question that is also in a mock stays there when saved as Practice. */
  "manage.saveQuestion": edited(
    (_, p) => (p.id ? `editing question ${p.id}` : "adding a question"),
    write(
      [
        "questions",
        "question_suspensions",
        "question_bookmarks",
        ...DETAIL_TABLES,
        "question_tags",
        "question_images",
        "tags",
        "mocks",
        "items",
        "mock_sections",
        "mock_items",
      ],
      (
        sql,
        p: {
          id: string | null;
          form: QuestionForm;
          target: { mockId: string; sectionId: string | null; newSection: string } | null;
        },
      ): { ok: true; id: string } | { ok: false; errors: string[] } => {
        const no = (e: string) => ({ ok: false as const, errors: [e] });
        if (!QUESTION_TYPES.includes(p.form.type)) return no("Pick a question type.");
        const topic = sql.get<{ name: string; subject: string }>(
          `SELECT t.name, s.name AS subject FROM topics t JOIN subjects s ON s.id = t.subject_id
         WHERE t.id = ? AND t.retired_at IS NULL`,
          [p.form.topicId],
        );
        if (!topic) return no("Pick a topic.");
        const pool = p.target ? "mock" : "practice";
        const r = checkForm(p.form, topic.subject, topic.name, pool);
        if (!r.question) return { ok: false, errors: r.errors };
        const q = r.question;

        // the mock section it goes to
        let sectionId: string | null = null;
        let newSection: string | null = null;
        if (p.target) {
          const mock = sql.get<{ id: string }>("SELECT id FROM v_mocks WHERE id = ? AND retired_at IS NULL", [
            p.target.mockId,
          ]);
          if (!mock) return no("That mock test is gone. Pick another bank.");
          if (p.target.sectionId !== null) {
            sectionId =
              sql.get<{ id: string }>("SELECT id FROM mock_sections WHERE id = ? AND mock_id = ?", [
                p.target.sectionId,
                mock.id,
              ])?.id ?? null;
            if (sectionId === null) return no("That section is gone. Pick another one.");
          } else {
            newSection = p.target.newSection.trim();
            if (!newSection) return no("Give the mock section a name.");
            if (newSection.length > LIMITS.mockName)
              return no(`The section name is longer than ${LIMITS.mockName} characters.`);
            if (
              sql.get("SELECT 1 FROM mock_sections WHERE mock_id = ? AND lower(name) = lower(?)", [mock.id, newSection])
            )
              return no(`This mock already has a section called "${newSection}". Pick it from the list.`);
            const n = sql.get<{ n: number }>("SELECT count(*) AS n FROM mock_sections WHERE mock_id = ?", [mock.id])!.n;
            if (n >= LIMITS.sections) return no(`A mock can have at most ${LIMITS.sections} sections.`);
          }
        }

        const hash = questionHash(q);
        const same = sql.get<{ id: string }>(
          "SELECT id FROM v_questions WHERE content_hash = ? AND type = ? AND retired_at IS NULL AND id IS NOT ? LIMIT 1",
          [hash, q.type, p.id],
        );
        if (same) return no(`The same question (same words, same answer) is already in your bank: ${same.id}.`);

        const now = Date.now();
        let id: string;
        let wasMock = false;
        if (p.id === null) {
          id = rid("q");
          insert(sql, "questions", {
            id,
            type: q.type,
            topic_id: p.form.topicId,
            bank_id: null,
            pool,
            marks: q.marks,
            negative_marks: q.negative_marks,
            difficulty: q.difficulty,
            stem: q.stem,
            explanation: q.explanation,
            content_hash: hash,
            legacy_id: null,
            created_at: now,
            updated_at: now,
            retired_at: null,
          });
        } else {
          const old = sql.get<{ type: QuestionType; pool: string }>(
            "SELECT type, pool FROM v_questions WHERE id = ? AND retired_at IS NULL",
            [p.id],
          );
          if (!old) return no("This question is gone (deleted in another tab?). Close the editor.");
          if (old.type !== q.type)
            return no("A saved question keeps its type. To change it, add a new question and delete this one.");
          id = p.id;
          wasMock = old.pool === "mock";
          sql.run(
            `UPDATE questions SET topic_id = ?, pool = ?, marks = ?, negative_marks = ?, difficulty = ?, stem = ?,
             explanation = ?, content_hash = ?, updated_at = ? WHERE id = ?`,
            [p.form.topicId, pool, q.marks, q.negative_marks, q.difficulty, q.stem, q.explanation, hash, now, id],
          );
        }
        writeDetailAndTags(sql, id, q);

        // where it sits
        const from = p.id === null ? null : placeOf(sql, id);
        if (p.target) {
          if (newSection !== null) {
            const pos = sql.get<{ n: number }>(
              "SELECT coalesce(max(position), 0) + 1 AS n FROM mock_sections WHERE mock_id = ?",
              [p.target.mockId],
            )!.n;
            sectionId = addSection(sql, p.target.mockId, newSection, pos);
          }
          const inMock = sql.get<{ section_id: string }>(
            `SELECT i.section_id FROM mock_items i JOIN mock_sections ms ON ms.id = i.section_id
           WHERE i.question_id = ? AND ms.mock_id = ?`,
            [id, p.target.mockId],
          );
          if (inMock?.section_id !== sectionId) {
            if (inMock)
              sql.run("DELETE FROM mock_items WHERE question_id = ? AND section_id = ?", [id, inMock.section_id]);
            else if (wasMock && from)
              sql.run("DELETE FROM mock_items WHERE question_id = ? AND section_id = ?", [id, from.sectionId]); // moved to another mock
            const pos = sql.get<{ n: number }>(
              "SELECT coalesce(max(position), 0) + 1 AS n FROM mock_items WHERE section_id = ?",
              [sectionId],
            )!.n;
            sql.run("INSERT INTO mock_items (section_id, question_id, position) VALUES (?, ?, ?)", [
              sectionId,
              id,
              pos,
            ]);
          }
          touchItem(sql, p.target.mockId, now);
        } else if (wasMock && from) {
          sql.run("DELETE FROM mock_items WHERE question_id = ? AND section_id = ?", [id, from.sectionId]); // back to Practice
        }
        return { ok: true, id };
      },
    ),
  ),

  /** Deletes one question (v1's Delete), or retires it when its answers need it (see removeQuestion). It leaves
   *  every plan day, ticked ones too, so a day's question count always matches its practice page. (Emptying a bank
   *  or removing a pack keeps ticked links, so finished days stay finished.) */
  "manage.removeQuestion": edited(
    (_, p) => `deleting question ${p.id}`,
    write(
      [
        "questions",
        "question_suspensions",
        "question_bookmarks",
        "mock_items",
        "tasks",
        "practice_sets",
        "practice_set_questions",
      ],
      (sql, p: { id: string }) => {
        unlinkEverywhere(sql, p.id); // ticks go with them (cascade)
        return { retired: removeQuestion(sql, p.id, Date.now()) };
      },
    ),
  ),

  /** Suspends a question with a reason (lib/suspend.ts): shown dimmed in practice, and left out of new mock attempts,
   *  the plan, the Mistake log and every statistic until `manage.restoreQuestion`. Like Delete it leaves every plan
   *  day, locked and ticked ones too, but the links and ticks are kept in `suspended_links`. Its answers and its places
   *  in mocks stay. Already suspended: only the reason changes. */
  "manage.suspendQuestion": edited(
    (_, p) => `suspending question ${p.id}`,
    write(
      ["questions", "question_suspensions", "question_bookmarks", "tasks", "practice_sets", "practice_set_questions"],
      (sql, p: { id: string; reason: SuspendReason; of?: string | null }): { ok: true } | Fail => {
        if (!isSuspendReason(p.reason)) return fail("Pick a reason.");
        const q = sql.get<{ suspended_at: number | null }>(
          "SELECT suspended_at FROM v_questions WHERE id = ? AND retired_at IS NULL",
          [p.id],
        );
        if (!q) return fail("This question is gone (it was deleted, maybe in another tab).");
        const of = p.reason === "duplicate" ? (p.of ?? "").trim() : "";
        if (p.reason === "duplicate") {
          if (!of) return fail("Give the id of the question this one repeats.");
          if (of === p.id) return fail("A question can't be a repeat of itself.");
          if (!sql.get("SELECT 1 FROM v_questions WHERE id = ? AND retired_at IS NULL", [of]))
            return fail(`No question in your bank has the id "${of}".`);
        }
        if (q.suspended_at !== null) {
          setSuspendReason(sql, p.id, p.reason, of || null);
          return { ok: true };
        }
        suspendQuestion(sql, p.id, p.reason, of || null);
        return { ok: true };
      },
    ),
  ),

  /** Brings a suspended question back, on the plan days it was on and with their ticks. Days or answers deleted since
   *  are skipped. */
  "manage.restoreQuestion": edited(
    (_, p) => `bringing back question ${p.id}`,
    write(
      [
        "questions",
        "question_suspensions",
        "question_bookmarks",
        "tasks",
        "practice_sets",
        "practice_set_questions",
        "practice_set_ticks",
      ],
      (sql, p: { id: string }): { ok: true } | Fail => {
        const q = sql.get<{ suspended_links: string | null }>(
          "SELECT suspended_links FROM v_questions WHERE id = ? AND retired_at IS NULL",
          [p.id],
        );
        if (!q) return fail("This question is gone (it was deleted, maybe in another tab).");
        restoreQuestion(sql, p.id, q.suspended_links);
        return { ok: true };
      },
    ),
  ),

  // ---- Mock tests tab (v1's MocksPanel and MockDetail) -----------------------------------------------------

  /** The Mock tests tab's cards: every mock (not retired) in the Mocks tab's order, its details, how many
   *  questions it holds (`own` = its mock-only ones, which go with it when it is deleted), their marks, how often
   *  it was taken (submitted) with the best score, and its sections. */
  "manage.mocks": read(
    [
      "mocks",
      "items",
      "mock_sections",
      "mock_items",
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "mock_attempts",
    ],
    (sql) => {
      const mocks = sql.all<{
        id: string;
        name: string;
        instructions: string | null;
        minutes: number;
        full_screen: number;
        updated_at: number;
        questions: number;
        own: number;
        marks: number;
        attempts: number;
        best: number | null;
      }>(
        `SELECT m.id, m.name, m.instructions, m.minutes, m.full_screen, m.updated_at,
              (SELECT count(*) FROM mock_items i JOIN mock_sections ms ON ms.id = i.section_id
               JOIN v_questions q ON q.id = i.question_id
               WHERE ms.mock_id = m.id AND q.suspended_at IS NULL) AS questions,
              (SELECT count(DISTINCT q.id) FROM mock_items i JOIN mock_sections ms ON ms.id = i.section_id
               JOIN v_questions q ON q.id = i.question_id WHERE ms.mock_id = m.id AND q.pool = 'mock') AS own,
              (SELECT coalesce(sum(q.marks), 0) FROM mock_items i JOIN mock_sections ms ON ms.id = i.section_id
               JOIN v_questions q ON q.id = i.question_id
               WHERE ms.mock_id = m.id AND q.suspended_at IS NULL) AS marks,
              (SELECT count(*) FROM mock_attempts a WHERE a.mock_id = m.id AND a.status = 'submitted') AS attempts,
              (SELECT max(a.score) FROM mock_attempts a WHERE a.mock_id = m.id AND a.status = 'submitted') AS best
       FROM v_mocks m WHERE m.retired_at IS NULL ORDER BY m.position, m.created_at, m.id LIMIT ${MAX_MOCKS}`,
      );
      const sections = sql.all<{ mock_id: string; name: string; questions: number }>(
        `SELECT ms.mock_id, ms.name, (SELECT count(*) FROM mock_items i JOIN v_questions q ON q.id = i.question_id
               WHERE i.section_id = ms.id AND q.suspended_at IS NULL) AS questions
       FROM mock_sections ms JOIN v_mocks m ON m.id = ms.mock_id WHERE m.retired_at IS NULL
       ORDER BY ms.position, ms.id LIMIT ${MAX_ROWS}`,
      );
      return mocks.map((m) => ({
        ...m,
        full_screen: m.full_screen === 1,
        sections: sections.filter((s) => s.mock_id === m.id).map((s) => ({ name: s.name, questions: s.questions })),
      }));
    },
  ),

  /** One mock as the exam runs it: its details (for its Details form) and its sections in order, each with its questions in order.
   *  null when it is gone (deleted or retired). */
  "manage.mock": read(
    [
      "mocks",
      "items",
      "mock_sections",
      "mock_items",
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "topics",
    ],
    (sql, p: { id: string }) => {
      const row = sql.get<{
        id: string;
        name: string;
        minutes: number;
        instructions: string | null;
        full_screen: number;
        updated_at: number;
      }>(
        "SELECT id, name, minutes, instructions, full_screen, updated_at FROM v_mocks WHERE id = ? AND retired_at IS NULL",
        [p.id],
      );
      if (!row) return null;
      const mock = { ...row, full_screen: row.full_screen === 1 };
      const sections = sql.all<{ id: string; name: string }>(
        "SELECT id, name FROM mock_sections WHERE mock_id = ? ORDER BY position, id LIMIT 100",
        [p.id],
      );
      const items = sql.all<{
        section_id: string;
        id: string;
        type: QuestionType;
        marks: number;
        pool: QuestionRow["pool"];
        stem: string;
        topic_name: string;
        suspend_reason: string | null; // set = suspended: the exam leaves it out
      }>(
        `SELECT i.section_id, q.id, q.type, q.marks, q.pool, substr(q.stem, 1, 400) AS stem, t.name AS topic_name,
              q.suspend_reason
       FROM mock_items i JOIN mock_sections ms ON ms.id = i.section_id
       JOIN v_questions q ON q.id = i.question_id JOIN topics t ON t.id = q.topic_id
       WHERE ms.mock_id = ? AND q.retired_at IS NULL ORDER BY i.position, i.question_id LIMIT ${MAX_ROWS}`,
        [p.id],
      );
      const live = items.filter((q) => q.suspend_reason === null);
      const withQs = sections.map((s) => ({ ...s, questions: items.filter((q) => q.section_id === s.id) }));
      return {
        mock,
        sections: withQs,
        questions: live.length, // what the exam runs
        suspended: items.length - live.length,
        marks: Math.round(live.reduce((n, q) => n + q.marks, 0) * 100) / 100,
      };
    },
  ),

  /** Adds an empty mock test (v1's "Add a mock test"); its id is the system's. Add sections to it next. */
  "manage.addMock": edited(
    "adding a mock test",
    write(["mocks", "items"], (sql, p: { name: string; minutes: string }): { ok: true; id: string } | Fail => {
      const r = checkMock({ name: p.name, minutes: p.minutes, instructions: "" });
      if (!r.ok) return r;
      if (sql.get<{ n: number }>("SELECT count(*) AS n FROM v_mocks WHERE retired_at IS NULL")!.n >= MAX_MOCKS)
        return fail(`You can have at most ${MAX_MOCKS} mock tests.`);
      const id = addMock(sql, { name: r.name, minutes: r.minutes }, Date.now());
      return { ok: true, id };
    }),
  ),

  /** Moves a mock test one place up (-1) or down (1) in the list (Manage pack → Mock tests → Reorder). The order
   *  is the one every mock list shows (Practice → Mocks too). Positions are renumbered 1…n. */
  "manage.moveMock": edited(
    "reordering mock tests",
    write(["mocks", "items"], (sql, p: { id: string; dir: -1 | 1 }) => {
      if (p.dir !== -1 && p.dir !== 1) throw new Error("manage.moveMock: dir is -1 or 1");
      const ids = sql
        .all<{
          id: string;
        }>(`SELECT id FROM v_mocks WHERE retired_at IS NULL ORDER BY position, created_at, id LIMIT ${MAX_MOCKS}`)
        .map((m) => m.id);
      const i = ids.indexOf(p.id);
      if (i < 0) return { moved: false };
      const next = moveIn(ids, i, p.dir);
      next.forEach((id, k) => sql.run("UPDATE items SET position = ? WHERE id = ?", [k + 1, id]));
      return { moved: next[i] !== ids[i] };
    }),
    { merge: true },
  ),

  /** Saves a mock's card (v1's "Save details"): name, minutes, instructions, full screen. Past attempts keep
   *  the minutes they started with (mock_attempts copies them). */
  "manage.saveMock": edited(
    "editing a mock test",
    write(["mocks", "items"], (sql, p: MockForm & { id: string; fullScreen: boolean }): { ok: true } | Fail => {
      if (!liveMock(sql, p.id)) return fail("That mock test is gone.");
      const r = checkMock(p);
      if (!r.ok) return r;
      const longest = sql.get<{ n: number | null }>("SELECT max(minutes) AS n FROM mock_sections WHERE mock_id = ?", [
        p.id,
      ])!.n;
      if (longest !== null && longest > r.minutes)
        return fail(`A section of this mock has its own ${longest} minutes: the whole test can't be shorter.`);
      setMock(sql, p.id, { ...r, full_screen: p.fullScreen }, Date.now());
      return { ok: true };
    }),
  ),

  /** Deletes a mock test and its mock-only questions (v1's "Delete mock test"; see removeMock: retired when it
   *  has attempts, so your results stay). Practice questions it used stay in Practice. */
  "manage.removeMock": edited(
    "deleting a mock test",
    write(
      [
        "mocks",
        "items",
        "mock_sections",
        "mock_items",
        "questions",
        "question_suspensions",
        "question_bookmarks",
        "tasks",
        "practice_sets",
        "practice_set_questions",
      ],
      (sql, p: { id: string }) => {
        if (!liveMock(sql, p.id)) return { ok: false as const, error: "That mock test is gone." };
        removeMock(sql, p.id, Date.now());
        return { ok: true as const };
      },
    ),
  ),

  /** Adds a section at the end of a mock (v1's "Add a section"). Names are unique inside a mock (without case). */
  "manage.addSection": edited(
    "adding a mock section",
    write(
      ["mock_sections", "mocks", "items"],
      (sql, p: { mockId: string; name: string }): { ok: true; id: string } | Fail => {
        if (!liveMock(sql, p.mockId)) return fail("That mock test is gone.");
        const r = checkSectionName(p.name);
        if (!r.ok) return r;
        if (sql.get("SELECT 1 FROM mock_sections WHERE mock_id = ? AND lower(name) = lower(?)", [p.mockId, r.name]))
          return fail(`This mock already has a section called "${r.name}".`);
        const n = sql.get<{ n: number; pos: number }>(
          "SELECT count(*) AS n, coalesce(max(position), 0) + 1 AS pos FROM mock_sections WHERE mock_id = ?",
          [p.mockId],
        )!;
        if (n.n >= LIMITS.sections) return fail(`A mock can have at most ${LIMITS.sections} sections.`);
        const id = addSection(sql, p.mockId, r.name, n.pos);
        touchMock(sql, p.mockId);
        return { ok: true, id };
      },
    ),
  ),

  /** Renames a section. */
  "manage.renameSection": edited(
    "renaming a mock section",
    write(["mock_sections", "mocks", "items"], (sql, p: { id: string; name: string }) => {
      const sec = sql.get<{ mock_id: string }>("SELECT mock_id FROM mock_sections WHERE id = ?", [p.id]);
      if (!sec) return fail("That section is gone.");
      const r = checkSectionName(p.name);
      if (!r.ok) return r;
      if (
        sql.get("SELECT 1 FROM mock_sections WHERE mock_id = ? AND lower(name) = lower(?) AND id <> ?", [
          sec.mock_id,
          r.name,
          p.id,
        ])
      )
        return fail(`This mock already has a section called "${r.name}".`);
      sql.run("UPDATE mock_sections SET name = ? WHERE id = ?", [r.name, p.id]);
      touchMock(sql, sec.mock_id);
      return { ok: true as const };
    }),
  ),

  /** Moves a section one place up (-1) or down (1) in its mock. */
  "manage.moveSection": edited(
    "reordering mock sections",
    write(["mock_sections", "mocks", "items"], (sql, p: { id: string; dir: -1 | 1 }) => {
      if (p.dir !== -1 && p.dir !== 1) throw new Error("manage.moveSection: dir is -1 or 1");
      const sec = sql.get<{ mock_id: string }>("SELECT mock_id FROM mock_sections WHERE id = ?", [p.id]);
      if (!sec) return { moved: false };
      const ids = sql
        .all<{
          id: string;
        }>("SELECT id FROM mock_sections WHERE mock_id = ? ORDER BY position, id LIMIT 100", [sec.mock_id])
        .map((s) => s.id);
      moveIn(ids, ids.indexOf(p.id), p.dir).forEach((id, k) =>
        sql.run("UPDATE mock_sections SET position = ? WHERE id = ?", [k + 1, id]),
      );
      touchMock(sql, sec.mock_id);
      return { moved: true };
    }),
    { merge: true },
  ),

  /** Deletes a section (v1's "Delete section") with its mock-only questions that no other mock uses (deleted,
   *  or retired when history needs them). Practice questions in it stay in Practice. */
  "manage.removeSection": edited(
    "removing a mock section",
    write(
      [
        "mock_sections",
        "mock_items",
        "mocks",
        "items",
        "questions",
        "question_suspensions",
        "question_bookmarks",
        "tasks",
        "practice_sets",
        "practice_set_questions",
      ],
      (sql, p: { id: string }) => {
        const sec = sql.get<{ mock_id: string }>("SELECT mock_id FROM mock_sections WHERE id = ?", [p.id]);
        if (!sec) return { questions: 0 };
        const own = sql
          .all<{ id: string }>(
            `SELECT q.id FROM mock_items i JOIN v_questions q ON q.id = i.question_id
           WHERE i.section_id = ? AND q.pool = 'mock' LIMIT ${MAX_ROWS}`,
            [p.id],
          )
          .map((q) => q.id);
        sql.run("DELETE FROM mock_sections WHERE id = ?", [p.id]); // its mock_items go with it
        const now = Date.now();
        let gone = 0;
        for (const q of own)
          if (!inLiveMock(sql, q)) {
            removeQuestion(sql, q, now);
            gone++;
          }
        touchMock(sql, sec.mock_id);
        return { questions: gone };
      },
    ),
  ),

  /** Moves a question one place up (-1) or down (1) inside its section. */
  "manage.moveItem": edited(
    "reordering mock questions",
    write(["mock_items", "mocks", "items"], (sql, p: { sectionId: string; questionId: string; dir: -1 | 1 }) => {
      if (p.dir !== -1 && p.dir !== 1) throw new Error("manage.moveItem: dir is -1 or 1");
      const sec = sql.get<{ mock_id: string }>("SELECT mock_id FROM mock_sections WHERE id = ?", [p.sectionId]);
      if (!sec) return { moved: false };
      const ids = sql
        .all<{
          question_id: string;
        }>(`SELECT question_id FROM mock_items WHERE section_id = ? ORDER BY position, question_id LIMIT ${MAX_ROWS}`, [
          p.sectionId,
        ])
        .map((i) => i.question_id);
      moveIn(ids, ids.indexOf(p.questionId), p.dir).forEach((id, k) =>
        sql.run("UPDATE mock_items SET position = ? WHERE section_id = ? AND question_id = ?", [
          k + 1,
          p.sectionId,
          id,
        ]),
      );
      touchMock(sql, sec.mock_id);
      return { moved: true };
    }),
    { merge: true },
  ),

  /** Takes a question out of a section. A mock-only question that no other mock uses is deleted (v1's Delete;
   *  retired when history needs it); a practice question just leaves this mock and stays in Practice. */
  "manage.removeItem": edited(
    "taking a question out of a mock test",
    write(
      [
        "mock_items",
        "mocks",
        "items",
        "questions",
        "question_suspensions",
        "question_bookmarks",
        "tasks",
        "practice_sets",
        "practice_set_questions",
      ],
      (sql, p: { sectionId: string; questionId: string }) => {
        const sec = sql.get<{ mock_id: string }>("SELECT mock_id FROM mock_sections WHERE id = ?", [p.sectionId]);
        const q = sql.get<{ pool: string }>("SELECT pool FROM v_questions WHERE id = ?", [p.questionId]);
        sql.run("DELETE FROM mock_items WHERE section_id = ? AND question_id = ?", [p.sectionId, p.questionId]);
        if (sec) touchMock(sql, sec.mock_id);
        if (q?.pool !== "mock" || inLiveMock(sql, p.questionId)) return { deleted: false, retired: false };
        return { deleted: true, retired: removeQuestion(sql, p.questionId, Date.now()) };
      },
    ),
  ),

  /** Renames a subject. Names are unique (without case). */
  "manage.renameSubject": edited(
    "renaming a subject",
    write(["subjects"], (sql, p: { id: string; name: string }): { ok: true } | Fail => {
      const name = p.name.trim();
      if (!name) return fail("Give the subject a name.");
      if (name.length > LIMITS.subject) return fail(`A subject name is at most ${LIMITS.subject} characters.`);
      if (sql.get("SELECT 1 FROM subjects WHERE lower(name) = lower(?) AND id <> ?", [name, p.id]))
        return fail(`There is already a subject called "${name}".`);
      sql.run("UPDATE subjects SET name = ? WHERE id = ?", [name, p.id]);
      return { ok: true };
    }),
  ),

  /** Adds a topic to a subject, or to a new subject (`subjectId` null, `newSubject` its name). A topic of the
   *  same name that was removed earlier comes back instead of a second one. */
  "manage.addTopic": edited(
    "adding a topic",
    write(
      ["subjects", "topics"],
      (sql, p: { subjectId: string | null; newSubject: string; name: string }): { ok: true; id: string } | Fail => {
        const name = p.name.trim();
        if (!name) return fail("Give the topic a name.");
        if (name.length > LIMITS.topic) return fail(`A topic name is at most ${LIMITS.topic} characters.`);
        let sid = p.subjectId;
        if (sid === null) {
          const sname = p.newSubject.trim();
          if (!sname) return fail("Pick a subject, or type a name for a new one.");
          if (sname.length > LIMITS.subject) return fail(`A subject name is at most ${LIMITS.subject} characters.`);
          sid =
            sql.get<{ id: string }>("SELECT id FROM subjects WHERE lower(name) = lower(?) LIMIT 1", [sname])?.id ??
            null;
          if (sid === null) {
            sid = rid("sb");
            const pos = sql.get<{ n: number }>("SELECT coalesce(max(position), 0) + 1 AS n FROM subjects")!.n;
            sql.run("INSERT INTO subjects (id, name, position) VALUES (?, ?, ?)", [sid, sname, pos]);
          }
        } else if (!sql.get("SELECT 1 FROM subjects WHERE id = ?", [sid])) return fail("That subject is gone.");
        const old = sql.get<{ id: string; retired_at: number | null }>(
          "SELECT id, retired_at FROM topics WHERE subject_id = ? AND lower(name) = lower(?) LIMIT 1",
          [sid, name],
        );
        if (old && old.retired_at === null) return fail(`This subject already has a topic called "${name}".`);
        if (old) {
          sql.run("UPDATE topics SET retired_at = NULL, name = ? WHERE id = ?", [name, old.id]);
          return { ok: true, id: old.id };
        }
        const id = rid("tp");
        const pos = sql.get<{ n: number }>(
          "SELECT coalesce(max(position), 0) + 1 AS n FROM topics WHERE subject_id = ?",
          [sid],
        )!.n;
        sql.run("INSERT INTO topics (id, subject_id, name, position) VALUES (?, ?, ?, ?)", [id, sid, name, pos]);
        return { ok: true, id };
      },
    ),
  ),

  /** Renames a topic. Names are unique inside a subject (without case). */
  "manage.renameTopic": edited(
    "renaming a topic",
    write(["topics"], (sql, p: { id: string; name: string }): { ok: true } | Fail => {
      const name = p.name.trim();
      if (!name) return fail("Give the topic a name.");
      if (name.length > LIMITS.topic) return fail(`A topic name is at most ${LIMITS.topic} characters.`);
      const t = sql.get<{ subject_id: string }>("SELECT subject_id FROM topics WHERE id = ?", [p.id]);
      if (!t) return fail("That topic is gone.");
      if (
        sql.get("SELECT 1 FROM topics WHERE subject_id = ? AND lower(name) = lower(?) AND id <> ?", [
          t.subject_id,
          name,
          p.id,
        ])
      )
        return fail(`This subject already has a topic called "${name}".`);
      sql.run("UPDATE topics SET name = ? WHERE id = ?", [name, p.id]);
      return { ok: true };
    }),
  ),

  /** Your rating of a topic (v1's Status: I know it · Shaky · No idea). */
  "manage.rateTopic": write(["topic_ratings"], (sql, p: { id: string; rating: TopicRating }) => {
    if (!RATINGS.includes(p.rating)) throw new Error(`manage.rateTopic: unknown rating "${p.rating}"`);
    sql.run(
      `INSERT INTO topic_ratings (topic_id, rating, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (topic_id) DO UPDATE SET rating = excluded.rating, updated_at = excluded.updated_at`,
      [p.id, p.rating, Date.now()],
    );
    return p.rating;
  }),

  /** Removes a topic no question uses (v1: "A topic can only be deleted when no question uses it"). Retired
   *  when old (retired) questions still name it. */
  "manage.removeTopic": edited(
    "deleting a topic",
    write(["topics"], (sql, p: { id: string }): { ok: true } | Fail => {
      if (sql.get("SELECT 1 FROM v_questions WHERE topic_id = ? AND retired_at IS NULL LIMIT 1", [p.id]))
        return fail("Questions still use this topic. Move or delete them first.");
      if (sql.get("SELECT 1 FROM v_questions WHERE topic_id = ? LIMIT 1", [p.id]))
        sql.run("UPDATE topics SET retired_at = ? WHERE id = ?", [Date.now(), p.id]);
      else sql.run("DELETE FROM topics WHERE id = ?", [p.id]);
      return { ok: true };
    }),
  ),

  /** Every imported pack, newest first, with what of it is still in the bank. */
  "manage.packs": read(
    ["question_banks", "items", "questions", "question_suspensions", "question_bookmarks", "mocks"],
    (sql) =>
      sql.all<{
        id: string;
        name: string;
        file_name: string | null;
        imported_at: number;
        questions: number;
        mocks: number;
      }>(
        `SELECT p.id, p.name, p.file_name, p.imported_at,
              (SELECT count(*) FROM v_questions q WHERE q.bank_id = p.id AND q.retired_at IS NULL) AS questions,
              (SELECT count(*) FROM v_mocks m WHERE m.bank_id = p.id AND m.retired_at IS NULL) AS mocks
       FROM v_banks p ORDER BY p.imported_at DESC, p.id LIMIT 500`,
      ),
  ),

  /** Renames a pack. */
  "manage.renamePack": edited(
    "renaming a pack",
    write(["question_banks", "items"], (sql, p: { id: string; name: string }): { ok: true } | Fail => {
      const name = p.name.trim();
      if (!name) return fail("Give the pack a name.");
      if (name.length > LIMITS.name) return fail(`A pack name is at most ${LIMITS.name} characters.`);
      sql.run("UPDATE items SET name = ?, updated_at = ? WHERE id = ?", [name, Date.now(), p.id]);
      return { ok: true };
    }),
  ),

  /** Manage pack's "Delete pack": empties the whole question bank in one go. Every pack, question, picture, mock,
   *  subject, topic, tag and rating is deleted, and with them all their history (answers, stats, mock attempts)
   *  and the questions linked to plan days. The plan itself (days, tasks, ticked tasks, milestones) stays.
   *  Returns what was deleted. 🔴 Can't be undone; the screen makes you type "delete pack" first. */
  "manage.deleteAll": guarded(
    "deleting the whole pack",
    write(
      [
        "question_answers",
        "mock_attempts",
        "tasks",
        "practice_sets",
        "practice_set_questions",
        "mocks",
        "items",
        "questions",
        "question_suspensions",
        "question_bookmarks",
        "files",
        "topic_ratings",
        "topics",
        "subjects",
        "tags",
        "question_banks",
      ],
      (sql) => {
        const n = (table: string) => sql.get<{ n: number }>(`SELECT count(*) AS n FROM ${table}`)!.n;
        const gone = { questions: n("questions"), mocks: n("mocks"), packs: n("question_banks") };
        // history first (it points at the questions), then content, children before parents
        sql.run("DELETE FROM question_answers");
        sql.run("DELETE FROM mock_attempts");
        sql.run("DELETE FROM tasks WHERE id IN (SELECT task_id FROM practice_sets)");
        sql.run("DELETE FROM items WHERE app_id = 'exam' AND kind = 'mock'");
        sql.run("DELETE FROM questions");
        sql.run("DELETE FROM files WHERE hash NOT IN (SELECT hash FROM item_files)");
        sql.run("DELETE FROM topic_ratings");
        sql.run("DELETE FROM topics");
        sql.run("DELETE FROM subjects");
        sql.run("DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM item_tags)");
        sql.run("DELETE FROM items WHERE app_id = 'exam' AND kind = 'bank'");
        return gone;
      },
    ),
  ),

  /** Empties one bank of the Questions tab (its "Empty" button): every question in it is removed like a single
   *  Delete (deleted, or retired when answers, mock attempts or ticked plan days refer to it, so your stats and
   *  mock results stay). Emptying Mock also removes every mock test. Packs left with nothing are deleted, so their
   *  files can be imported again. Returns how many questions and mocks went. Bookmarked is a view across the
   *  other banks, so emptying it only takes the bookmarks (and their notes) off; every question stays. */
  "manage.emptyBank": guarded(
    "emptying a question bank",
    write(
      [
        "questions",
        "question_suspensions",
        "question_bookmarks",
        "mocks",
        "items",
        "mock_items",
        "tasks",
        "practice_sets",
        "practice_set_questions",
        "question_banks",
      ],
      (sql, p: { bank: QuestionBank }) => {
        if (!QUESTION_BANKS.includes(p.bank)) throw new Error(`manage.emptyBank: can't empty "${p.bank}"`);
        if (p.bank === "bookmarked") {
          const n = sql.all<{ n: number }>(
            `SELECT count(*) AS n FROM v_questions q WHERE q.retired_at IS NULL AND ${BANK_SQL.bookmarked}`,
          )[0].n;
          sql.run("DELETE FROM question_bookmarks");
          return { questions: n, mocks: 0 };
        }
        const now = Date.now();
        // listed first: removing a mock already takes its own questions with it
        const qs = sql.all<{ id: string }>(
          `SELECT q.id FROM v_questions q WHERE q.retired_at IS NULL AND ${BANK_SQL[p.bank]} LIMIT 100000`,
        );
        let mocks = 0;
        if (p.bank === "mock")
          for (const m of sql.all<{ id: string }>("SELECT id FROM v_mocks WHERE retired_at IS NULL LIMIT 1000")) {
            removeMock(sql, m.id, now);
            mocks++;
          }
        for (const q of qs) removeQuestion(sql, q.id, now); // a no-op for one already gone
        sql.run(
          `DELETE FROM items WHERE app_id = 'exam' AND kind = 'bank'
           AND NOT EXISTS (SELECT 1 FROM questions q WHERE q.bank_id = items.id AND q.retired_at IS NULL)
           AND NOT EXISTS (SELECT 1 FROM v_mocks m WHERE m.bank_id = items.id AND m.retired_at IS NULL)`,
        );
        return { questions: qs.length, mocks };
      },
    ),
    { changed: (r) => r.questions + r.mocks > 0 },
  ),

  /** Removes a pack: its questions and mocks (each deleted, or retired when history needs it), then the pack
   *  itself, so the same file can be imported again. Your answers and attempts stay. */
  "manage.removePack": guarded(
    "removing a pack",
    write(
      [
        "question_banks",
        "items",
        "questions",
        "question_suspensions",
        "question_bookmarks",
        "mocks",
        "mock_items",
        "tasks",
        "practice_sets",
        "practice_set_questions",
      ],
      (sql, p: { id: string }) => {
        const now = Date.now();
        const mocks = sql.all<{ id: string }>(
          "SELECT id FROM v_mocks WHERE bank_id = ? AND retired_at IS NULL LIMIT 200",
          [p.id],
        );
        // listed first, so the count includes the questions removing its mocks already takes with them
        const qs = sql.all<{ id: string }>(
          `SELECT id FROM v_questions WHERE bank_id = ? AND retired_at IS NULL LIMIT ${BANK_CAP}`,
          [p.id],
        );
        for (const m of mocks) removeMock(sql, m.id, now);
        for (const q of qs) removeQuestion(sql, q.id, now); // a no-op for one already gone
        sql.run("DELETE FROM items WHERE id = ?", [p.id]);
        return { questions: qs.length, mocks: mocks.length };
      },
    ),
  ),

  /** One pack (or the whole bank, packId null) as an "orbit-questions" file that imports again (lib/manage.ts
   *  exportFile). */
  "manage.export": read(
    [
      "question_banks",
      "items",
      "subjects",
      "topics",
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "question_mcq",
      "question_msq",
      "question_nat",
      "question_str",
      "question_code",
      "question_tags",
      "tags",
      "mocks",
      "mock_sections",
      "mock_items",
      "files",
    ],
    (sql, p: { packId: string | null }) => {
      const pack = p.packId ? sql.get<{ name: string }>("SELECT name FROM v_banks WHERE id = ?", [p.packId]) : null;
      if (p.packId && !pack) return null;
      const { where, params } = exportWhere(p.packId);
      const rows = sql.all<QuestionRow & { subject: string; topic: string }>(
        `SELECT q.*, s.name AS subject, t.name AS topic
         FROM v_questions q JOIN topics t ON t.id = q.topic_id JOIN subjects s ON s.id = t.subject_id
         WHERE ${where} ORDER BY s.position, s.name, t.position, t.name, q.created_at, q.seq LIMIT ${BANK_CAP}`,
        params,
      );
      const details = new Map<string, QuestionDetail>();
      for (const type of QUESTION_TYPES) {
        const table = DETAIL_TABLE[type];
        for (const d of sql.all<{ question_id: string }>(
          `SELECT d.* FROM ${table} d JOIN v_questions q ON q.id = d.question_id WHERE ${where} LIMIT ${BANK_CAP}`,
          params,
        ))
          details.set(d.question_id, decode<QuestionDetail>(table, d));
      }
      const tags = new Map<string, string[]>();
      for (const t of sql.all<{ question_id: string; name: string }>(
        `SELECT qt.question_id, g.name FROM question_tags qt JOIN tags g ON g.id = qt.tag_id
         JOIN v_questions q ON q.id = qt.question_id WHERE ${where} ORDER BY g.name LIMIT ${BANK_CAP * 8}`,
        params,
      ))
        tags.set(t.question_id, [...(tags.get(t.question_id) ?? []), t.name]);
      const questions: ExportQuestion[] = rows
        .filter((r) => details.has(r.id))
        .map((r) => ({
          id: r.id,
          subject: r.subject,
          topic: r.topic,
          question: r,
          detail: details.get(r.id)!,
          tags: tags.get(r.id) ?? [],
        }));
      // the pictures those questions use, read from their texts so it never depends on usage rows
      const hashes = imageHashes(
        questions.flatMap(({ question: q, detail: d }) => [
          q.stem,
          q.explanation,
          ...("options" in d ? d.options : []),
        ]),
      );
      const images: ExportImage[] = [];
      for (const hash of hashes) {
        const im = sql.get<{ mime: string; width: number | null; height: number | null; bytes: Uint8Array }>(
          "SELECT mime, width, height, bytes FROM files WHERE hash = ?",
          [hash],
        );
        if (im) images.push({ hash, mime: im.mime, width: im.width, height: im.height, data: b64encode(im.bytes) });
      }

      const mockRows = sql.all<{
        id: string;
        name: string;
        instructions: string | null;
        minutes: number;
        full_screen: number;
      }>(
        `SELECT id, name, instructions, minutes, full_screen FROM v_mocks
         WHERE retired_at IS NULL ${p.packId ? "AND bank_id = ?" : ""} ORDER BY position, created_at, id LIMIT 200`,
        p.packId ? [p.packId] : [],
      );
      const mocks: ExportMock[] = mockRows.map((m) => ({
        name: m.name,
        instructions: m.instructions,
        minutes: m.minutes,
        full_screen: m.full_screen === 1,
        sections: sql
          .all<{
            id: string;
            name: string;
            minutes: number | null;
          }>("SELECT id, name, minutes FROM mock_sections WHERE mock_id = ? ORDER BY position, id LIMIT 50", [m.id])
          .map((s) => ({
            name: s.name,
            minutes: s.minutes,
            questions: sql
              .all<{
                question_id: string;
              }>("SELECT question_id FROM mock_items WHERE section_id = ? ORDER BY position LIMIT 1000", [s.id])
              .map((x) => x.question_id),
          })),
      }));
      return {
        file: exportFile(pack?.name ?? "Orbit question bank", questions, mocks, images),
        questions: questions.length,
        mocks: mocks.length,
        images: images.length,
      };
    },
  ),
};
