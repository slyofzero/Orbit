// check.ts section: Manage pack (lib/manage.ts rules, lib/prompts/editPrompt.ts, lib/db/queries/manage.ts).
// Run: bun run check
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  changeType,
  checkForm,
  checkMock,
  checkSectionName,
  DELETE_MOCKS_PHRASE,
  dropOption,
  moveIn,
  emptyForm,
  exportFile,
  fileNameOf,
  formOf,
  friendlyError,
  isDeletePhrase,
  emptyPhrase,
  isPhrase,
  pageOf,
  previewText,
  toggleRight,
  type QuestionForm,
} from "@/lib/manage";
import { editPrompt, readEditReply } from "@/lib/prompts/editPrompt";
import { parseQuestionFile } from "@/lib/questionFile";
import { UNUSED_IMAGE_GRACE_MS, hashImage } from "@/lib/images";
import { sampleFile, sampleFileName } from "@/lib/samplePacks";
import { QUERIES, type QueryDef, type ResultOf } from "@/lib/db/queries";
import { transaction } from "@/lib/db/sql";
import type { QuestionDetail } from "@/lib/questions";
import { todayIST } from "@/lib/dates";
import { ok, freshDb, run, bunSql, count, seed } from "@/scripts/checks/helpers";

const sample = readFileSync(join(import.meta.dir, "..", "..", "samples", "questions", "sample-topics.json"), "utf8");
const mcqForm = (over: Partial<QuestionForm> = {}): QuestionForm => ({
  ...emptyForm("tp_x"),
  difficulty: "easy",
  text: "What is $1 + 1$?",
  options: ["$1$", "$2$", "$3$"],
  picked: [1],
  explanation: "Count.",
  ...over,
});

