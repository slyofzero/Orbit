// Editing mock tests with one JSON file ("orbit-mock-edit", version 1): Manage pack → Mock tests → Edit with JSON.
// The file targets mock tests that already exist (by their "id") and may also add new ones (a mock with no "id"):
//
//   { "format": "orbit-mock-edit", "version": 1,
//     "mocks": [
//       { "id": "mk_…", "name": "…", "minutes": 120, "instructions": "…", "full_screen": true,
//         "sections": [ { "name": "…", "minutes": 30, "questions": ["q_…", "new-1"] } ] },
//       { "name": "A new mock", "minutes": 60, "sections": [ … ] } ],
//     "questions": [ { "id": "q_…", "text": "…", "answer": "C" } ],
//     "new_questions": [ { "id": "new-1", "subject": "…", "topic": "…", "type": "mcq", … } ],
//     "images": { … } }
//
// * A mock's fields are all optional except "id"; only the ones given change. "sections", when given, is the
//   mock's whole new layout (order, names, which questions): a question left out leaves the mock.
// * "questions" edits questions already in the bank by "id": only the fields given change, null clears one
//   (explanation, tags, starter). The id stays, so answers, stats, bookmarks, the Mistake log and plan links stay.
//   A question's "type" and "pool" never change. Every edited question must be in one of the mocks the file lists.
// * "new_questions" are written like an orbit-questions file's (lib/questionFile.ts) and are always mock-only;
//   a section names one by its "id" in the file.
// Checks that need the bank (ids exist, duplicates, the layouts) run in the worker: lib/db/queries/mockEdit.ts.
// The prompt that describes this format is lib/prompts/mockEditPrompt.ts: change both together.
// Tests: scripts/checks/mockEdit.ts.

import { LIMITS, type FileQuestion } from "@/lib/questionFile";

export const MOCK_EDIT_FORMAT = "orbit-mock-edit";
export const MOCK_EDIT_VERSION = 1;
const MAX_ERRORS = 12;

/** The question fields an edit may change. */
export const EDITABLE = [
  "subject",
  "topic",
  "difficulty",
  "marks",
  "negative_marks",
  "text",
  "options",
  "answer",
  "tolerance",
  "match",
  "case_sensitive",
  "explanation",
  "tags",
  "starter",
] as const;
const QUESTION_KEYS = new Set<string>(["id", "type", "pool", ...EDITABLE]);
const MOCK_KEYS = new Set(["id", "name", "minutes", "instructions", "full_screen", "sections"]);
const SECTION_KEYS = new Set(["name", "minutes", "questions"]);

