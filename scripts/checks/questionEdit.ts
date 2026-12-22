// check.ts section: editing practice questions with JSON (lib/questionEdit.ts, lib/prompts/questionEditPrompt.ts,
// lib/db/queries/questionEdit.ts). Run: bun run check
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readQuestionEdit } from "@/lib/questionEdit";
import { QUESTION_EDIT_EXAMPLE, questionEditPrompt, questionEditPromptFor } from "@/lib/prompts/questionEditPrompt";
import { QUERIES, type QueryDef, type ResultOf } from "@/lib/db/queries";
import { transaction } from "@/lib/db/sql";
import { ok, freshDb, bunSql, count } from "@/scripts/checks/helpers";

const pack = readFileSync(join(import.meta.dir, "..", "..", "samples", "questions", "sample-full-pack.json"), "utf8");

// ---------------------------------------------------------------------------
console.log("question edit file (lib/questionEdit.ts)");
{
  const good = readQuestionEdit(
    JSON.stringify({ format: "orbit-question-edit", version: 1, questions: [{ id: "q_1", text: "New $x$" }] }),
  );
  ok(good.file && good.errors.length === 0, "read: a small edit passes");
  ok(
    good.file?.questions[0].fields.text === "New $x$" && !("id" in good.file.questions[0].fields),
    "read: fields kept, id apart",
  );
  ok(
    readQuestionEdit("```json\n" + JSON.stringify({ questions: [{ id: "a", text: "x" }] }) + "\n```").file !== null,
    "read: fences and a missing format are fine",
  );
  ok(readQuestionEdit([{ id: "a", text: "x" }]).file !== null, "read: a bare list of edits is fine");
  ok(readQuestionEdit("{ nope").errors[0].startsWith("This isn't valid JSON"), "read: bad JSON is refused");
  ok(
    readQuestionEdit({ format: "orbit-questions", questions: [] }).errors[0].includes("question pack"),
    "read: a question pack is pointed to Upload",
  );
  ok(
    readQuestionEdit({ format: "orbit-mock-edit", mocks: [] }).errors[0].includes("mock test edit"),
    "read: a mock edit is pointed to Mock tests",
  );
  ok(readQuestionEdit({ questions: [] }).errors[0].startsWith('"questions" must list'), "read: questions are required");
  const added = readQuestionEdit({
    questions: [
      { id: "a", text: "x" },
      { subject: "S", topic: "T", text: "y" },
    ],
  });
  ok(
    added.file?.added.length === 1 && added.file.added[0].index === 1 && added.file.added[0].fields.pool === "practice",
    "read: a question with no id is new and joins practice",
  );
  ok(
    readQuestionEdit({ questions: [{ text: "x", pool: "mock" }] }).errors[0].includes("Mock tests"),
    "read: a new question can't go to mocks here",
  );
  ok(
    readQuestionEdit({ questions: [{ text: "x", bookmarked: true }] }).errors[0].includes("can't be"),
    "read: a new question takes no status fields",
  );
  ok(readQuestionEdit({ questions: [{ id: 5 }] }).errors[0].includes('"id"'), "read: an id must be text");
  const del = readQuestionEdit({
    questions: [
      { id: "a", delete: true },
      { id: "b", delete: false, text: "x" },
    ],
  });
  ok(
    del.file?.deleted.length === 1 && del.file.deleted[0].id === "a" && del.file.questions[0].id === "b",
    "read: delete true deletes, delete false is an ordinary edit",
  );
  ok(
    readQuestionEdit({ questions: [{ id: "a", delete: true, text: "x" }] }).errors[0].includes("no other fields"),
    "read: a deleted question takes no other fields",
  );
  ok(readQuestionEdit({ questions: [{ delete: true }] }).errors[0].includes('"id"'), "read: delete needs an id");
  ok(
    readQuestionEdit({ questions: [{ id: "q", anwser: "A" }] }).errors[0].includes('"anwser"'),
    "read: typos are caught",
  );
  ok(
    readQuestionEdit({ questions: [{ id: "q" }, { id: "q" }] }).errors[0].includes("listed twice"),
    "read: a question listed twice is refused",
  );
  ok(readQuestionEdit({ questions: [{ id: "q" }], mocks: [] }).errors[0].includes('"mocks"'), "read: no mocks here");
  const st = readQuestionEdit({
    questions: [
      { id: "a", suspended: "Out of syllabus" },
      { id: "b", suspended: null, bookmarked: true, bookmark_note: "  why  " },
      { id: "c", suspended: "duplicate", duplicate_of: "a" },
    ],
  });
  ok(
    st.file?.questions[0].status.suspended === "out_of_syllabus" &&
      st.file.questions[1].status.suspended === null &&
      st.file.questions[1].status.note === "why" &&
      st.file.questions[2].status.of === "a" &&
      !("suspended" in st.file.questions[0].fields) &&
      !("bookmark_note" in st.file.questions[1].fields),
    "read: suspension (value or label) and bookmark kept apart from the content",
  );
  ok(
    readQuestionEdit({ questions: [{ id: "a", suspended: "boring" }] }).errors[0].includes('"out_of_syllabus"'),
    "read: an unknown reason lists the real ones",
  );
  ok(
    readQuestionEdit({ questions: [{ id: "a", bookmarked: false, bookmark_note: "x" }] }).errors[0].includes("false"),
    "read: a note on an unbookmarked question is refused",
  );
  ok(
    readQuestionEdit({ questions: [{ id: "a", suspended: "wrong", duplicate_of: "b" }] }).errors[0].includes(
      "duplicate",
    ),
    "read: duplicate_of goes only with duplicate",
  );
  ok(
    readQuestionEdit({ questions: [{ id: "a", suspended: "duplicate", duplicate_of: "a" }] }).errors[0].includes(
      "itself",
    ),
    "read: a question can't repeat itself",
  );
}

