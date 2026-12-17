// Editing practice questions with one JSON file ("orbit-question-edit", version 1): Manage pack → Questions →
// Edit with JSON. The file changes questions that are already in the bank, by their "id":
//
//   { "format": "orbit-question-edit", "version": 1,
//     "questions": [ { "id": "q_…", "text": "…", "options": [ … ], "answer": "C" } ],
//     "images": { … } }
//
// * Only the fields given change; null clears one (explanation, tags, starter). The id stays, so answers, stats,
//   bookmarks, the Mistake log, plan links and mock slots stay. A question's "type" and "pool" never change.
// * Not content, so kept apart (QuestionStatus): "suspended" = a reason from lib/suspend.ts SUSPEND_REASONS (its value
//   or its label), or null to bring the question back; "bookmarked" = true / false; "bookmark_note" = text, or null
//   for none (a note on a question that isn't bookmarked bookmarks it). Left out = unchanged. "duplicate_of" = the id
//   of the question a repeat copies: needed whenever a question becomes suspended as "duplicate" (ones suspended so
//   before Orbit asked may stay without it, and can be given one later).
// * Adding questions is not done here (that is Upload); mock tests have their own edit file (lib/mockEdit.ts).
// It reuses the mock edit's engine (mergeQuestion, changedFields, movedAnswers in lib/mockEdit.ts). Checks that need
// the bank (ids exist, duplicates, answers that moved) run in the worker: lib/db/queries/questionEdit.ts.
// The prompt that describes this format is lib/prompts/questionEditPrompt.ts: change both together.
// Tests: scripts/checks/questionEdit.ts.

import { BOOKMARK_NOTE_MAX, cleanNote } from "@/lib/bookmarks";
import { EDITABLE, MOCK_EDIT_FORMAT, type EditQuestion } from "@/lib/mockEdit";
import { SUSPEND_REASONS, type SuspendReason } from "@/lib/suspend";

export const QUESTION_EDIT_FORMAT = "orbit-question-edit";
export const QUESTION_EDIT_VERSION = 1;
/** The Questions tab banks this edit works on (mock-only questions are edited with their mocks; Suspended and
 *  Bookmarked hold questions of any bank). */
export const EDIT_BANKS = ["practice", "programming", "suspended", "bookmarked"] as const;
export type EditBank = (typeof EDIT_BANKS)[number];
const MAX_ERRORS = 12;
/** The fields that set a question's suspension and bookmark (not part of its content). */
export const STATUS_FIELDS = ["suspended", "duplicate_of", "bookmarked", "bookmark_note"] as const;
const QUESTION_KEYS = new Set<string>(["id", "type", "pool", ...EDITABLE, ...STATUS_FIELDS]);

/** A question's suspension and bookmark as the file sets them; a key left out = unchanged. */
export interface QuestionStatus {
  /** a reason = suspend (or change the reason); null = bring back */
  suspended?: SuspendReason | null;
  /** reason "duplicate": the id of the question it repeats (needed when newly suspended as a repeat) */
  of?: string;
  bookmarked?: boolean;
  /** null = no note */
  note?: string | null;
}
export type QuestionEditEntry = EditQuestion & { status: QuestionStatus };

/** A reason as written (its stored value or its label, any case) → its value; undefined when it isn't one. */
export function reasonOf(v: unknown): SuspendReason | undefined {
  if (typeof v !== "string") return undefined;
  const t = v
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  return SUSPEND_REASONS.find((r) => r.value === t || r.label.toLowerCase().replace(/[\s-]+/g, "_") === t)?.value;
}