export interface EditSection {
  name: string;
  minutes: number | null;
  /** bank question ids, or ids of the file's new_questions */
  questions: string[];
}
export interface EditMock {
  /** null = a new mock */
  id: string | null;
  /** where it is in the file, for messages: "mocks[0]" */
  where: string;
  name?: string;
  minutes?: number;
  instructions?: string | null;
  full_screen?: boolean;
  sections?: EditSection[];
}
export interface EditQuestion {
  id: string;
  where: string;
  /** the fields as written (type and pool included when given: they are only checked) */
  fields: Record<string, unknown>;
}
export interface MockEditFile {
  mocks: EditMock[];
  questions: EditQuestion[];
  /** new questions as written, each with its file "id" */
  newQuestions: Record<string, unknown>[];
  /** the file's "images" as written (checked with the questions by parseQuestionFile), or undefined */
  images: unknown;
}
export interface MockEditRead {
  file: MockEditFile | null;
  errors: string[];
  warnings: string[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isWhole = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

/** Reads an edit file (its text, or already-parsed JSON) and checks its shape. The bank isn't needed here. */
export function readMockEdit(input: unknown): MockEditRead {
  const errors: string[] = [];
  const warnings: string[] = [];
  const err = (m: string) => {
    if (errors.length < MAX_ERRORS) errors.push(m);
    else if (errors.length === MAX_ERRORS) errors.push("…and more. Fix these first.");
  };
  const refused = (): MockEditRead => ({ file: null, errors, warnings });

  let data = input;
  if (typeof input === "string") {
    const text = input
      .trim()
      .replace(/^```(?:json)?\s*\n?/i, "")
      .replace(/\n?```\s*$/, "");
    try {
      data = JSON.parse(text);
    } catch (e) {
      err(
        `This isn't valid JSON (${e instanceof Error ? e.message : String(e)}). Ask the AI for "only the JSON, with every backslash doubled (\\\\frac, not \\frac)".`,
      );
      return refused();
    }
  }
  if (!isObj(data)) {
    err(`The file must be one JSON object: { "format": "${MOCK_EDIT_FORMAT}", "mocks": […], "questions": […] }.`);
    return refused();
  }
  const o = data;
  if (o.format === "orbit-questions") {
    err(
      'This is a question pack ("orbit-questions"), not a mock edit. Load new packs with **Upload a mock test**; to edit mocks, start from the file **Edit with JSON** gives you.',
    );
    return refused();
  }
  if (o.format === undefined)
    warnings.push(`"format": "${MOCK_EDIT_FORMAT}" is missing; the file was read as a mock edit anyway.`);
  else if (o.format !== MOCK_EDIT_FORMAT)
    err(`"format" must be "${MOCK_EDIT_FORMAT}" (this file says "${String(o.format)}").`);
  if (o.version !== undefined && o.version !== MOCK_EDIT_VERSION)
    err(`"version" ${String(o.version)} isn't supported; this Orbit reads version ${MOCK_EDIT_VERSION}.`);
  for (const k of Object.keys(o))
    if (!["format", "version", "name", "mocks", "questions", "new_questions", "images"].includes(k))
      err(`"${k}" isn't part of a mock edit (allowed: format, version, mocks, questions, new_questions, images).`);

  // ----- mocks -----
  if (!Array.isArray(o.mocks) || o.mocks.length === 0) {
    err('"mocks" must list at least one mock test: the ones this file edits (by "id") or adds (no "id").');
    return refused();
  }
  const mocks: EditMock[] = [];
  const mockIds = new Set<string>();
  (o.mocks as unknown[]).forEach((m, i) => {
    let w = `mocks[${i}]`;
    if (!isObj(m)) return err(`${w} must be an object.`);
    const unknown = Object.keys(m).filter((k) => !MOCK_KEYS.has(k));
    if (unknown.length) return err(`${w}: "${unknown[0]}" isn't a mock field (allowed: ${[...MOCK_KEYS].join(", ")}).`);
    let id: string | null = null;
    if (m.id !== undefined && m.id !== null) {
      if (typeof m.id !== "string" || !m.id.trim()) return err(`${w}.id must be the mock's id as text.`);
      id = m.id.trim();
      w = `mocks[${i}] ("${id}")`;
      if (mockIds.has(id)) return err(`${w}: this mock is listed twice.`);
      mockIds.add(id);
    }
    const mock: EditMock = { id, where: w };
    if (m.name !== undefined) {
      if (typeof m.name !== "string" || !m.name.trim()) return err(`${w}.name must be non-empty text.`);
      if (m.name.trim().length > LIMITS.mockName) return err(`${w}.name is longer than ${LIMITS.mockName} characters.`);
      mock.name = m.name.trim();
    }
    if (m.minutes !== undefined) {
      if (!isWhole(m.minutes, 1, LIMITS.minutes))
        return err(`${w}.minutes must be a whole number from 1 to ${LIMITS.minutes} (the whole test's time limit).`);
      mock.minutes = m.minutes;
    }
    if (m.instructions !== undefined) {
      if (m.instructions === null || m.instructions === "") mock.instructions = null;
      else if (typeof m.instructions !== "string" || m.instructions.trim().length > LIMITS.instructions)
        return err(`${w}.instructions must be text of at most ${LIMITS.instructions} characters (or null for none).`);
      else mock.instructions = m.instructions.trim() || null;
    }
    if (m.full_screen !== undefined) {
      if (typeof m.full_screen !== "boolean") return err(`${w}.full_screen must be true or false.`);
      mock.full_screen = m.full_screen;
    }
    if (m.sections !== undefined) {
      if (!Array.isArray(m.sections) || m.sections.length === 0 || m.sections.length > LIMITS.sections)
        return err(`${w}.sections must be a list of 1 to ${LIMITS.sections} sections.`);
      const names = new Set<string>();
      const inMock = new Set<string>();
      const sections: EditSection[] = [];
      for (const [k, s] of (m.sections as unknown[]).entries()) {
        const sw = `${w}.sections[${k}]`;
        if (!isObj(s)) return err(`${sw} must be an object.`);
        const bad = Object.keys(s).find((key) => !SECTION_KEYS.has(key));
        if (bad) return err(`${sw}: "${bad}" isn't a section field (allowed: name, minutes, questions).`);
        if (typeof s.name !== "string" || !s.name.trim()) return err(`${sw} needs a "name".`);
        const name = s.name.trim();
        if (name.length > LIMITS.mockName) return err(`${sw}.name is longer than ${LIMITS.mockName} characters.`);
        if (names.has(name.toLowerCase())) return err(`${sw}: two sections are called "${name}".`);
        names.add(name.toLowerCase());
        let minutes: number | null = null;
        if (s.minutes !== undefined && s.minutes !== null) {
          if (!isWhole(s.minutes, 1, LIMITS.minutes))
            return err(`${sw}.minutes must be a whole number from 1 to ${LIMITS.minutes}, or null.`);
          minutes = s.minutes;
        }
        if (
          !Array.isArray(s.questions) ||
          s.questions.length === 0 ||
          s.questions.some((r) => (typeof r !== "string" && typeof r !== "number") || !String(r).trim())
        )
          return err(`${sw}.questions must be a list of question ids (at least one).`);
        const refs = (s.questions as (string | number)[]).map((r) => String(r).trim());
        for (const r of refs) {
          if (inMock.has(r)) return err(`${sw}: question "${r}" is already in this mock (once per mock).`);
          inMock.add(r);
        }
        sections.push({ name, minutes, questions: refs });
      }
      mock.sections = sections;
    }
    if (id === null) {
      if (mock.name === undefined || mock.minutes === undefined || mock.sections === undefined)
        return err(
          `${w} has no "id", so it is a new mock test: it needs a "name", "minutes" and "sections". To edit a mock, give its "id".`,
        );
      if (mock.full_screen === undefined) mock.full_screen = true; // as an import: left out = full screen
    }
    mocks.push(mock);
  });

  // ----- questions (edits) -----
  const questions: EditQuestion[] = [];
  const editIds = new Set<string>();
  if (o.questions !== undefined && !Array.isArray(o.questions)) err('"questions" must be a list.');
  else
    ((o.questions as unknown[] | undefined) ?? []).forEach((q, i) => {
      let w = `questions[${i}]`;
      if (!isObj(q)) return err(`${w} must be an object.`);
      if (typeof q.id !== "string" || !q.id.trim())
        return err(`${w} needs the "id" of the question it edits (to add a question, put it in "new_questions").`);
      const id = q.id.trim();
      w = `questions[${i}] ("${id}")`;
      if (editIds.has(id)) return err(`${w}: this question is edited twice in the file.`);
      editIds.add(id);
      const unknown = Object.keys(q).filter((k) => !QUESTION_KEYS.has(k));
      if (unknown.length)
        return err(`${w}: "${unknown[0]}" isn't a question field (allowed: id, ${EDITABLE.join(", ")}).`);
      const fields = { ...q };
      delete fields.id;
      questions.push({ id, where: w, fields });
    });

  // ----- new questions -----
  const newQuestions: Record<string, unknown>[] = [];
  const newIds = new Set<string>();
  if (o.new_questions !== undefined && !Array.isArray(o.new_questions)) err('"new_questions" must be a list.');
  else
    ((o.new_questions as unknown[] | undefined) ?? []).forEach((q, i) => {
      const w = `new_questions[${i}]`;
      if (!isObj(q)) return err(`${w} must be an object.`);
      if ((typeof q.id !== "string" && typeof q.id !== "number") || !String(q.id).trim())
        return err(`${w} needs an "id" of your own (e.g. "new-1"), so a section can list it.`);
      const id = String(q.id).trim();
      if (newIds.has(id)) return err(`${w}: the id "${id}" is used by an earlier new question too.`);
      if (editIds.has(id)) return err(`${w}: the id "${id}" is also an edited question's id. Give it its own.`);
      if (q.pool !== undefined && q.pool !== "mock")
        return err(`${w}.pool: new questions here are always mock-only; leave "pool" out.`);
      newIds.add(id);
      newQuestions.push({ ...q, id, pool: "mock" });
    });

  if (o.images !== undefined && !isObj(o.images)) err('"images" must be an object: { "<name>": { "mime", "data" } }.');
  if (errors.length) return refused();
  return { file: { mocks, questions, newQuestions, images: o.images }, errors, warnings };
}

/** A question as exported (lib/manage.ts exportFile row) with an edit's fields laid over it: a field given replaces
 *  the old one, null removes it (so explanation, tags or starter are cleared). "type" and "pool" are kept as they
 *  were: they never change (the caller refuses an edit that tries). */
export function mergeQuestion(current: Record<string, unknown>, fields: Record<string, unknown>) {
  const out: Record<string, unknown> = { ...current };
  for (const [k, v] of Object.entries(fields)) {
    if (k === "type" || k === "pool" || k === "id") continue;
    if (v === null) delete out[k];
    else out[k] = v;
  }
  return out;
}

/** The answer part of a checked question, to compare two versions of it. */
function answerOf(q: FileQuestion): unknown {
  if (q.type === "mcq" || q.type === "msq") return q.correct;
  if (q.type === "nat") return q.value;
  if (q.type === "str") return q.accepted;
  return null;
}

/** Which fields differ between two checked versions of one question, in the file's own names ("text", "answer"…).
 *  Empty = nothing changed. Subject and topic compare without case (they are matched by name that way). */
export function changedFields(a: FileQuestion, b: FileQuestion): string[] {
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  const out: string[] = [];
  if (a.subject.toLowerCase() !== b.subject.toLowerCase()) out.push("subject");
  if (a.topic.toLowerCase() !== b.topic.toLowerCase()) out.push("topic");
  if (a.difficulty !== b.difficulty) out.push("difficulty");
  if (a.marks !== b.marks) out.push("marks");
  if (a.negative_marks !== b.negative_marks) out.push("negative_marks");
  if (a.stem !== b.stem) out.push("text");
  if ((a.type === "mcq" || a.type === "msq") && (b.type === "mcq" || b.type === "msq") && !same(a.options, b.options))
    out.push("options");
  if (!same(answerOf(a), answerOf(b))) out.push("answer");
  if (a.type === "nat" && b.type === "nat" && a.tolerance !== b.tolerance) out.push("tolerance");
  if (a.type === "str" && b.type === "str") {
    if (a.match !== b.match) out.push("match");
    if (a.case_sensitive !== b.case_sensitive) out.push("case_sensitive");
  }
  if (a.type === "code" && b.type === "code" && a.starter !== b.starter) out.push("starter");
  if (a.explanation !== b.explanation) out.push("explanation");
  if (!same([...a.tags].sort(), [...b.tags].sort())) out.push("tags");
  return out;
}

// ----- options rewritten without a new "answer" -----
// Answers are letters, so when an AI rewrites the options but leaves "answer" out, the saved letter is kept. That is
// right when only the formatting changed (Θ(n) → $\Theta(n)$) and wrong when the option at that letter is now another
// one (a repeated option replaced, options reordered). movedAnswers tells the two apart; the check refuses the second.

/** Unicode maths and LaTeX commands as the same plain words. */
const SYMBOLS: Record<string, string> = {
  Θ: "theta",
  θ: "theta",
  λ: "lambda",
  σ: "sigma",
  Σ: "sigma",
  π: "pi",
  Π: "pi",
  μ: "mu",
  ξ: "xi",
  α: "alpha",
  β: "beta",
  γ: "gamma",
  δ: "delta",
  ε: "epsilon",
  ω: "omega",
  "∞": "infty",
  "≤": "le",
  "⩽": "le",
  "≥": "ge",
  "⩾": "ge",
  "≠": "ne",
  "→": "to",
  "±": "pm",
  "∘": "circ",
  "°": "circ",
  "∈": "in",
  "∀": "forall",
  "∃": "exists",
  "¬": "neg",
  "∧": "land",
  "∨": "lor",
  "∗": "*",
  "⊤": "top",
  "×": "times",
  "·": "cdot",
  "−": "-",
  "√": "sqrt",
};
const ALIASES: Record<string, string> = {
  leq: "le",
  leqslant: "le",
  geq: "ge",
  geqslant: "ge",
  lnot: "neg",
  rightarrow: "to",
  neq: "ne",
  ast: "*",
};

/** An option reduced to what it says: LaTeX and Unicode maths to the same words, spacing and formatting dropped,
 *  pictures kept as their img: links. */
export function optionKey(text: string): string {
  let t = text.normalize("NFKC");
  t = t.replace(/!\[[^\]]*\]\((img:[^)\s]+)\)/g, " $1 ");
  const arg = String.raw`(\{[^{}]*\}|\w)`;
  const bare = (a: string) => a.replace(/^\{|\}$/g, "");
  t = t.replace(
    new RegExp(String.raw`\\[dt]?frac\s*${arg}\s*${arg}`, "g"),
    (_, a: string, b: string) => `${bare(a)}/${bare(b)}`,
  );
  t = t.replace(
    new RegExp(String.raw`\\binom\s*${arg}\s*${arg}`, "g"),
    (_, a: string, b: string) => `${bare(a)} ${bare(b)}`,
  );
  t = t.replace(/\\begin\{[a-z]*matrix\}|\\end\{[a-z]*matrix\}|\\\\/g, " ");
  t = t.replace(
    /\\(mathrm|text|textbf|textit|operatorname|mathbf|mathit|mathbb|mathcal|left|right|big|Big|bigg|Bigg|displaystyle|lfloor|rfloor|lceil|rceil)\b/g,
    "",
  );
  t = t.replace(/\\([a-zA-Z]+)/g, (_, w: string) => ALIASES[w] ?? w);
  t = [...t].map((c) => SYMBOLS[c] ?? c).join("");
  // brackets go too: only what is written matters, not how it is grouped
  return t.toLowerCase().replace(/[^a-z0-9+\-*/=<>|!.,:]/g, "");
}