// ---------------------------------------------------------------------------
console.log("question edit prompt (lib/prompts/questionEditPrompt.ts)");
{
  ok(readQuestionEdit(QUESTION_EDIT_EXAMPLE).file !== null, "prompt: its example reply passes the reader");
  const text = questionEditPrompt('{ "x": 1 }');
  ok(text.includes('{ "x": 1 }') && text.includes("orbit-question-edit"), "prompt: carries the file inline");
  ok(questionEditPrompt(null).includes("attached"), "prompt: asks for the file to be attached when too long");
  ok(!/\bGATE\b/.test(text), "prompt: names no exam");
  ok(!/open orbit|localhost|\.json file on/i.test(text), "prompt: never sends the AI to Orbit or a local file");
  ok(questionEditPromptFor("x".repeat(200_000)).attached, "prompt: a huge file is attached, not pasted");
}

// ---------------------------------------------------------------------------
console.log("question edit queries (lib/db/queries/questionEdit.ts)");
{
  const d = freshDb();
  const s = bunSql(d);
  const q = <N extends keyof typeof QUERIES>(name: N, params?: unknown) =>
    transaction(s, () => (QUERIES[name] as unknown as QueryDef<unknown, ResultOf<N>>).run(s, params));
  ok(
    (q("pack.import", { text: pack, fileName: "p.json", fileHash: "h" }) as { ok: boolean }).ok,
    "setup: the sample pack imports",
  );
  const topics = q("questionEdit.topics", { bank: "practice" }) as { id: string; questions: number }[];
  const practice = count(
    d,
    "SELECT count(*) AS n FROM v_questions WHERE retired_at IS NULL AND suspended_at IS NULL AND pool = 'practice' AND type <> 'code'",
  );
  ok(
    topics.length > 0 && topics.reduce((a, t) => a + t.questions, 0) === practice,
    "topics: every practice question counted once",
  );
  type Ex = { file: { questions: Record<string, unknown>[] }; total: number };
  const ex = q("questionEdit.export", { bank: "practice", topicIds: topics.map((t) => t.id) }) as Ex;
  ok(
    ex.total === practice && ex.file.questions.length === practice,
    "export: every practice question of the ticked topics",
  );
  ok(
    ex.file.questions.every((r) => typeof r.id === "string" && !("pool" in r)),
    "export: ids kept, pool left out",
  );
  ok(
    (q("questionEdit.export", { bank: "practice", topicIds: [] }) as Ex).file.questions.length === 0,
    "export: no topics, no questions",
  );
  ok(
    (q("questionEdit.export", { bank: "programming", topicIds: topics.map((t) => t.id) }) as Ex).file.questions.every(
      (r) => r.type === "code",
    ),
    "export: Programming holds only code questions",
  );

  type Chk = {
    ok: boolean;
    errors?: string[];
    warnings: string[];
    summary?: {
      nothing: boolean;
      editedTotal: number;
      unchanged: number;
      edited: { fields: string[] }[];
      merged: { keep: string; drop: string }[];
      added: number;
      addedList: { where: string; label: string }[];
    };
  };
  const check = (f: unknown) => q("questionEdit.check", { text: JSON.stringify(f) }) as Chk;
  const apply = (f: unknown) =>
    q("questionEdit.apply", { text: JSON.stringify(f) }) as {
      ok: boolean;
      errors?: string[];
      edited?: number;
      added?: number;
    };

  const same = check(ex.file);
  ok(
    same.ok && same.summary!.nothing && same.summary!.unchanged === practice,
    "check: the export unchanged changes nothing",
  );

  const first = ex.file.questions[0];
  const id = first.id as string;
  const edit = { format: "orbit-question-edit", questions: [{ id, text: "A **new** stem $x^2$" }] };
  const c1 = check(edit);
  ok(
    c1.ok && c1.summary!.editedTotal === 1 && c1.summary!.edited[0].fields.join() === "text",
    "check: one text change",
  );
  const hashBefore = (d.query("SELECT content_hash AS h FROM v_questions WHERE id = ?").get(id) as { h: string }).h;
  const a1 = apply(edit);
  const row = d.query("SELECT stem, content_hash AS h, pool FROM v_questions WHERE id = ?").get(id) as {
    stem: string;
    h: string;
    pool: string;
  };
  ok(
    a1.ok && a1.edited === 1 && row.stem === "A **new** stem $x^2$" && row.h !== hashBefore && row.pool === "practice",
    "apply: same id and pool, new text and hash",
  );
  ok(!apply(edit).ok, "apply: the same file again changes nothing and is refused");

  // refusals
  ok(!check({ questions: [{ id: "q_nope", text: "x" }] }).ok, "check: an unknown id is refused");
  ok(
    check({ questions: [{ id, type: first.type === "nat" ? "mcq" : "nat" }] }).errors![0].includes("keeps its type"),
    "check: a type change is refused",
  );
  ok(check({ questions: [{ id, pool: "mock" }] }).errors![0].includes('"pool"'), "check: a pool change is refused");
  ok(!check({ questions: [{ id, marks: -1 }] }).ok, "check: the importer's own checks run (bad marks)");

  // new questions join the practice bank
  const total = () => count(d, "SELECT count(*) AS n FROM v_questions WHERE retired_at IS NULL");
  const fresh = {
    subject: String(first.subject),
    topic: "A brand new topic",
    type: "nat",
    difficulty: "easy",
    marks: 1,
    text: "What is $0.25 \\times 8$ in this check?",
    answer: 2,
  };
  const cAdd = check({ questions: [{ id, marks: 2 }, fresh] });
  ok(
    cAdd.ok &&
      cAdd.summary!.added === 1 &&
      cAdd.summary!.addedList[0].where === "questions[1]" &&
      cAdd.summary!.addedList[0].label.includes("A brand new topic"),
    "check: a new question is listed as added",
  );
  const badNew = check({
    questions: [
      { id, marks: 2 },
      { ...fresh, answer: undefined },
    ],
  });
  ok(
    !badNew.ok && badNew.errors!.some((e) => e.startsWith("questions[1] (new)")),
    "check: a new question's errors point at its place in the file",
  );
  const before = total();
  const aAdd = apply({ questions: [fresh] });
  const newRow = d
    .query(
      "SELECT q.pool, q.bank_id, t.name AS topic FROM v_questions q JOIN topics t ON t.id = q.topic_id WHERE q.stem = ?",
    )
    .get(fresh.text) as { pool: string; bank_id: string | null; topic: string } | null;
  ok(
    aAdd.ok &&
      aAdd.added === 1 &&
      total() === before + 1 &&
      newRow?.pool === "practice" &&
      newRow.topic === fresh.topic,
    "apply: a new question is added to practice, in its (new) topic",
  );
  const again = check({ questions: [fresh] });
  ok(
    again.ok && again.summary!.nothing && again.warnings.some((w) => w.includes("already in your bank")),
    "check: a question the bank already holds isn't added twice",
  );
  // deleting
  const addedId = (d.query("SELECT id FROM v_questions WHERE stem = ?").get(fresh.text) as { id: string }).id;
  const cDel = check({ questions: [{ id: addedId, delete: true }] });
  ok(
    cDel.ok && !cDel.summary!.nothing && cDel.warnings.some((w) => w.includes("deleted")),
    "check: a delete is previewed with a warning",
  );
  ok(!check({ questions: [{ id: "q_nope", delete: true }] }).ok, "check: deleting an unknown id is refused");
  ok(
    check({
      questions: [
        { id: addedId, delete: true },
        { id, suspended: "duplicate", duplicate_of: addedId },
      ],
    }).errors![0].includes("deleted by this same file"),
    "check: a repeat can't point at a question the file deletes",
  );
  const aDel = apply({ questions: [{ id: addedId, delete: true }] }) as { ok: boolean; deleted?: number };
  ok(
    aDel.ok && aDel.deleted === 1 && !d.query("SELECT 1 FROM v_questions WHERE id = ?").get(addedId),
    "apply: a question with no history is deleted",
  );
  const twice = check({
    questions: [
      { ...fresh, text: "Twice $y$" },
      { ...fresh, text: "Twice $y$" },
    ],
  });
  ok(twice.ok && twice.summary!.added === 1, "check: the same new question twice is added once");

  // options moved without a new answer
  const mcq = ex.file.questions.find((r) => r.type === "mcq" && Array.isArray(r.options))!;
  const opts = mcq.options as string[];
  const ansIdx = (mcq.answer as string).charCodeAt(0) - 65;
  const swapped = [...opts];
  const other = ansIdx === 0 ? 1 : 0;
  [swapped[ansIdx], swapped[other]] = [swapped[other], swapped[ansIdx]];
  ok(
    check({ questions: [{ id: mcq.id, options: swapped }] }).errors![0].includes('Give "answer"'),
    "check: options reordered without an answer are refused",
  );
  ok(
    check({ questions: [{ id: mcq.id, options: swapped, answer: String.fromCharCode(65 + other) }] }).ok,
    "check: the same with the new answer passes",
  );

  // two questions made the same merge into one
  const twin = ex.file.questions.find((r) => r.id !== id && r.id !== mcq.id && r.type === first.type)!;
  const c2 = check({ questions: [{ ...twin, id }] });
  ok(
    c2.ok && c2.summary!.merged.length === 1 && c2.summary!.merged[0].keep === twin.id,
    "check: a change that makes a question equal another merges into that one",
  );
  const a2 = apply({ questions: [{ ...twin, id }] });
  ok(
    a2.ok && count(d, `SELECT count(*) AS n FROM v_questions WHERE id = '${id}' AND retired_at IS NULL`) === 0,
    "apply: the merged copy goes",
  );

  // suspension and bookmarks
  const [p1, p2, p3] = (q("questionEdit.export", { bank: "practice", topicIds: topics.map((t) => t.id) }) as Ex).file
    .questions;
  const p1id = p1.id as string;
  const p2id = p2.id as string;
  const p3id = p3.id as string;
  ok(
    check({ questions: [{ id: p1id, suspended: "duplicate" }] }).errors![0].includes("duplicate_of"),
    "check: a new repeat needs duplicate_of",
  );
  ok(
    check({ questions: [{ id: p1id, suspended: "duplicate", duplicate_of: "q_nope" }] }).errors![0].includes("q_nope"),
    "check: duplicate_of must be in the bank",
  );
  const sb = apply({
    questions: [
      { id: p1id, suspended: "duplicate", duplicate_of: p2id },
      { id: p2id, bookmarked: true, bookmark_note: "Check the sign" },
    ],
  }) as { ok: boolean; suspended?: number; bookmarked?: number };
  const r1 = d.query("SELECT suspend_reason AS r, suspend_of AS o FROM v_questions WHERE id = ?").get(p1id) as {
    r: string;
    o: string;
  };
  const r2 = d.query("SELECT bookmarked_at AS b, bookmark_note AS n FROM v_questions WHERE id = ?").get(p2id) as {
    b: number | null;
    n: string;
  };
  ok(
    sb.ok &&
      sb.suspended === 1 &&
      sb.bookmarked === 1 &&
      r1.r === "duplicate" &&
      r1.o === p2id &&
      r2.b !== null &&
      r2.n === "Check the sign",
    "apply: suspends as a repeat of another question, bookmarks with a note",
  );
  ok(
    (q("questionEdit.export", { bank: "bookmarked", topicIds: topics.map((t) => t.id) }) as Ex).file.questions.some(
      (r) => r.id === p2id && r.bookmarked === true && r.bookmark_note === "Check the sign",
    ),
    "export: the Bookmarked bank carries bookmark and note",
  );
  const susp = (q("questionEdit.export", { bank: "suspended", topicIds: topics.map((t) => t.id) }) as Ex).file
    .questions;
  ok(
    susp.some((r) => r.id === p1id && r.suspended === "duplicate" && r.duplicate_of === p2id),
    "export: the Suspended bank carries reason and duplicate_of",
  );
  const sameSusp = check({ questions: susp });
  ok(sameSusp.ok && sameSusp.summary!.nothing, "check: the suspended export unchanged changes nothing");
  // a repeat suspended before Orbit asked which question: stays fine without one, and can get one later
  d.query("INSERT INTO question_suspensions (question_id, reason, suspended_at) VALUES (?, 'duplicate', 1)").run(p3id);
  ok(
    check({ questions: [{ id: p3id, text: "Old repeat, reworded $y$" }] }).ok,
    "check: an old repeat with no original is fine",
  );
  ok(apply({ questions: [{ id: p3id, duplicate_of: p2id }] }).ok, "apply: an old repeat gets its original later");
  ok(
    (d.query("SELECT suspend_of AS o FROM v_questions WHERE id = ?").get(p3id) as { o: string }).o === p2id,
    "apply: duplicate_of saved",
  );
  const back = apply({
    questions: [
      { id: p1id, suspended: null },
      { id: p2id, bookmarked: false },
    ],
  }) as { ok: boolean; restored?: number; unbookmarked?: number };
  const b1 = d.query("SELECT suspended_at AS s, suspend_of AS o FROM v_questions WHERE id = ?").get(p1id) as {
    s: number | null;
    o: string | null;
  };
  ok(
    back.ok && back.restored === 1 && back.unbookmarked === 1 && b1.s === null && b1.o === null,
    "apply: brought back (original cleared), bookmark removed",
  );

  // the Suspend dialog's query asks for the original too
  const sq = (p: unknown) => q("manage.suspendQuestion", p) as { ok: boolean; error?: string };
  ok(!sq({ id: p1id, reason: "duplicate" }).ok, "manage.suspendQuestion: a repeat needs the original's id");
  ok(!sq({ id: p1id, reason: "duplicate", of: p1id }).ok, "manage.suspendQuestion: not itself");
  ok(sq({ id: p1id, reason: "duplicate", of: p2id }).ok, "manage.suspendQuestion: with the original it works");
  ok(sq({ id: p1id, reason: "wrong" }).ok, "manage.suspendQuestion: another reason needs no id");
  ok(
    (d.query("SELECT suspend_of AS o FROM v_questions WHERE id = ?").get(p1id) as { o: string | null }).o === null,
    "manage.suspendQuestion: changing the reason clears the original",
  );
  ok(
    (q("manage.overview") as { counts: { bookmarked: number } }).counts.bookmarked ===
      count(d, "SELECT count(*) AS n FROM v_questions WHERE bookmarked_at IS NOT NULL AND retired_at IS NULL"),
    "manage.overview: counts the Bookmarked tab",
  );
}
