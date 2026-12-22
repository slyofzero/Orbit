// Bookmarked questions (lib/bookmarks.ts, docs/STATS.md §7). Named queries (docs/STORAGE.md §2); how to write one:
// lib/db/queries/index.ts. A bookmark is a row of `question_bookmarks`; the view v_questions has it, so every screen that
// loads a question with `q.*` gets its bookmark and note for free.

import { dropBookmark, setBookmark } from "@/lib/db/queries/rows";
import { read, write } from "@/lib/db/queries/core";
import { SITTING_MAX, load } from "@/lib/db/queries/question";
import { cleanNote, noteError, type BookmarkItem } from "@/lib/bookmarks";
import type { TopicQuestions } from "@/lib/questions";

type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });
const GONE = "This question is gone (it was deleted, maybe in another tab).";

/** The most rows the Bookmarks tab lists. */
export const BOOKMARK_LIST_MAX = 2000;

export const bookmarkQueries = {
  /** The Bookmarks tab: every bookmarked question that isn't deleted, newest bookmark first, any type and bank
   *  (mock-only ones too: you may bookmark one while reviewing a mock). Suspended ones are listed, dimmed. */
  "bookmark.list": read(
    ["questions", "question_suspensions", "question_bookmarks", "topics", "subjects", "question_answers"],
    (sql): BookmarkItem[] =>
      sql
        .all<Omit<BookmarkItem, "suspended"> & { suspended: number }>(
          `SELECT q.id, q.type, q.difficulty, q.pool, substr(q.stem, 1, 600) AS stem, t.name AS topic_name,
                  s.name AS subject_name, q.bookmark_note AS note, q.bookmarked_at,
                  q.suspended_at IS NOT NULL AS suspended,
                  (SELECT outcome FROM question_answers WHERE question_id = q.id AND outcome <> 'skipped'
                   ORDER BY recorded_at DESC, rowid DESC LIMIT 1) AS latest
           FROM v_questions q JOIN topics t ON t.id = q.topic_id JOIN subjects s ON s.id = t.subject_id
           WHERE q.bookmarked_at IS NOT NULL AND q.retired_at IS NULL
           ORDER BY q.bookmarked_at DESC, q.id LIMIT ${BOOKMARK_LIST_MAX}`,
        )
        .map((r) => ({ ...r, suspended: r.suspended === 1 })),
  ),

  /** The bookmarks sitting (/practice/session?bookmarks=1): every bookmarked question, any type, newest bookmark
   *  first. `keep` = the ids the sitting started with: they stay in it, in that order, even once unbookmarked, so
   *  removing a bookmark mid-sitting doesn't pull the question from under you. Answers count as practice ones. */
  "bookmark.sitting": read(
    [
      "questions",
      "question_suspensions",
      "question_bookmarks",
      "question_mcq",
      "question_msq",
      "question_nat",
      "question_str",
      "question_code",
      "question_answers",
    ],
    (sql, p: { keep: string[] }): TopicQuestions => {
      const keep = p.keep.slice(0, SITTING_MAX);
      const inKeep = keep.length ? ` OR q.id IN (${keep.map(() => "?").join(",")})` : "";
      const items = load(
        sql,
        `(q.bookmarked_at IS NOT NULL${inKeep}) AND q.retired_at IS NULL`,
        keep,
        "ORDER BY q.bookmarked_at DESC, q.id",
      );
      const rank = new Map(keep.map((id, i) => [id, i]));
      const at = (id: string) => rank.get(id) ?? keep.length; // ones bookmarked since come after, newest first
      const sorted = items
        .map((x, i) => ({ x, i }))
        .sort((a, b) => at(a.x.question.id) - at(b.x.question.id) || a.i - b.i)
        .map((r) => r.x);
      const n = sorted.length;
      return {
        topic: { id: "bookmarks", name: "Bookmarks", subject_name: `${n} question${n === 1 ? "" : "s"}` },
        items: sorted,
      };
    },
  ),

  /** Bookmarks a question, or changes the note of one already bookmarked (it keeps its place in the list). An empty
   *  note is stored as none. */
  "bookmark.save": write(["question_bookmarks"], (sql, p: { id: string; note: string | null }): { ok: true } | Fail => {
    const bad = noteError(p.note);
    if (bad) return fail(bad);
    if (!sql.get("SELECT 1 FROM questions WHERE id = ? AND retired_at IS NULL", [p.id])) return fail(GONE);
    setBookmark(sql, p.id, cleanNote(p.note), Date.now());
    return { ok: true };
  }),

  /** Takes the bookmark off, with its note. Nothing else about the question changes. */
  "bookmark.remove": write(["question_bookmarks"], (sql, p: { id: string }): { ok: true } | Fail => {
    dropBookmark(sql, p.id);
    return { ok: true };
  }),
};
