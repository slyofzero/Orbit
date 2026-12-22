// check.ts section: editing mock tests with JSON (lib/mockEdit.ts, lib/prompts/mockEditPrompt.ts,
// lib/db/queries/mockEdit.ts). Run: bun run check
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { changedFields, duration, mergeQuestion, readMockEdit, relabel, movedAnswers, optionKey } from "@/lib/mockEdit";
import { MOCK_EDIT_EXAMPLE, mockEditPrompt, mockEditPromptFor } from "@/lib/prompts/mockEditPrompt";
import { parseQuestionFile, type FileQuestion } from "@/lib/questionFile";
import { QUERIES, type QueryDef, type ResultOf } from "@/lib/db/queries";
import { transaction } from "@/lib/db/sql";
import { ok, freshDb, bunSql, count } from "@/scripts/checks/helpers";

const pack = readFileSync(join(import.meta.dir, "..", "..", "samples", "questions", "sample-full-pack.json"), "utf8");

// ---------------------------------------------------------------------------
console.log("mock edit file (lib/mockEdit.ts)");
{
  const good = readMockEdit(
    JSON.stringify({
      format: "orbit-mock-edit",
      version: 1,
      mocks: [{ id: "mk_1", minutes: 30 }],
      questions: [{ id: "q_1", text: "New $x$" }],
    }),
  );
  ok(good.file && good.errors.length === 0, "read: a small edit passes");
  ok(
    good.file?.questions[0].fields.text === "New $x$" && !("id" in good.file.questions[0].fields),
    "read: fields kept, id apart",
  );
  ok(
    readMockEdit("```json\n" + JSON.stringify({ mocks: [{ id: "a" }] }) + "\n```").file !== null,
    "read: fences and a missing format are fine",
  );
  ok(readMockEdit("{ nope").errors[0].startsWith("This isn't valid JSON"), "read: bad JSON is refused");
  ok(
    readMockEdit({ format: "orbit-questions", name: "x", questions: [] }).errors[0].includes("question pack"),
    "read: a question pack is pointed to Upload",
  );
  ok(
    readMockEdit({ format: "orbit-mock-edit", mocks: [] }).errors[0].startsWith('"mocks" must list'),
    "read: mocks are required",
  );
  ok(
    readMockEdit({ mocks: [{ name: "New", minutes: 10 }] }).errors[0].includes("new mock test"),
    "read: a new mock needs sections",
  );
  ok(
    readMockEdit({ mocks: [{ id: "a", nmae: "x" }] }).errors[0].includes('"nmae" isn\'t a mock field'),
    "read: typos in a mock are caught",
  );
  ok(
    readMockEdit({ mocks: [{ id: "a" }], questions: [{ id: "q", anwser: "A" }] }).errors[0].includes('"anwser"'),
    "read: typos in a question are caught",
  );
  ok(
    readMockEdit({ mocks: [{ id: "a" }], questions: [{ id: "q" }, { id: "q" }] }).errors[0].includes("edited twice"),
    "read: a question edited twice is refused",
  );
  ok(
    readMockEdit({ mocks: [{ id: "a", sections: [{ name: "S", questions: ["x", "x"] }] }] }).errors[0].includes(
      "once per mock",
    ),
    "read: a question twice in one mock is refused",
  );
  ok(
    readMockEdit({
      mocks: [
        {
          id: "a",
          sections: [
            { name: "S", questions: ["x"] },
            { name: "s", questions: ["y"] },
          ],
        },
      ],
    }).errors[0].includes("two sections"),
    "read: section names are unique without case",
  );
  ok(
    readMockEdit({ mocks: [{ id: "a" }], questions: [{ id: "q", options: ["1", "2"] }] }).warnings.every(
      (w) => !w.includes("answer"),
    ),
    "read: options without an answer are left to the bank check (movedAnswers)",
  );
  // options rewritten without "answer"
  const tidy = ["Θ(n)", "Θ(n log n)", "Θ(n$^2$)", "4/3 R", "d ⩾ 0", "15!/4!"];
  const tidied = [
    "$\\Theta(n)$",
    "$\\Theta(n \\log n)$",
    "$\\Theta(n^2)$",
    "$\\frac{4}{3}R$",
    "$d \\geqslant 0$",
    "$\\frac{15!}{4!}$",
  ];
  ok(
    movedAnswers(tidy, tidied, [0, 1, 2, 3, 4, 5]).length === 0,
    "movedAnswers: only reformatted options keep their letter",
  );
  ok(
    movedAnswers(["$\\frac{5}{16}$", "x"], ["$\\frac5{16}$", "x"], [0]).length === 0,
    "movedAnswers: \\frac without braces",
  );
  ok(
    movedAnswers(["BFS", "DFS", "DFS", "IDS"], ["BFS", "DFS", "A* Search", "IDS"], [2]).join() === "2",
    "movedAnswers: a repeated option replaced at the answer's letter",
  );
  ok(movedAnswers(["a", "b", "c"], ["b", "a", "c"], [0]).join() === "0", "movedAnswers: options swapped");
  ok(movedAnswers(["a", "b", "c"], ["a", "b"], [2]).join() === "2", "movedAnswers: the right option is gone");
  ok(
    movedAnswers(["![figure](img:h1)", "x"], ["$p \\land q$", "x"], [0]).join() === "0",
    "movedAnswers: a picture option turned into text",
  );
  ok(movedAnswers(["a", "b", "c", "d"], ["a", "b", "c"], [1]).length === 0, "movedAnswers: another option removed");
  ok(optionKey("$\\operatorname{tr}(AB)$") === optionKey("tr(AB)"), "optionKey: formatting dropped");
  ok(
    readMockEdit({ mocks: [{ id: "a" }], new_questions: [{ id: "n", pool: "practice" }] }).errors[0].includes(
      "mock-only",
    ),
    "read: new questions are mock-only",
  );
  const nm = readMockEdit({ mocks: [{ name: "N", minutes: 10, sections: [{ name: "S", questions: ["n1"] }] }] });
  ok(
    nm.file?.mocks[0].id === null && nm.file.mocks[0].full_screen === true,
    "read: a new mock is full screen by default",
  );

  const merged = mergeQuestion(
    { id: "q", text: "a", explanation: "e", tags: ["t"], type: "mcq" },
    {
      text: "b",
      explanation: null,
      type: "nat",
    },
  );
  ok(
    merged.text === "b" && !("explanation" in merged) && merged.type === "mcq" && merged.tags,
    "merge: replace, clear, keep type",
  );

  const p = parseQuestionFile({
    format: "orbit-questions",
    name: "x",
    questions: [
      { id: "a", subject: "S", topic: "T", type: "mcq", text: "Q", options: ["1", "2"], answer: "A" },
      { id: "b", subject: "s", topic: "T", type: "mcq", text: "Q", options: ["1", "3"], answer: "B", tags: ["x"] },
    ],
  }).file!.questions as FileQuestion[];
  ok(
    JSON.stringify(changedFields(p[0], p[1])) === JSON.stringify(["options", "answer", "tags"]),
    "changedFields: options, answer and tags; subject without case",
  );
  ok(changedFields(p[0], p[0]).length === 0, "changedFields: nothing for the same question");
  ok(
    relabel('questions[3] ("x") needs a "text".', 2) === 'new_questions[1] ("x") needs a "text".',
    "relabel: new questions",
  );
  ok(relabel("questions[1].marks bad", 2) === "questions[1].marks bad", "relabel: edits keep their index");
  ok(duration(45) === "45 min" && duration(120) === "2 hours" && duration(90) === "1 h 30 min", "duration: in words");
}