// ---------------------------------------------------------------------------
console.log("manage pack rules (lib/manage.ts)");
{
  const r = checkForm(mcqForm(), "Maths", "Sums", "practice");
  ok(r.question?.type === "mcq" && r.errors.length === 0, "form: a good mcq passes the importer's checks");
  ok(
    r.question?.type === "mcq" &&
      r.question.correct === 1 &&
      r.question.subject === "Maths" &&
      r.question.pool === "practice",
    "form: the ticked option, subject and pool carry over",
  );
  const noDiff = checkForm(mcqForm({ difficulty: "" }), "Maths", "Sums", "practice");
  ok(!noDiff.question && noDiff.errors[0].startsWith("Pick a difficulty"), "form: a difficulty must be picked");
  const blank = checkForm(mcqForm({ options: ["$1$", ""] }), "Maths", "Sums", "practice");
  ok(
    !blank.question && blank.errors.some((e) => e.startsWith("The options must be")),
    "form: an empty option is refused",
  );
  const noText = checkForm(mcqForm({ text: " " }), "Maths", "Sums", "practice");
  ok(noText.errors.includes("Write the question."), "form: an empty question is refused in plain words");
  const nat = checkForm(mcqForm({ type: "nat", natValue: "abc" }), "Maths", "Sums", "practice");
  ok(
    nat.errors.some((e) => e.startsWith("The right answer must be a number")),
    "form: NAT answer must be a number",
  );
  const natOk = checkForm(mcqForm({ type: "nat", natValue: "2.5", natTol: "0.1" }), "M", "S", "mock");
  ok(natOk.question?.type === "nat" && natOk.question.value === 2.5 && natOk.question.pool === "mock", "form: NAT");
  const str = checkForm(mcqForm({ type: "str", strAnswers: "I,D,B\n\nIDB", strMatch: "list" }), "M", "S", "practice");
  ok(str.question?.type === "str" && str.question.accepted.length === 2, "form: text answers, one per line");
  const code = checkForm(mcqForm({ type: "code", starter: "  x = 1\n" }), "M", "S", "practice");
  ok(code.question?.type === "code" && code.question.starter === "  x = 1\n", "form: code keeps its starter as typed");
  ok(
    checkForm(mcqForm({ tags: "a, b, c, d, e, f, g, h, i" }), "M", "S", "practice").errors.includes(
      "Use at most 8 tags.",
    ),
    "form: at most 8 tags",
  );
  ok(
    friendlyError('questions[0] ("x").marks must be a number above 0 (and at most 100).') ===
      "Marks must be a number above 0 (and at most 100).",
    "errors: the importer's field names become the editor's",
  );

  const m1 = changeType(mcqForm({ type: "msq", picked: [0, 2] }), "mcq");
  ok(m1.picked.length === 1 && m1.picked[0] === 0, "type: switching to mcq keeps one tick");
  const msq = { ...mcqForm(), type: "msq" as const, picked: [1] };
  ok(toggleRight(toggleRight(msq, 0), 1).picked.join() === "0", "tick: msq toggles");
  ok(toggleRight(mcqForm(), 2).picked.join() === "2", "tick: mcq picks one");
  const dropped = dropOption({ ...msq, picked: [0, 2] }, 1);
  ok(dropped.options.length === 2 && dropped.picked.join() === "0,1", "options: removing one moves the ticks up");
  ok(previewText("Short $x$") === "Short $x$", "preview: short text as is");
  ok(
    previewText("Q13 ![dendrogram](img:abc_12 80%)\nWhich pair?") === "Q13 [image] Which pair?",
    "preview: pictures become [image]",
  );
  ok(
    previewText("## Find\n\n$$\\int_0^1 x\\,dx$$\n```py\nprint(1)\n```") === "Find $\\int_0^1 x\\,dx$ [code]",
    "preview: one line, display maths inline, code shown as [code]",
  );
  const cutMaths = previewText("aaaa $x + y + z$ bbbb", 10);
  ok(cutMaths === "aaaa…", "preview: never cuts inside maths");
  ok(previewText("one two three four five six", 12) === "one two…", "preview: cuts at a word");
  ok(
    fileNameOf("Linear algebra!") === "linear-algebra.json" && fileNameOf("¿¿") === "orbit-questions.json",
    "file name",
  );

  {
    const prompt = editPrompt(mcqForm());
    /** The JSON object the prompt sends (MY QUESTION), as the AI would see it. */
    const sent = (pr: string) => {
      const at = pr.indexOf("```json\n", pr.indexOf("MY QUESTION"));
      return pr.slice(at + 8, pr.indexOf("\n```", at + 8));
    };
    const obj = JSON.parse(sent(prompt));
    ok(
      obj.format === "orbit-question-fix" &&
        obj.type === "mcq" &&
        obj.answer === "B" &&
        obj.options.length === 3 &&
        obj.suspended === null &&
        obj.bookmarked === false &&
        !/GATE/.test(prompt),
      "edit prompt: the question goes out as one JSON object (answer, status), no exam names",
    );
    ok(
      prompt.includes("Reply with ONE code block of JSON") &&
        prompt.includes("YOU decide whether each picture stays") &&
        prompt.includes('wherever it appears: in "text", in any of the "options" and in "explanation"'),
      "edit prompt: asks for one JSON block, and lets the AI drop pictures that only repeat the text",
    );
    const back = readEditReply("```json\n" + sent(prompt) + "\n```", mcqForm());
    ok(
      back.ok &&
        back.warnings.length === 0 &&
        back.patch.text === "What is $1 + 1$?" &&
        back.patch.picked?.join() === "1" &&
        back.notes === "",
      "edit reply: the prompt's own JSON pasted back reads cleanly, nothing changed",
    );

    // the AI's reply (readEditReply)
    const ans = (o: Record<string, unknown>, f = mcqForm()) =>
      readEditReply(`Here you go:\n\`\`\`json\n${JSON.stringify({ ...obj, ...o })}\n\`\`\`\nHope it helps.`, f);
    const rr = ans({
      text: "What is $\\frac{2}{2} + 1$?",
      options: ["$1$", "```python\nprint(1 + 1)\n```", "$3$"],
      explanation: "Add.",
      notes: "fixed the spacing",
    });
    ok(
      rr.ok &&
        rr.patch.text === "What is $\\frac{2}{2} + 1$?" &&
        rr.patch.options?.[1] === "```python\nprint(1 + 1)\n```" &&
        rr.patch.explanation === "Add." &&
        rr.notes === "fixed the spacing" &&
        rr.warnings.length === 0,
      "edit reply: reads the JSON out of the reply's words and fence, code and LaTeX intact",
    );
    const lone = readEditReply(
      '{"type":"mcq","text":"$\\sqrt{x}$ and $\\frac{1}{2}$","options":["a","b","c"],"answer":"B"}',
      mcqForm(),
    );
    ok(
      lone.ok && lone.patch.text === "$\\sqrt{x}$ and $\\frac{1}{2}$" && /backslash/.test(lone.warnings.join()),
      "edit reply: single LaTeX backslashes (invalid or eaten by JSON) are put back",
    );
    const moved = ans({ answer: "C", notes: "B is wrong: 1 + 1 = 2 is option C" });
    ok(
      moved.ok && moved.patch.picked?.join() === "2" && /from \*\*B\*\* to \*\*C\*\*/.test(moved.warnings.join()),
      "edit reply: a changed answer is filled in, with a warning",
    );
    ok(
      !ans({ answer: "E" }).ok && !ans({ answer: ["A", "B"] }).ok,
      "edit reply: a letter out of range or a list for an mcq is refused",
    );
    const msq = ans({ type: "msq", answer: ["c", "A"] }, mcqForm({ type: "msq", picked: [0, 2] }));
    ok(
      msq.ok && msq.patch.picked?.join() === "0,2" && !msq.warnings.length,
      "edit reply: msq letters, any order or case",
    );
    ok(!ans({ options: ["a", "b"] }).ok, "edit reply: a different number of options is refused");
    ok(!ans({ type: "nat" }).ok, "edit reply: a different type is refused");
    ok(obj.difficulty === "easy" && Array.isArray(obj.tags), "edit prompt: sends the difficulty and tags");
    const graded = ans({ difficulty: "Hard", tags: ["formula", " trap ", "formula"] });
    ok(
      graded.ok &&
        graded.patch.difficulty === "hard" &&
        graded.patch.tags === "formula, trap" &&
        /from \*\*easy\*\* to \*\*hard\*\*/.test(graded.warnings.join()),
      "edit reply: difficulty and tags can change (difficulty with a warning)",
    );
    ok(
      !ans({ difficulty: "brutal" }).ok &&
        !ans({
          tags: Array(9)
            .fill("x")
            .map((x, i) => x + i),
        }).ok,
      "edit reply: an unknown difficulty or too many tags is refused",
    );
    ok(!readEditReply("I fixed it! The question is fine.", mcqForm()).ok, "edit reply: no JSON is refused");
    ok(!readEditReply('{"text": "a", "options": [}', mcqForm()).ok, "edit reply: broken JSON is refused");
    const nat = readEditReply(
      '{"type":"nat","text":"Half of 7?","answer":"3.5","tolerance":0.01,"explanation":"7/2"}',
      mcqForm({ type: "nat", options: [], picked: [], natValue: "3.5", natTol: "0" }),
    );
    ok(
      nat.ok && nat.patch.natValue === "3.5" && nat.patch.natTol === "0.01" && !nat.warnings.length,
      "edit reply: nat",
    );
    const str = readEditReply(
      '{"type":"str","text":"Order?","answer":["I,D,B"],"match":"list","case_sensitive":false}',
      mcqForm({ type: "str", options: [], picked: [], strAnswers: "I,D,B" }),
    );
    ok(str.ok && str.patch.strAnswers === "I,D,B" && str.patch.strMatch === "list", "edit reply: str");
    const codeR = readEditReply(
      JSON.stringify({
        type: "code",
        text: "Sum a list.",
        starter: "    def f(xs):\n        pass\n",
        explanation: "Use sum.",
      }),
      mcqForm({ type: "code", options: [], picked: [] }),
    );
    ok(
      codeR.ok && codeR.patch.starter === "    def f(xs):\n        pass",
      "edit reply: starter code keeps its indentation",
    );

    // pictures: the AI may drop one, never add or change one
    const pic = mcqForm({ text: "See ![scan](img:h1)", options: ["![a](img:h2)", "$2$", "![again](img:h1)"] });
    ok(
      editPrompt(pic).includes("This question has 2 pictures; I may attach them") && !prompt.includes("I may attach"),
      "edit prompt: counts the question's pictures, each once (none: no line)",
    );
    const dropped = readEditReply(
      JSON.stringify({ type: "mcq", text: "What is $1 + 1$?", options: ["![a](img:h2)", "$2$", "$3$"], answer: "B" }),
      pic,
    );
    ok(
      dropped.ok && /removed a picture/.test(dropped.warnings.join()),
      "edit reply: a dropped picture is allowed, with a warning",
    );
    const invented = readEditReply(
      JSON.stringify({
        type: "mcq",
        text: "See ![scan](img:h9)",
        options: ["![a](img:h2)", "$2$", "$3$"],
        answer: "B",
      }),
      pic,
    );
    ok(!invented.ok && /img:h9/.test(invented.errors.join()), "edit reply: a new or changed picture link is refused");

    // status: sent with the question, never read back
    const markedObj = JSON.parse(
      sent(
        editPrompt(mcqForm(), {
          suspended: "Question or answer is wrong",
          bookmarked: true,
          bookmarkNote: "C looks off",
        }),
      ),
    );
    ok(
      markedObj.suspended === "Question or answer is wrong" &&
        markedObj.bookmarked === true &&
        markedObj.bookmark_note === "C looks off" &&
        editPrompt(mcqForm(), { suspended: "Other", bookmarked: false, bookmarkNote: null }).includes(
          "7. I have marked this question",
        ) &&
        !prompt.includes("7. I have marked this question"),
      "edit prompt: a suspended / bookmarked question carries its reason and note, and the AI is told to read them",
    );
    const noted = ans({ suspended: null, bookmark_note: "changed" });
    ok(noted.ok && !("suspended" in noted.patch), "edit reply: suspended and bookmark_note are never read back");
  }
}