export interface QuestionEditFile {
  questions: QuestionEditEntry[];
  /** the file's "images" as written (checked with the questions by parseQuestionFile), or undefined */
  images: unknown;
}
export interface QuestionEditRead {
  file: QuestionEditFile | null;
  errors: string[];
  warnings: string[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Reads an edit file (its text, or already-parsed JSON) and checks its shape. The bank isn't needed here. */
export function readQuestionEdit(input: unknown): QuestionEditRead {
  const errors: string[] = [];
  const warnings: string[] = [];
  const err = (m: string) => {
    if (errors.length < MAX_ERRORS) errors.push(m);
    else if (errors.length === MAX_ERRORS) errors.push("…and more. Fix these first.");
  };
  const refused = (): QuestionEditRead => ({ file: null, errors, warnings });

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
  if (Array.isArray(data)) data = { questions: data }; // a bare list of question edits
  if (!isObj(data)) {
    err(`The file must be one JSON object: { "format": "${QUESTION_EDIT_FORMAT}", "questions": […] }.`);
    return refused();
  }
  const o = data;
  if (o.format === "orbit-questions") {
    err(
      'This is a question pack ("orbit-questions"), not a question edit. Add new questions with **Upload**; to edit questions, start from the file **Edit with JSON** gives you.',
    );
    return refused();
  }
  if (o.format === MOCK_EDIT_FORMAT) {
    err("This is a mock test edit. Apply it from **Mock tests → Edit with JSON**.");
    return refused();
  }
  if (o.format === undefined)
    warnings.push(`"format": "${QUESTION_EDIT_FORMAT}" is missing; the file was read as a question edit anyway.`);
  else if (o.format !== QUESTION_EDIT_FORMAT)
    err(`"format" must be "${QUESTION_EDIT_FORMAT}" (this file says "${String(o.format)}").`);
  if (o.version !== undefined && o.version !== QUESTION_EDIT_VERSION)
    err(`"version" ${String(o.version)} isn't supported; this Orbit reads version ${QUESTION_EDIT_VERSION}.`);
  for (const k of Object.keys(o))
    if (!["format", "version", "name", "questions", "images"].includes(k))
      err(`"${k}" isn't part of a question edit (allowed: format, version, questions, images).`);

  if (!Array.isArray(o.questions) || o.questions.length === 0) {
    err('"questions" must list at least one question to change, each with its "id".');
    return refused();
  }
  const questions: QuestionEditEntry[] = [];
  const ids = new Set<string>();
  (o.questions as unknown[]).forEach((q, i) => {
    let w = `questions[${i}]`;
    if (!isObj(q)) return err(`${w} must be an object.`);
    if (typeof q.id !== "string" || !q.id.trim())
      return err(`${w} needs the "id" of the question it changes (new questions are added with **Upload**).`);
    const id = q.id.trim();
    w = `questions[${i}] ("${id}")`;
    if (ids.has(id)) return err(`${w}: this question is listed twice in the file.`);
    ids.add(id);
    const unknown = Object.keys(q).filter((k) => !QUESTION_KEYS.has(k));
    if (unknown.length)
      return err(`${w}: "${unknown[0]}" isn't a question field (allowed: id, ${EDITABLE.join(", ")}).`);
    const fields = { ...q };
    delete fields.id;
    const status: QuestionStatus = {};
    if ("suspended" in q) {
      if (q.suspended === null || q.suspended === false) status.suspended = null;
      else {
        const reason = reasonOf(q.suspended);
        if (!reason)
          return err(
            `${w}.suspended must be one of ${SUSPEND_REASONS.map((r) => `"${r.value}"`).join(", ")} (or null to bring it back).`,
          );
        status.suspended = reason;
      }
    }
    if ("duplicate_of" in q && q.duplicate_of !== null) {
      if (typeof q.duplicate_of !== "string" || !q.duplicate_of.trim())
        return err(`${w}.duplicate_of must be the id of the question this one repeats.`);
      if (status.suspended !== undefined && status.suspended !== "duplicate")
        return err(`${w}: "duplicate_of" goes only with "suspended": "duplicate".`);
      if (q.duplicate_of.trim() === id) return err(`${w}.duplicate_of can't be the question itself.`);
      status.of = q.duplicate_of.trim();
    }
    if ("bookmarked" in q) {
      if (typeof q.bookmarked !== "boolean") return err(`${w}.bookmarked must be true or false.`);
      status.bookmarked = q.bookmarked;
    }
    if ("bookmark_note" in q) {
      if (q.bookmark_note !== null && typeof q.bookmark_note !== "string")
        return err(`${w}.bookmark_note must be text, or null for no note.`);
      const note = cleanNote(q.bookmark_note as string | null);
      if (note && note.length > BOOKMARK_NOTE_MAX)
        return err(`${w}.bookmark_note is longer than ${BOOKMARK_NOTE_MAX} characters.`);
      if (note && status.bookmarked === false)
        return err(`${w}: "bookmarked" is false, so it can't have a "bookmark_note". Leave the note out.`);
      status.note = note;
    }
    for (const k of STATUS_FIELDS) delete fields[k];
    questions.push({ id, where: w, fields, status });
  });

  if (o.images !== undefined && !isObj(o.images)) err('"images" must be an object: { "<name>": { "mime", "data" } }.');
  if (errors.length) return refused();
  return { file: { questions, images: o.images }, errors, warnings };
}