// ---------------------------------------------------------------------------
console.log("mock edit prompt (lib/prompts/mockEditPrompt.ts)");
{
  ok(readMockEdit(MOCK_EDIT_EXAMPLE).file !== null, "prompt: its example reply passes the reader");
  const text = mockEditPrompt('{ "x": 1 }');
  ok(text.includes('{ "x": 1 }') && text.includes("orbit-mock-edit"), "prompt: carries the file inline");
  ok(mockEditPrompt(null).includes("attached"), "prompt: asks for the file to be attached when too long");
  ok(!/\bGATE\b/.test(text), "prompt: names no exam");
  ok(!/open orbit|localhost|\.json file on/i.test(text), "prompt: never sends the AI to Orbit or a local file");
  ok(mockEditPromptFor("x".repeat(200_000)).attached, "prompt: a huge file is attached, not pasted");
}

// ---------------------------------------------------------------------------
console.log("mock edit queries (lib/db/queries/mockEdit.ts)");
{
  const d = freshDb();
  const s = bunSql(d);
  const q = <N extends keyof typeof QUERIES>(name: N, params?: unknown) =>
    transaction(s, () => (QUERIES[name] as unknown as QueryDef<unknown, ResultOf<N>>).run(s, params));
  ok(
    (q("pack.import", { text: pack, fileName: "p.json", fileHash: "h" }) as { ok: boolean }).ok,
    "setup: the sample pack imports",
  );
  const mocks = q("manage.mocks") as { id: string; name: string; questions: number }[];
  const [m1, m2] = mocks;
  type Ex = {
    file: {
      mocks: { id: string; sections: { name: string; questions: string[] }[] }[];
      questions: Record<string, unknown>[];
    };
  };
  const ex = q("mockEdit.export", { mockIds: [m1.id] }) as Ex;
  ok(
    ex.file.mocks.length === 1 && ex.file.questions.length === m1.questions,
    "export: one mock with all its questions",
  );
  ok(
    ex.file.questions.every((r) => typeof r.id === "string" && !("pool" in r)),
    "export: ids kept, pool left out",
  );
  type Chk = {
    ok: boolean;
    errors?: string[];
    warnings: string[];
    summary?: {
      nothing: boolean;
      editedTotal: number;
      removed: number;
      added: number;
      edited: { fields: string[] }[];
      mocks: { dropped: number }[];
    };
  };
  const check = (f: unknown) => q("mockEdit.check", { text: JSON.stringify(f) }) as Chk;
  const apply = (f: unknown, leftover?: "practice" | "delete") =>
    q("mockEdit.apply", { text: JSON.stringify(f), leftover }) as {
      ok: boolean;
      errors?: string[];
      edited?: number;
      removed?: number;
      toPractice?: number;
      mocksAdded?: number;
    };

  const same = check(ex.file);
  ok(same.ok && same.summary!.nothing, "check: the export unchanged changes nothing");

  // edit one question's text
  const first = ex.file.questions[0];
  const id = first.id as string;
  const edit = { format: "orbit-mock-edit", mocks: [{ id: m1.id }], questions: [{ id, text: "A **new** stem $x^2$" }] };
  const c1 = check(edit);
  ok(
    c1.ok && c1.summary!.editedTotal === 1 && c1.summary!.edited[0].fields.join() === "text",
    "check: one text change",
  );
  const hashBefore = (d.query("SELECT content_hash AS h FROM v_questions WHERE id = ?").get(id) as { h: string }).h;
  const a1 = apply(edit);
  const row = d.query("SELECT stem, content_hash AS h FROM v_questions WHERE id = ?").get(id) as {
    stem: string;
    h: string;
  };
  ok(
    a1.ok && a1.edited === 1 && row.stem === "A **new** stem $x^2$" && row.h !== hashBefore,
    "apply: same id, new text and hash",
  );

  // refusals
  ok(!check({ mocks: [{ id: "mk_nope" }] }).ok, "check: an unknown mock id is refused");
  ok(
    !check({ mocks: [{ id: m1.id }], questions: [{ id: "q_nope", text: "x" }] }).ok,
    "check: an unknown question id is refused",
  );
  ok(
    check({
      mocks: [{ id: m1.id }],
      questions: [{ id, type: first.type === "nat" ? "mcq" : "nat" }],
    }).errors![0].includes("keeps its type"),
    "check: a type change is refused",
  );
  const m2ex = q("mockEdit.export", { mockIds: [m2.id] }) as Ex;
  const other = m2ex.file.questions[0].id as string;
  ok(
    check({ mocks: [{ id: m1.id }], questions: [{ id: other, text: "Changed elsewhere" }] }).errors![0].includes(
      "isn't in any mock test this file lists",
    ),
    "check: a changed question must be in a listed mock",
  );
  const second = ex.file.questions.find((r) => r.id !== id && r.type === first.type)!;
  const clone = { ...second, id };
  const c0 = check({ mocks: [{ id: m1.id }], questions: [clone] }) as Chk & {
    summary?: { merged: { keep: string; drop: string }[] };
  };
  ok(
    c0.ok && c0.summary!.merged.length === 1 && c0.summary!.merged[0].keep === second.id,
    "check: a change that makes a question equal one outside the file merges into that one",
  );
  ok(check({ mocks: [{ id: m1.id, minutes: 0 }] }).errors![0].includes("minutes"), "check: bad minutes are refused");
  const sec = m2ex.file.mocks[0].sections;
  ok(
    check({ mocks: [{ id: m2.id, minutes: 10 }] }).errors![0].includes("own 25 minutes"),
    "check: a mock can't be shorter than a section's own time",
  );

  // trim: drop one mock-only question from mock 2
  const dropId = sec[1].questions[0];
  const trimmed = {
    mocks: [
      { id: m2.id, minutes: 35, sections: [sec[0], { name: sec[1].name, questions: sec[1].questions.slice(1) }] },
    ],
  };
  const c2 = check(trimmed);
  ok(
    c2.ok && c2.summary!.removed === 1 && c2.summary!.mocks[0].dropped === 1,
    "check: a dropped mock-only question is removed",
  );
  const a2 = apply(trimmed);
  ok(a2.ok && a2.toPractice === 1 && a2.removed === 0, "apply: trimmed");
  ok(
    count(d, `SELECT count(*) AS n FROM v_questions WHERE id = '${dropId}' AND pool = 'practice'`) === 1,
    "apply: the dropped question moves to Practice by default",
  );
  // the same with "delete them instead"
  const dropId3 = sec[1].questions[1];
  const trimmedMore = {
    mocks: [{ id: m2.id, sections: [sec[0], { name: sec[1].name, questions: sec[1].questions.slice(2) }] }],
  };
  const a2b = apply(trimmedMore, "delete");
  ok(a2b.ok && a2b.removed === 1 && a2b.toPractice === 0, "apply: trimmed again, deleting");
  ok(
    count(d, `SELECT count(*) AS n FROM v_questions WHERE id = '${dropId3}'`) === 0,
    "apply: with delete, the dropped question is deleted (no history)",
  );
  ok(count(d, `SELECT minutes AS n FROM v_mocks WHERE id = '${m2.id}'`) === 35, "apply: the new time is saved");
  ok(
    count(d, `SELECT count(*) AS n FROM mock_sections WHERE mock_id = '${m2.id}'`) === 2,
    "apply: sections matched by name, none added",
  );

  // a new question in mock 1, and a new mock using a bank question
  const add = {
    mocks: [
      { id: m1.id, sections: [...ex.file.mocks[0].sections, { name: "Extra", questions: ["new-1"] }] },
      { name: "Fresh mock", minutes: 15, full_screen: false, sections: [{ name: "Only", questions: [id] }] },
    ],
    new_questions: [
      {
        id: "new-1",
        subject: "Arithmetic",
        topic: "Sums",
        type: "nat",
        difficulty: "easy",
        text: "What is $2+2$?",
        answer: 4,
      },
    ],
  };
  const c3 = check(add);
  ok(c3.ok && c3.summary!.added === 1, "check: a new question");
  const a3 = apply(add);
  ok(a3.ok && a3.mocksAdded === 1, "apply: a new mock is added");
  ok(
    count(d, "SELECT count(*) AS n FROM v_mocks WHERE name = 'Fresh mock' AND full_screen = 0") === 1,
    "apply: the new mock's details",
  );
  ok(
    count(d, "SELECT count(*) AS n FROM v_questions WHERE stem = 'What is $2+2$?' AND pool = 'mock'") === 1,
    "apply: the new question is mock-only",
  );
  ok(
    count(d, `SELECT count(*) AS n FROM mock_sections WHERE mock_id = '${m1.id}'`) === 3,
    "apply: the new section is added",
  );
  ok(
    !check({
      mocks: [{ id: m1.id }],
      new_questions: [{ id: "lonely", subject: "A", topic: "B", type: "nat", text: "Q", answer: 1 }],
    }).ok,
    "check: an unused new question is refused",
  );

  // two copies of one question in two mocks, made word for word the same: they become one question
  const both = q("mockEdit.export", { mockIds: [m1.id, m2.id] }) as Ex;
  const inM1 = new Set(both.file.mocks[0].sections.flatMap((x) => x.questions));
  const inM2 = new Set(both.file.mocks[1].sections.flatMap((x) => x.questions));
  const rowOf = (qid: string) => both.file.questions.find((r) => r.id === qid)!;
  const keepRow = both.file.questions.find((r) => inM2.has(r.id as string) && !inM1.has(r.id as string))!;
  const dropRow = both.file.questions.find(
    (r) => inM1.has(r.id as string) && !inM2.has(r.id as string) && r.type === keepRow.type,
  )!;
  const keepId = keepRow.id as string;
  const dropId2 = dropRow.id as string;
  d.run("INSERT INTO new_answers (question_id, recorded_at, outcome) VALUES (?, 1, 'correct')", [dropId2]);
  const twin = {
    format: "orbit-mock-edit",
    mocks: [{ id: m2.id }, { id: m1.id }],
    questions: [keepRow, { ...keepRow, id: dropId2 }],
  };
  const c4 = check(twin) as Chk & { summary?: { merged: { keep: string; drop: string }[] } };
  ok(
    c4.ok &&
      c4.summary!.merged.length === 1 &&
      c4.summary!.merged[0].keep === keepId &&
      c4.summary!.merged[0].drop === dropId2,
    "check: two copies made the same become one (the first is kept)",
  );
  ok(c4.ok && c4.summary!.removed === 0, "check: a merged copy isn't counted as removed");
  const a4 = apply(twin) as { ok: boolean; merged?: number };
  ok(a4.ok && a4.merged === 1, "apply: merged");
  ok(count(d, `SELECT count(*) AS n FROM v_questions WHERE id = '${dropId2}'`) === 0, "apply: the second copy is gone");
  ok(
    count(
      d,
      `SELECT count(*) AS n FROM mock_items i JOIN mock_sections ms ON ms.id = i.section_id
       WHERE ms.mock_id = '${m1.id}' AND i.question_id = '${keepId}'`,
    ) === 1,
    "apply: the first mock now uses the kept question",
  );
  ok(
    count(d, `SELECT count(*) AS n FROM question_answers WHERE question_id = '${keepId}'`) === 1,
    "apply: the second copy's answer moves to the kept question",
  );
  ok(rowOf(keepId) !== undefined, "setup: the kept question was in the export");

  // options rewritten so the saved letter holds another option, without "answer": refused; with it: fine
  const mcq = (q("mockEdit.export", { mockIds: [m1.id] }) as Ex).file.questions.find(
    (r) => r.type === "mcq" && Array.isArray(r.options) && (r.options as string[]).length >= 3,
  )!;
  const opts = [...(mcq.options as string[])];
  const right = String(mcq.answer).charCodeAt(0) - 65;
  const wrong = right === 0 ? 1 : 0;
  [opts[right], opts[wrong]] = [opts[wrong], opts[right]];
  const swap = { mocks: [{ id: m1.id }], questions: [{ id: mcq.id, options: opts }] };
  const c5 = check(swap);
  ok(!c5.ok && c5.errors![0].includes('Give "answer"'), "check: options swapped without an answer are refused");
  ok(
    check({ ...swap, questions: [{ id: mcq.id, options: opts, answer: String.fromCharCode(65 + wrong) }] }).ok,
    "check: the same with the answer given passes",
  );
}