// ---------------------------------------------------------------------------
console.log("manage pack queries (lib/db/queries/manage.ts)");
{
  const d = freshDb();
  const s = bunSql(d);
  const q = <N extends keyof typeof QUERIES>(name: N, params?: unknown) =>
    transaction(s, () => (QUERIES[name] as unknown as QueryDef<unknown, ResultOf<N>>).run(s, params));

  const imp = q("pack.import", { text: sample, fileName: "sample.json", fileHash: "h1" }) as {
    ok: boolean;
    packId: string;
  };
  ok(imp.ok, "setup: the sample pack imports");
  const ov = q("manage.overview");
  ok(ov.counts.total === 10 && ov.counts.packs === 1 && ov.topics.length === 4, "overview: counts and topics");
  ok(ov.topics.every((t) => t.questions > 0) && ov.subjects.length >= 1, "overview: every topic is in use");

  const all = q("manage.questions", {
    search: "",
    bank: "practice",
    mockId: null,
    topicId: null,
    limit: 40,
    offset: 0,
  });
  ok(all.rows.length === 10 && all.matched === 10 && all.total === 10, "questions: every question");
  const first = all.rows[0];
  const byId = q("manage.questions", {
    search: first.id.toUpperCase(),
    bank: "practice",
    mockId: null,
    topicId: null,
    limit: 40,
    offset: 0,
  });
  ok(byId.rows[0].id === first.id && byId.matched === 1, "questions: find by id (any case)");
  const word = q("manage.questions", {
    search: "orthogonal",
    bank: "practice",
    mockId: null,
    topicId: null,
    limit: 40,
    offset: 0,
  });
  ok(
    word.matched >= 1 && word.rows.every((r) => r.stem.toLowerCase().includes("orthogonal")),
    "questions: find by text",
  );
  const topicId = ov.topics[0].id;
  const inTopic = q("manage.questions", { search: "", bank: "practice", mockId: null, topicId, limit: 40, offset: 0 });
  ok(inTopic.matched === ov.topics[0].questions, "questions: filter by topic");
  ok(
    q("manage.questions", { search: "", bank: "practice", mockId: null, topicId: null, limit: 3, offset: 0 }).rows
      .length === 3,
    "questions: limit",
  );
  const p2 = q("manage.questions", { search: "", bank: "practice", mockId: null, topicId: null, limit: 4, offset: 8 });
  ok(
    p2.rows.length === 2 && p2.rows[0].id === all.rows[8].id && p2.matched === 10,
    "questions: a later page, same order",
  );
  const pg = pageOf(45, 1, 20);
  ok(pg.pages === 3 && pg.offset === 20 && pg.first === 21 && pg.last === 40, "pager: page 2 of 3 shows 21–40");
  ok(pageOf(45, 9, 20).page === 2 && pageOf(45, 9, 20).last === 45, "pager: past the end falls back to the last page");
  ok(pageOf(0, 0, 20).pages === 1 && pageOf(0, 0, 20).first === 0, "pager: an empty list is one empty page");

  // the editor: open, save unchanged, add, duplicate, type
  const one = q("manage.question", { id: first.id })!;
  ok(one.question.id === first.id && one.place === null && one.answers === 0, "question: loads for the editor");
  const form = formOf(one.question, one.detail, one.tags);
  const same = q("manage.saveQuestion", { id: first.id, form, target: null });
  ok(same.ok, "save: an unchanged question saves");
  const after = q("manage.question", { id: first.id })!;
  ok(after.question.content_hash === one.question.content_hash, "save: nothing changed, same hash");

  // pictures: saved once by name, linked to the question that uses them when it is saved
  const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
  const pic = await hashImage(png);
  const put = q("image.add", { hash: pic, bytes: png, mime: "image/png", width: 3, height: 2 });
  ok(put.ok && put.hash === pic, "image.add: stores a picture and returns its name");
  q("image.add", { hash: pic, bytes: png, mime: "image/png" });
  ok(
    s.get<{ n: number }>("SELECT count(*) AS n FROM files")!.n === 1 &&
      q("image.get", { hash: pic })?.bytes.byteLength === png.length &&
      q("image.get", { hash: "hnone" }) === null,
    "image.get: the same picture is stored once; an unknown name = null",
  );
  ok(
    !q("image.add", { hash: pic, bytes: png, mime: "text/plain" }).ok &&
      !q("image.add", { hash: "bad", bytes: png, mime: "image/png" }).ok,
    "image.add: refuses a non-picture and a bad name",
  );
  q("manage.saveQuestion", {
    id: first.id,
    form: { ...form, text: `${form.text} ![fig](img:${pic}) ![gone](img:hmissing)` },
    target: null,
  });
  ok(
    s
      .all<{ hash: string }>("SELECT hash FROM question_images WHERE question_id = ?", [first.id])
      .map((r) => r.hash)
      .join() === pic,
    "save: links the question to the stored pictures it uses (a missing one is left out)",
  );
  q("manage.saveQuestion", { id: first.id, form, target: null });
  ok(
    s.get<{ n: number }>("SELECT count(*) AS n FROM question_images WHERE question_id = ?", [first.id])!.n === 0,
    "save: a picture taken out of the text is unlinked",
  );
  {
    const used = await hashImage(new Uint8Array([9, 8, 7]));
    q("image.add", { hash: used, bytes: new Uint8Array([9, 8, 7]), mime: "image/png" });
    q("manage.saveQuestion", { id: first.id, form: { ...form, text: `${form.text} ![x](img:${used})` }, target: null });
    const uses = Object.fromEntries(q("image.usage", { limit: 50 }).map((r) => [r.hash, r.uses]));
    ok(uses[used] === 1 && uses[pic] === 0, "image.usage: how many questions use each picture (0 = unused)");
    ok(q("image.sweep", {}).removed === 0, "image.sweep: a new unused picture is kept for a day (it may be mid-edit)");
    const later = Date.now() + UNUSED_IMAGE_GRACE_MS + 1;
    ok(
      q("image.sweep", { now: later }).removed === 1 &&
        q("image.get", { hash: pic }) === null &&
        q("image.get", { hash: used }) !== null,
      "image.sweep: an old unused picture is deleted, a used one stays",
    );
    const noted = await hashImage(new Uint8Array([4, 5, 6]));
    q("image.add", { hash: noted, bytes: new Uint8Array([4, 5, 6]), mime: "image/png" });
    q("bookmark.save", { id: first.id, note: `see ![fig](img:${noted} 50%)` });
    ok(
      q("image.sweep", { now: later }).removed === 0 && q("image.get", { hash: noted }) !== null,
      "image.sweep: a picture named only in a bookmark note stays",
    );
    q("bookmark.remove", { id: first.id });
    ok(
      // a fresh "later": `noted` was added after `later` was taken
      q("image.sweep", { now: Date.now() + UNUSED_IMAGE_GRACE_MS + 1 }).removed === 1,
      "image.sweep: it goes once the bookmark note is gone",
    );
    q("manage.saveQuestion", { id: first.id, form, target: null });
  }
  ok(
    q("manage.saveQuestion", {
      id: first.id,
      form: { ...form, type: form.type === "nat" ? "mcq" : "nat" },
      target: null,
    }).ok === false,
    "save: a saved question keeps its type",
  );
  const dup = q("manage.saveQuestion", { id: null, form, target: null });
  ok(!dup.ok && dup.errors[0].includes(first.id), "add: the same question twice is refused");
  const added = q("manage.saveQuestion", { id: null, form: mcqForm({ topicId, tags: "trap, formula" }), target: null });
  ok(
    added.ok && count(d, "SELECT count(*) AS n FROM v_questions WHERE retired_at IS NULL") === 11,
    "add: a new question",
  );
  const newId = added.ok ? added.id : "";
  ok(q("manage.question", { id: newId })!.tags.join() === "formula,trap", "add: tags saved");
  const edited = q("manage.saveQuestion", {
    id: newId,
    form: mcqForm({ topicId, text: "What is $2 + 2$?", options: ["$4$", "$5$"], picked: [0] }),
    target: null,
  });
  const reloaded = q("manage.question", { id: newId })!;
  ok(
    edited.ok &&
      reloaded.question.stem === "What is $2 + 2$?" &&
      (reloaded.detail as { options: string[] }).options.length === 2 &&
      reloaded.tags.length === 0,
    "edit: text, options and tags replaced",
  );
  ok(
    !q("manage.saveQuestion", { id: null, form: mcqForm({ topicId: "nope" }), target: null }).ok,
    "add: the topic must exist",
  );

  // into a mock and back
  run(d, `INSERT INTO v_mocks(id, name, minutes, created_at, updated_at) VALUES ('mk_1', 'Mock one', 60, 0, 0)`);
  const toMock = q("manage.saveQuestion", {
    id: newId,
    form: formOf(reloaded.question, reloaded.detail, []),
    target: { mockId: "mk_1", sectionId: null, newSection: "Part A" },
  });
  const placed = q("manage.question", { id: newId })!;
  ok(
    toMock.ok && placed.place?.sectionName === "Part A" && placed.question.pool === "mock",
    "mock: new section, moved in",
  );
  ok(
    !q("manage.saveQuestion", {
      id: null,
      form: mcqForm({ topicId, text: "x?" }),
      target: { mockId: "mk_1", sectionId: null, newSection: "part a" },
    }).ok,
    "mock: a section name is used once per mock",
  );
  const inMock = q("manage.questions", {
    search: "",
    bank: "mock",
    mockId: "mk_1",
    topicId: null,
    limit: 40,
    offset: 0,
  });
  ok(inMock.matched === 1 && inMock.rows[0].place === "Mock one · Part A", "questions: filter by mock, place shown");
  ok(
    q("manage.questions", { search: "", bank: "practice", mockId: null, topicId: null, limit: 40, offset: 0 })
      .matched === 10,
    "questions: practice only",
  );
  const back = q("manage.saveQuestion", { id: newId, form: formOf(placed.question, placed.detail, []), target: null });
  ok(
    back.ok &&
      q("manage.question", { id: newId })!.place === null &&
      count(d, "SELECT count(*) AS n FROM mock_items") === 0,
    "mock: back to Practice leaves the mock",
  );

  // remove: deleted when unused, retired when answered
  const del = q("manage.removeQuestion", { id: newId });
  ok(
    !del.retired && count(d, `SELECT count(*) AS n FROM v_questions WHERE id = '${newId}'`) === 0,
    "remove: unused is deleted",
  );
  q("question.record", { answers: [{ questionId: first.id, outcome: "correct", timeMs: 1000 }] });
  const ret = q("manage.removeQuestion", { id: first.id });
  ok(
    ret.retired &&
      count(d, `SELECT count(*) AS n FROM v_questions WHERE id = '${first.id}' AND retired_at IS NOT NULL`) === 1 &&
      count(d, "SELECT count(*) AS n FROM question_answers") === 1,
    "remove: answered is retired, the answer stays",
  );
  ok(q("manage.question", { id: first.id }) === null, "remove: gone from the editor");
  {
    // a plan day's count drops at once, whether the deleted question was answered or not
    const d2 = freshDb();
    seed(d2, 3);
    const date = todayIST();
    run(
      d2,
      `INSERT INTO new_plans(id, name, starts_on, ends_on, is_active, created_at, updated_at)
             VALUES ('pl_1', 'Plan', '${date}', '${date}', 1, 0, 0)`,
    );
    run(d2, `INSERT INTO v_days(plan_id, on_date) VALUES ('pl_1', '${date}')`);
    run(
      d2,
      `INSERT INTO v_day_questions (day_id, question_id, position) VALUES ('pl_1@${date}', 'q_0', 1), ('pl_1@${date}', 'q_1', 2), ('pl_1@${date}', 'q_2', 3)`,
    );
    const s2 = bunSql(d2);
    QUERIES["question.record"].run(s2, { answers: [{ questionId: "q_0", outcome: "correct", timeMs: 1 }], day: date });
    const counts = () => {
      const day = QUERIES["dashboard.day"].run(s2, { date, today: date })!.questions;
      const set = QUERIES["question.day"].run(s2, { date, today: date }).items.length;
      const cache = count(d2, `SELECT questions_total AS n FROM v_day_progress WHERE day_id = 'pl_1@${date}'`);
      return [day.total, day.answered, set, cache].join();
    };
    ok(counts() === "3,1,3,3", "remove: the day starts with 3 questions, 1 answered");
    QUERIES["manage.removeQuestion"].run(s2, { id: "q_1" });
    ok(counts() === "2,1,2,2", "remove: an unanswered question leaves the day's count");
    const answered = QUERIES["manage.removeQuestion"].run(s2, { id: "q_0" });
    ok(
      answered.retired && counts() === "1,0,1,1" && count(d2, "SELECT count(*) AS n FROM question_answers") === 1,
      "remove: an answered question leaves the day's count too, its answer stays",
    );
  }

  // topics and subjects
  const sid = ov.subjects[0].id;
  const t1 = q("manage.addTopic", { subjectId: sid, newSubject: "", name: "Fresh topic" });
  ok(t1.ok, "topic: added");
  ok(!q("manage.addTopic", { subjectId: sid, newSubject: "", name: "fresh TOPIC" }).ok, "topic: same name refused");
  const t2 = q("manage.addTopic", { subjectId: null, newSubject: "New subject", name: "Its topic" });
  ok(t2.ok && q("manage.overview").subjects.some((x) => x.name === "New subject"), "topic: in a new subject");
  const tid = t1.ok ? t1.id : "";
  ok(q("manage.renameTopic", { id: tid, name: "Renamed" }).ok, "topic: renamed");
  ok(
    !q("manage.renameTopic", { id: tid, name: ov.topics.find((t) => t.subject_id === sid)!.name }).ok,
    "topic: rename clash refused",
  );
  q("manage.rateTopic", { id: tid, rating: "shaky" });
  q("manage.rateTopic", { id: tid, rating: "know" });
  ok(
    count(d, `SELECT count(*) AS n FROM topic_ratings WHERE topic_id = '${tid}' AND rating = 'know'`) === 1,
    "topic: rated (upsert)",
  );
  ok(!q("manage.removeTopic", { id: topicId }).ok, "topic: in use can't be removed");
  ok(
    q("manage.removeTopic", { id: tid }).ok && count(d, `SELECT count(*) AS n FROM topics WHERE id = '${tid}'`) === 0,
    "topic: unused is deleted",
  );
  ok(!q("manage.renameSubject", { id: sid, name: "New subject" }).ok, "subject: name clash refused");
  ok(q("manage.renameSubject", { id: sid, name: "Mathematics" }).ok, "subject: renamed");

  // export → import again
  const ex = q("manage.export", { packId: null })!;
  const parsed = parseQuestionFile(JSON.stringify(ex.file));
  ok(parsed.file?.questions.length === 9, "export: the bank as a file the importer accepts");
  const d2 = freshDb();
  const s2 = bunSql(d2);
  const r2 = transaction(s2, () =>
    (QUERIES["pack.import"] as unknown as QueryDef<unknown, { ok: boolean; total: number }>).run(s2, {
      text: JSON.stringify(ex.file),
      fileName: "x.json",
      fileHash: "h2",
    }),
  );
  ok(r2.ok && r2.total === 9, "export: imports into an empty Orbit");
  const hashes = (x: typeof d) =>
    (x.query("SELECT content_hash FROM v_questions ORDER BY content_hash").all() as { content_hash: string }[])
      .map((r) => r.content_hash)
      .join();
  run(d, "DELETE FROM question_answers");
  ok(
    hashes(d2) ===
      hashes(d)
        .split(",")
        .filter((h) => h !== one.question.content_hash)
        .join(),
    "export: every question comes back the same",
  );

  const withMock = exportFile(
    "P",
    [
      {
        id: "q1",
        subject: "S",
        topic: "T",
        question: {
          type: "nat",
          difficulty: "easy",
          marks: 2,
          negative_marks: 0,
          stem: "s",
          explanation: null,
          pool: "mock",
        },
        detail: { question_id: "q1", value: 3, tolerance: 0 } as QuestionDetail,
        tags: [],
      },
    ],
    [
      {
        name: "M",
        instructions: null,
        minutes: 30,
        full_screen: true,
        sections: [
          { name: "A", minutes: null, questions: ["q1", "gone"] },
          { name: "Empty", minutes: null, questions: [] },
        ],
      },
    ],
  );
  const pm = parseQuestionFile(withMock);
  ok(
    pm.file?.mocks.length === 1 && pm.file.mocks[0].sections.length === 1 && pm.file.mocks[0].full_screen,
    "export: mocks name their questions; empty sections left out",
  );

  // pictures travel with the file: import saves and links them, export writes them back
  {
    const bytes = new Uint8Array([137, 80, 78, 71, 4, 5, 6, 7]);
    const name = await hashImage(bytes);
    const spare = await hashImage(new Uint8Array([1]));
    const data = Buffer.from(bytes).toString("base64");
    const pictureFile = {
      format: "orbit-questions",
      name: "With a picture",
      questions: [{ subject: "S", topic: "T", type: "nat", answer: 2, text: `Look ![fig](img:${name} 50%)` }],
      images: { [name]: { mime: "image/png", data }, [spare]: { mime: "image/png", data: "AQ==" } },
    };
    const pf = parseQuestionFile(pictureFile);
    ok(pf.file?.images.length === 1 && pf.warnings.length === 0, "pictures: a used one is read, an unused one dropped");
    const old = "h1ts5u9aho08t0-k0y"; // an older picture name, not "h" + 32 hex
    ok(
      parseQuestionFile({
        ...pictureFile,
        questions: [{ ...pictureFile.questions[0], text: `Old ![fig](img:${old})` }],
        images: { [old]: { mime: "image/png", data } },
      }).file?.images[0]?.hash === old,
      "pictures: an older picture name is accepted too",
    );
    ok(
      parseQuestionFile({ ...pictureFile, images: {} }).warnings.some((w) => w.includes("aren't in this file")),
      "pictures: one the file doesn't carry is a warning, not a refusal",
    );
    ok(
      parseQuestionFile({ ...pictureFile, images: { "bad name!": { mime: "image/png", data } } }).file === null &&
        parseQuestionFile({ ...pictureFile, images: { [name]: { mime: "text/plain", data } } }).file === null &&
        parseQuestionFile({ ...pictureFile, images: { [name]: { mime: "image/png", data: "no!" } } }).file === null,
      "pictures: a bad name, type or data is refused",
    );
    const d3 = freshDb();
    const s3 = bunSql(d3);
    const r3 = transaction(s3, () =>
      (QUERIES["pack.import"] as unknown as QueryDef<unknown, { ok: boolean; total: number }>).run(s3, {
        text: JSON.stringify(pictureFile),
        fileName: "p.json",
        fileHash: "h3",
      }),
    );
    ok(
      r3.ok &&
        count(d3, `SELECT count(*) AS n FROM files WHERE hash = '${name}'`) === 1 &&
        count(d3, `SELECT count(*) AS n FROM files`) === 1 &&
        count(d3, `SELECT count(*) AS n FROM question_images WHERE hash = '${name}'`) === 1,
      "pictures: import stores the picture and links it to its question (so the sweep keeps it)",
    );
    const ex3 = (
      QUERIES["manage.export"] as unknown as QueryDef<
        unknown,
        { images: number; file: { images?: Record<string, { data: string }> } }
      >
    ).run(s3, { packId: null });
    ok(
      ex3.images === 1 && ex3.file.images?.[name]?.data === data,
      "pictures: export writes each picture the questions use, byte for byte",
    );
  }

  // packs
  const packs = q("manage.packs");
  ok(packs.length === 1 && packs[0].questions === 9, "packs: listed with what is left");
  ok(q("manage.renamePack", { id: imp.packId, name: "Renamed pack" }).ok, "packs: renamed");
  const gone = q("manage.removePack", { id: imp.packId });
  ok(
    gone.questions === 9 &&
      count(d, "SELECT count(*) AS n FROM v_questions WHERE retired_at IS NULL") === 0 &&
      count(d, "SELECT count(*) AS n FROM v_banks") === 0,
    "packs: removing one removes its questions",
  );
  ok(
    (q("pack.import", { text: sample, fileName: "sample.json", fileHash: "h1" }) as { ok: boolean }).ok,
    "packs: the same file imports again afterwards",
  );
}