/** How alike two option keys are, 0 to 1 (shared letter pairs). */
function likeness(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const pairs = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) pairs.set(a.slice(i, i + 2), (pairs.get(a.slice(i, i + 2)) ?? 0) + 1);
  let shared = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const n = pairs.get(b.slice(i, i + 2)) ?? 0;
    if (n > 0) {
      shared++;
      pairs.set(b.slice(i, i + 2), n - 1);
    }
  }
  return (2 * shared) / (a.length + b.length - 2);
}

/** The right options (indexes into `before`) whose letter now holds a different option, when the options went from
 *  `before` to `after` and the answer letters stayed. An option only reformatted keeps its letter; one replaced,
 *  moved, turned from a picture into text, or gone is moved. */
export function movedAnswers(before: string[], after: string[], correct: number[]): number[] {
  const pics = (t: string) => (t.match(/img:[^)\s]+/g) ?? []).sort().join();
  const newKeys = after.map(optionKey);
  return correct.filter((i) => {
    if (i >= after.length) return true;
    if (pics(before[i]) !== pics(after[i])) return true;
    const key = optionKey(before[i]);
    const here = likeness(key, newKeys[i]);
    const best = Math.max(...newKeys.map((k) => likeness(key, k)));
    return here < 0.5 || here < best - 0.05;
  });
}

/** "A", "B"… for an option index. */
export const letterOf = (i: number) => String.fromCharCode(65 + i);

/** True when the change touches how answers are marked (a past answer may now be marked differently). */
export const marksAnswers = (fields: string[]) =>
  fields.some((f) => ["answer", "options", "tolerance", "match", "case_sensitive"].includes(f));

/** The parser speaks of `questions[i]` in the file it was given (edits first, then new questions); point the message
 *  at the edit file's own list instead. `edits` = how many edited questions came first. */
export function relabel(error: string, edits: number): string {
  return error.replace(/^questions\[(\d+)\]/, (m, n: string) =>
    Number(n) < edits ? m : `new_questions[${Number(n) - edits}]`,
  );
}

/** A mock's time as people say it: "45 min", "2 hours", "1 h 30 min". */
export function duration(m: number): string {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${rest} min` : `${h} hour${h === 1 ? "" : "s"}`;
}
