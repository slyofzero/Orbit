// check.ts section: bookmarked questions (lib/bookmarks.ts, docs/STATS.md §7). Run: bun run check
import { QUERIES } from "@/lib/db/queries";
import { BOOKMARK_NOTE_MAX, bookmarkHref, bookmarkMatches, cleanNote, noteError } from "@/lib/bookmarks";
import { bunSql, count, freshDb, ok, refuses, run, seed } from "@/scripts/checks/helpers";

console.log("bookmarks");
{
  ok(
    cleanNote("  why  ") === "why" && cleanNote("   ") === null && cleanNote(null) === null,
    "a note is trimmed; blank is none",
  );
  ok(
    noteError("x".repeat(BOOKMARK_NOTE_MAX)) === null &&
      noteError(` ${"x".repeat(BOOKMARK_NOTE_MAX)} `) === null &&
      noteError("x".repeat(BOOKMARK_NOTE_MAX + 1)) !== null,
    `a note may be up to ${BOOKMARK_NOTE_MAX} characters (spaces at the ends don't count)`,
  );
  const b = { stem: "Every Binary Heap is a CBT", note: "MSQ trap", topic_name: "Heaps", subject_name: "DSA" };
  ok(
    bookmarkMatches(b, "") &&
      bookmarkMatches(b, " binary ") &&
      bookmarkMatches(b, "trap") &&
      bookmarkMatches(b, "heaps") &&
      bookmarkMatches(b, "dsa") &&
      !bookmarkMatches(b, "graph") &&
      !bookmarkMatches({ ...b, note: null }, "trap"),
    "search looks in the text, the note, the topic and the subject",
  );
  ok(
    bookmarkHref() === "/practice/session?bookmarks=1" &&
      bookmarkHref("q 1") === "/practice/session?bookmarks=1&q=q%201",
    "a row opens the bookmarks sitting on its question; Practise all from the start",
  );

  const d = freshDb();
  const s = bunSql(d);
  seed(d, 5);
  ok(
    refuses(d, "INSERT INTO question_bookmarks (question_id, note) VALUES ('q_0', 'why')") &&
      refuses(d, "INSERT INTO question_bookmarks (question_id, note, bookmarked_at) VALUES ('q_0', '', 1)"),
    "the schema refuses a note without a bookmark, and an empty note",
  );

  const save = (id: string, note: string | null) => QUERIES["bookmark.save"].run(s, { id, note });
  const row = (id: string) =>
    d.query("SELECT bookmarked_at AS at, bookmark_note AS note FROM v_questions WHERE id = ?").get(id) as {
      at: number | null;
      note: string | null;
    };
  ok(save("q_1", "  tricky  ").ok && row("q_1").at !== null && row("q_1").note === "tricky", "bookmark with a note");
  run(d, "UPDATE question_bookmarks SET bookmarked_at = 5 WHERE question_id = 'q_1'");
  ok(
    save("q_1", "   ").ok && row("q_1").at === 5 && row("q_1").note === null,
    "saving again changes the note and keeps when it was bookmarked; a blank note is none",
  );
  const long = save("q_2", "x".repeat(BOOKMARK_NOTE_MAX + 1));
  ok(!long.ok && row("q_2").at === null, "a note that is too long is refused, and nothing is written");
  ok(!save("q_nope", "why").ok, "bookmarking a question that is gone fails");

  run(d, "INSERT INTO question_bookmarks (question_id, bookmarked_at) VALUES ('q_3', 9)");
  run(d, "INSERT INTO question_bookmarks (question_id, note, bookmarked_at) VALUES ('q_4', 'gone', 7)");
  run(d, "UPDATE questions SET retired_at = 1 WHERE id = 'q_4'");
  run(d, "INSERT INTO question_suspensions (question_id, reason, suspended_at) VALUES ('q_3', 'other', 1)");
  const list = QUERIES["bookmark.list"].run(s, undefined as never);
  ok(
    list.map((x) => x.id).join() === "q_3,q_1" && list[0].suspended && !list[1].suspended,
    "the Bookmarks tab lists the newest first, suspended ones too, never deleted ones",
  );
  ok(QUERIES["practice.counts"].run(s, undefined as never).bookmarks === 2, "the tab's count leaves deleted ones out");

  run(d, "INSERT INTO new_answers(question_id, outcome, time_ms, recorded_at) VALUES ('q_1', 'incorrect', 1, 1)");
  ok(QUERIES["bookmark.list"].run(s, undefined as never)[1].latest === "incorrect", "a row says where you are with it");

  const sit = (keep: string[]) =>
    QUERIES["bookmark.sitting"]
      .run(s, { keep })
      .items.map((x) => x.question.id)
      .join();
  ok(sit([]) === "q_3,q_1", "the sitting has every bookmarked question, newest first, the deleted one left out");
  ok(QUERIES["bookmark.remove"].run(s, { id: "q_3" }).ok && row("q_3").at === null, "remove takes the bookmark off");
  save("q_0", null);
  ok(
    sit(["q_3", "q_1"]) === "q_3,q_1,q_0",
    "a bookmark removed mid-sitting keeps its place; one added since comes after",
  );
  ok(sit([]) === "q_0,q_1", "a new sitting leaves the removed one out");
  ok(
    count(d, "SELECT count(*) AS n FROM question_answers") === 1 &&
      count(d, "SELECT count(*) AS n FROM v_questions WHERE suspended_at IS NOT NULL") === 1,
    "bookmarking changes nothing else: no answers, the suspension kept",
  );

  run(d, "UPDATE questions SET retired_at = NULL WHERE id = 'q_4'");
  run(d, "DELETE FROM question_mcq WHERE question_id = 'q_4'");
  run(d, "DELETE FROM questions WHERE id = 'q_4'");
  ok(count(d, "SELECT count(*) AS n FROM v_questions WHERE id = 'q_4'") === 0, "deleting a bookmarked question works");
}