// ---------------------------------------------------------------------------
console.log("manage pack: delete the whole pack (manage.deleteAll)");
{
  ok(
    isDeletePhrase("delete pack") &&
      isDeletePhrase("  Delete Pack ") &&
      !isDeletePhrase("delete") &&
      !isDeletePhrase(""),
    'phrase: only "delete pack" (any case, spaces around) confirms',
  );
  const d = freshDb();
  const s = bunSql(d);
  const q = <N extends keyof typeof QUERIES>(name: N, params?: unknown) =>
    transaction(s, () => (QUERIES[name] as unknown as QueryDef<unknown, ResultOf<N>>).run(s, params));
  q("pack.import", { text: sample, fileName: "sample.json", fileHash: "h1" });
  const qid = (d.query("SELECT id FROM v_questions LIMIT 1").get() as { id: string }).id;
  run(
    d,
    `INSERT INTO new_plans(id, name, starts_on, ends_on, is_active, created_at, updated_at)
       VALUES ('pl_1', 'Plan', '2020-01-01', '2020-01-10', 1, 0, 0);
     INSERT INTO v_days(plan_id, on_date) VALUES ('pl_1', '2020-01-02');
     INSERT INTO v_day_tasks(id, day_id, position, body) VALUES (1, 'pl_1@2020-01-02', 1, 'Read');
     INSERT INTO task_ticks(task_id, done_at) VALUES (1, 5);
     INSERT INTO v_day_questions(day_id, question_id, position) VALUES ('pl_1@2020-01-02', '${qid}', 1);
     INSERT INTO new_milestones(plan_id, name, on_date) VALUES ('pl_1', 'Exam', '2020-01-10');
     INSERT INTO topic_ratings(topic_id, rating, updated_at) SELECT id, 'know', 0 FROM topics LIMIT 1;`,
  );
  q("question.record", { answers: [{ questionId: qid, outcome: "correct", timeMs: 900 }], day: "2020-01-02" });
  ok(count(d, "SELECT count(*) AS n FROM v_day_question_ticks") === 1, "setup: an answer ticked the plan link");
  const gone = q("manage.deleteAll");
  ok(gone.questions === 10 && gone.packs === 1 && gone.mocks === 0, "delete: says what it deleted");
  const empty = [
    "question_banks",
    "questions",
    "question_mcq",
    "question_tags",
    "tags",
    "subjects",
    "topics",
    "topic_ratings",
    "mocks",
    "question_answers",
    "question_stats",
    "practice_set_questions",
    "practice_set_ticks",
    "files",
    "items",
  ];
  ok(
    empty.every((t) => count(d, `SELECT count(*) AS n FROM ${t}`) === 0),
    "delete: every question table is empty",
  );
  ok(
    count(d, "SELECT count(*) AS n FROM plans") === 1 &&
      count(d, "SELECT count(*) AS n FROM v_day_tasks") === 1 &&
      count(d, "SELECT count(*) AS n FROM task_ticks") === 1 &&
      count(d, "SELECT count(*) AS n FROM milestones") === 1,
    "delete: the plan, its tasks, ticks and milestones stay",
  );
  ok(
    count(d, "SELECT questions_total AS n FROM v_day_progress WHERE day_id = 'pl_1@2020-01-02'") === 0 &&
      count(d, "SELECT tasks_done AS n FROM v_day_progress WHERE day_id = 'pl_1@2020-01-02'") === 1,
    "delete: the day's progress no longer counts the question",
  );
  ok(
    (q("pack.import", { text: sample, fileName: "sample.json", fileHash: "h1" }) as { ok: boolean }).ok,
    "delete: the same file imports again",
  );
}

