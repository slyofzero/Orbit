// Bookmarked questions (docs/STATS.md §7): a mark you set yourself on any question, with an optional note on why.
// It changes nothing else: counts, stats, the plan and mocks ignore it. Stored on the question
// (`questions.bookmarked_at`, `bookmark_note`); written by `bookmark.save` / `bookmark.remove`, listed by
// `bookmark.list` (the Practice page's Bookmarks tab) and practised at /practice/session?bookmarks=1.
// Pure rules only: no clock and no database.

import type { AnswerOutcome, Difficulty, QuestionPool, QuestionType } from "@/types/tables";

/** The longest note, in characters (the column's CHECK says the same). */
export const BOOKMARK_NOTE_MAX = 1000;

/** The note as it is stored: spaces at the ends trimmed, and null when nothing is left. */
export function cleanNote(raw: string | null | undefined): string | null {
  const t = (raw ?? "").trim();
  return t ? t : null;
}

/** What is wrong with a note, or null when it can be saved. */
export function noteError(raw: string | null | undefined): string | null {
  const n = cleanNote(raw)?.length ?? 0;
  return n > BOOKMARK_NOTE_MAX ? `Keep the note under ${BOOKMARK_NOTE_MAX} characters (it has ${n}).` : null;
}

/** One bookmarked question in the Bookmarks tab (`bookmark.list`), newest bookmark first. */
export interface BookmarkItem {
  id: string;
  type: QuestionType;
  difficulty: Difficulty;
  pool: QuestionPool;
  stem: string; // the first 600 characters
  topic_name: string;
  subject_name: string;
  note: string | null;
  bookmarked_at: number;
  latest: Exclude<AnswerOutcome, "skipped"> | null; // the latest right or wrong answer, mocks included
  suspended: boolean;
}

/** Does a bookmark pass the search box? It looks in the text, the note, the topic and the subject (case ignored). */
export function bookmarkMatches(
  b: Pick<BookmarkItem, "stem" | "note" | "topic_name" | "subject_name">,
  search: string,
): boolean {
  const n = search.trim().toLowerCase();
  if (!n) return true;
  return [b.stem, b.note ?? "", b.topic_name, b.subject_name].some((s) => s.toLowerCase().includes(n));
}

/** The bookmarks sitting: on that question (a row of the Bookmarks tab), or from the start (Practise all). */
export const bookmarkHref = (id?: string) => `/practice/session?bookmarks=1${id ? `&q=${encodeURIComponent(id)}` : ""}`;