// ---------------------------------------------------------------------------
console.log("manage pack: the three banks and emptying one (manage.emptyBank)");
{
  ok(
    emptyPhrase("mock") === "empty mock" &&
      isPhrase(" Empty Practice ", emptyPhrase("practice")) &&
      !isPhrase("empty", emptyPhrase("practice")),
    'phrase: each bank has its own "empty …" phrase',
  );
  const d = freshDb();
  const s = bunSql(d);
  const q = <N extends keyof typeof QUERIES>(name: N, params?: unknown) =>
    transaction(s, () => (QUERIES[name] as unknown as QueryDef<unknown, ResultOf<N>>).run(s, params));
  q("pack.import", { text: sample, fileName: "sample.json", fileHash: "h1" });
  const topicId = q("manage.overview").topics[0].id;
  q("manage.saveQuestion", { id: null, form: mcqForm({ topicId, type: "code", starter: "x = 1" }), target: null });
  run(d, `INSERT INTO v_mocks(id, name, minutes, created_at, updated_at) VALUES ('mk_1', 'Mock one', 60, 0, 0)`);
  q("manage.saveQuestion", {
    id: null,
    form: mcqForm({ topicId, text: "Mock only?" }),
    target: { mockId: "mk_1", sectionId: null, newSection: "A" },
  });
  const list = (bank: string) =>
    q("manage.questions", { search: "", bank, mockId: null, topicId: null, limit: 100, offset: 0 });
  const ids = (bank: string) => list(bank).rows.map((r) => r.id);
  const all = [...ids("practice"), ...ids("programming"), ...ids("mock")];
  ok(
    ids("practice").length === 10 && ids("programming").length === 1 && ids("mock").length === 1,
    "banks: practice 10, programming 1, mock 1",
  );
  ok(all.length === 12 && new Set(all).size === 12, "banks: every question in exactly one bank");
  ok(list("programming").rows[0].type === "code" && list("programming").total === 1, "banks: programming = code");
  // a practice question also used by the mock still shows only in Practice
  run(
    d,
    `INSERT INTO mock_items(section_id, question_id, position)
       SELECT (SELECT id FROM mock_sections LIMIT 1), '${ids("practice")[0]}', 9`,
  );
  ok(
    ids("mock").length === 1 && ids("practice").length === 10,
    "banks: a practice question in a mock stays in Practice",
  );

  const progAns = ids("practice")[1];
  q("question.record", { answers: [{ questionId: progAns, outcome: "correct", timeMs: 500 }] });
  const bm = ids("practice").slice(0, 2);
  for (const id of bm) q("bookmark.save", { id, note: "keep" });
  const e0 = q("manage.emptyBank", { bank: "bookmarked" });
  ok(
    e0.questions === 2 &&
      ids("bookmarked").length === 0 &&
      ids("practice").length === 10 &&
      count(d, "SELECT count(*) AS n FROM v_questions WHERE bookmark_note IS NOT NULL") === 0,
    "empty: bookmarked takes the bookmarks and notes off, the questions stay",
  );
  const e1 = q("manage.emptyBank", { bank: "programming" });
  ok(e1.questions === 1 && ids("programming").length === 0 && ids("practice").length === 10, "empty: programming only");
  const e2 = q("manage.emptyBank", { bank: "mock" });
  ok(
    e2.questions === 1 &&
      e2.mocks === 1 &&
      ids("mock").length === 0 &&
      ids("practice").length === 10 &&
      count(d, "SELECT count(*) AS n FROM v_mocks WHERE retired_at IS NULL") === 0,
    "empty: mock removes the mocks and mock questions, not the practice question they used",
  );
  const e3 = q("manage.emptyBank", { bank: "practice" });
  ok(
    e3.questions === 10 && ids("practice").length === 0 && count(d, "SELECT count(*) AS n FROM question_answers") === 1,
    "empty: practice; your past answers stay",
  );
  ok(count(d, "SELECT count(*) AS n FROM v_banks") === 0, "empty: a pack left with nothing is removed");
  ok(
    (q("pack.import", { text: sample, fileName: "sample.json", fileHash: "h1" }) as { ok: boolean }).ok &&
      ids("practice").length === 10,
    "empty: the same file imports again",
  );
}

// ---------------------------------------------------------------------------
console.log("manage pack: mock tests (manage.mocks, manage.mock, sections, question order)");
{
  const good = checkMock({ name: " Mock 3 ", minutes: "180", instructions: "  " });
  ok(good.ok && good.name === "Mock 3" && good.minutes === 180 && good.instructions === null, "mock: details cleaned");
  ok(
    !checkMock({ name: "", minutes: "60", instructions: "" }).ok &&
      !checkMock({ name: "M", minutes: "0", instructions: "" }).ok &&
      !checkMock({ name: "M", minutes: "1.5", instructions: "" }).ok &&
      !checkMock({ name: "M", minutes: "601", instructions: "" }).ok &&
      !checkMock({ name: "M", minutes: "", instructions: "" }).ok,
    "mock: a name and whole minutes from 1 to 600",
  );
  ok(!checkSectionName("  ").ok && checkSectionName(" A ").ok, "section: needs a name");
  ok(
    isPhrase(" Delete All Mocks ", DELETE_MOCKS_PHRASE) && !isPhrase("delete", DELETE_MOCKS_PHRASE),
    'phrase: "delete all mocks" confirms deleting every mock test',
  );
  ok(
    moveIn([1, 2, 3], 0, 1).join() === "2,1,3" &&
      moveIn([1, 2, 3], 0, -1).join() === "1,2,3" &&
      moveIn([1, 2, 3], 2, 1).join() === "1,2,3" &&
      moveIn([1, 2, 3], -1, 1).join() === "1,2,3",
    "moveIn: swaps with a neighbour, never past the ends",
  );

  const d = freshDb();
  const s = bunSql(d);
  const q = <N extends keyof typeof QUERIES>(name: N, params?: unknown) =>
    transaction(s, () => (QUERIES[name] as unknown as QueryDef<unknown, ResultOf<N>>).run(s, params));
  q("pack.import", { text: sample, fileName: "sample.json", fileHash: "h1" });
  const topicId = q("manage.overview").topics[0].id;

  const bad = q("manage.addMock", { name: "Mock", minutes: "abc" });
  ok(!bad.ok, "add: bad minutes refused");
  const a = q("manage.addMock", { name: "Mock A", minutes: "90" });
  const b = q("manage.addMock", { name: "Mock B", minutes: "60" });
  ok(a.ok && b.ok, "add: two mocks");
  if (!a.ok || !b.ok) throw new Error("setup failed");
  ok(
    q("manage.mocks")
      .map((m) => m.name)
      .join() === "Mock A,Mock B",
    "list: in the order they were added",
  );
  const names = () =>
    q("manage.mocks")
      .map((m) => m.name)
      .join();
  ok(q("manage.moveMock", { id: b.id, dir: -1 }).moved && names() === "Mock B,Mock A", "reorder: a mock moves up");
  ok(
    !q("manage.moveMock", { id: b.id, dir: -1 }).moved && names() === "Mock B,Mock A",
    "reorder: the first can't go higher",
  );
  const c = q("manage.addMock", { name: "Mock C", minutes: "30" });
  ok(c.ok && names() === "Mock B,Mock A,Mock C", "reorder: a new mock goes to the end, after a reorder");
  if (c.ok) q("manage.removeMock", { id: c.id });
  q("manage.moveMock", { id: a.id, dir: -1 });
  ok(names() === "Mock A,Mock B", "reorder: moved back");

  const saved = q("manage.saveMock", {
    id: a.id,
    name: "Mock A+",
    minutes: "120",
    instructions: "Read **all** of it.",
    fullScreen: true,
  });
  const card = q("manage.mocks")[0];
  ok(
    saved.ok && card.name === "Mock A+" && card.minutes === 120 && card.full_screen && card.instructions !== null,
    "save: name, minutes, instructions, full screen",
  );

  const s1 = q("manage.addSection", { mockId: a.id, name: "Part 1" });
  const s2 = q("manage.addSection", { mockId: a.id, name: "Part 2" });
  ok(s1.ok && s2.ok && !q("manage.addSection", { mockId: a.id, name: "part 1" }).ok, "sections: unique names");
  if (!s1.ok || !s2.ok) throw new Error("setup failed");
  const addQ = (text: string, sectionId: string) => {
    const r = q("manage.saveQuestion", {
      id: null,
      form: mcqForm({ topicId, text }),
      target: { mockId: a.id, sectionId, newSection: "" },
    });
    if (!r.ok) throw new Error(r.errors.join("; "));
    return r.id;
  };
  const x = addQ("First?", s1.id);
  const y = addQ("Second?", s1.id);
  const z = addQ("Third?", s2.id);
  const practiceId = q("manage.questions", {
    search: "",
    bank: "practice",
    mockId: null,
    topicId: null,
    limit: 1,
    offset: 0,
  }).rows[0].id;
  run(d, `INSERT INTO mock_items(section_id, question_id, position) VALUES ('${s2.id}', '${practiceId}', 99)`);

  const order = () =>
    q("manage.mock", { id: a.id })!
      .sections.map((sec) => `${sec.name}:${sec.questions.map((i) => i.id).join("+")}`)
      .join(" | ");
  ok(order() === `Part 1:${x}+${y} | Part 2:${z}+${practiceId}`, "detail: sections and questions in order");
  q("manage.moveItem", { sectionId: s1.id, questionId: y, dir: -1 });
  q("manage.moveSection", { id: s2.id, dir: -1 });
  ok(order() === `Part 2:${z}+${practiceId} | Part 1:${y}+${x}`, "move: question up, section up");
  q("manage.moveSection", { id: s2.id, dir: -1 });
  ok(order().startsWith("Part 2"), "move: the first section can't go higher");

  ok(q("manage.renameSection", { id: s1.id, name: "Part One" }).ok, "rename: section renamed");
  ok(!q("manage.renameSection", { id: s1.id, name: "PART 2" }).ok, "rename: refused when the name is taken");

  // start an attempt: the exam runs the order on screen
  const attemptId = q("mock.start", { mockId: a.id });
  const ran = (
    d.query(`SELECT question_id FROM mock_attempt_items WHERE attempt_id = ? ORDER BY position`).all(attemptId) as {
      question_id: string;
    }[]
  ).map((r) => r.question_id);
  ok(ran.join() === [z, practiceId, y, x].join(), "exam: runs the questions in the order shown");
  run(d, `UPDATE mock_attempts SET status = 'abandoned', ended_at = 1`);

  const r1 = q("manage.removeItem", { sectionId: s2.id, questionId: practiceId });
  ok(
    !r1.deleted &&
      count(d, `SELECT count(*) AS n FROM v_questions WHERE id = '${practiceId}' AND retired_at IS NULL`) === 1,
    "remove: a practice question only leaves the mock",
  );
  const r2 = q("manage.removeItem", { sectionId: s1.id, questionId: x });
  ok(
    r2.deleted &&
      r2.retired &&
      count(d, `SELECT count(*) AS n FROM v_questions WHERE id = '${x}' AND retired_at IS NULL`) === 0,
    "remove: a mock-only question is deleted (retired: an attempt used it)",
  );
  const r3 = q("manage.removeSection", { id: s2.id });
  ok(r3.questions === 1 && order() === `Part One:${y}`, "section: deleted with its mock-only question");

  ok(
    !q("manage.saveMock", { id: a.id, name: "M", minutes: "0", instructions: "", fullScreen: false }).ok,
    "save: checked",
  );
  q("manage.removeMock", { id: a.id });
  ok(
    q("manage.mock", { id: a.id }) === null &&
      q("manage.mocks").length === 1 &&
      count(d, `SELECT count(*) AS n FROM v_mocks WHERE id = '${a.id}'`) === 1 &&
      count(d, `SELECT count(*) AS n FROM v_questions WHERE id = '${y}' AND retired_at IS NULL`) === 0,
    "delete mock: retired (it has an attempt), its questions go",
  );
  q("manage.removeMock", { id: b.id });
  ok(count(d, `SELECT count(*) AS n FROM v_mocks WHERE id = '${b.id}'`) === 0, "delete mock: never taken = deleted");
}

// ---------------------------------------------------------------------------
console.log("dev samples import like a file (lib/samplePacks.ts, dev.addSample*)");
{
  for (const kind of ["question", "code", "mock"] as const) {
    const r = parseQuestionFile(JSON.stringify(sampleFile(kind, 3)));
    ok(!!r.file && r.errors.length === 0 && r.warnings.length === 0, `sample ${kind}: a valid question file`);
  }
  ok(sampleFileName("mock", 3) === "sample-mock-3.json", "sample: file name");

  const d = freshDb();
  const s = bunSql(d);
  const q = <N extends keyof typeof QUERIES>(name: N, params?: unknown) =>
    transaction(s, () => (QUERIES[name] as unknown as QueryDef<unknown, ResultOf<N>>).run(s, params));
  const a = q("dev.addSampleQuestion");
  const b = q("dev.addSampleQuestion");
  q("dev.addSampleCode");
  const mockId = q("dev.addSampleMock");
  const packs = q("manage.packs");
  ok(a !== b && packs.length === 4, "dev: every button press is one imported pack");
  ok(
    packs.every((p) => p.file_name?.startsWith("sample-")) && packs.some((p) => p.mocks === 1 && p.questions === 3),
    "dev: the packs carry the sample's file name; the mock pack holds its mock and 3 questions",
  );
  ok(
    count(d, "SELECT count(*) AS n FROM v_questions WHERE bank_id IS NULL") === 0 &&
      count(d, `SELECT count(*) AS n FROM v_mocks WHERE id = '${mockId}' AND full_screen = 1`) === 1,
    "dev: nothing is saved outside a pack; the sample mock is full screen",
  );
  const gone = q("manage.removePack", { id: packs.find((p) => p.mocks === 1)!.id });
  ok(gone.mocks === 1 && gone.questions === 3, "dev: a sample pack is removed like any other");
}
