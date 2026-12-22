// Practice questions edited with one JSON file (Manage pack → Questions → Edit with JSON; the format is
// lib/questionEdit.ts).
//   questionEdit.topics: the bank's topics with how many questions each has, for the picker.
//   questionEdit.export: the questions of the chosen topics as an edit file, to change by hand or in an AI chat.
//   questionEdit.check:  what a file would change, or why it is refused (nothing is written).
//   questionEdit.apply:  the same checks again, then every change in one transaction (all or nothing).
// Edited questions keep their ids, so answers, stats, bookmarks, the Mistake log, plan links and mock slots stay.
// Questions with no "id" are added to the practice bank (one the bank already holds is used, not added again);
// "delete": true deletes one as Delete does (manage.ts removeQuestion: retired when it has history).
// The engine is the mock edit's (lib/mockEdit.ts, lib/db/queries/mockEdit.ts). Named queries (docs/STORAGE.md §2);
// tests: scripts/checks/questionEdit.ts.

import { guarded } from "@/lib/db/queries/restorePoints";
import { read, write } from "@/lib/db/queries/core";
import type { Sql } from "@/lib/db/sql";
import {
  BANK_SQL,
  removeQuestion,
  restoreQuestion,
  suspendQuestion,
  writeDetailAndTags,
} from "@/lib/db/queries/manage";
import {
  addQuestion,
  loadQuestions,
  mergeCopies,
  names,
  otherMocks,
  rowsOf,
  topicFor,
} from "@/lib/db/queries/mockEdit";
import type { ExportQuestion } from "@/lib/manage";
import { imageHashes } from "@/lib/images";
import { changedFields, letterOf, marksAnswers, mergeQuestion, movedAnswers } from "@/lib/mockEdit";
import {
  QUESTION_EDIT_FORMAT,
  QUESTION_EDIT_VERSION,
  readQuestionEdit,
  EDIT_BANKS,
  type EditBank,
  type QuestionStatus,
} from "@/lib/questionEdit";
import { suspendLabel, type SuspendReason } from "@/lib/suspend";
import type { QuestionRow } from "@/types/tables";
import {
  PACK_FORMAT,
  PACK_VERSION,
  fileImageBytes,
  parseQuestionFile,
  questionHash,
  questionTexts,
  type FileImage,
  type FileQuestion,
  type QuestionParse,
} from "@/lib/questionFile";

/** The most questions one export holds: past this an AI chat can't hold them anyway. */
export const MAX_EDIT_EXPORT = 2000;
/** The most changed questions the preview lists one by one. */
const LIST_MAX = 300;
const MAX_ERRORS = 12;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** The ref a new question goes to the importer under (it has no id of its own). */
const NEW_REF = "__new-";
/** The importer numbers the questions it was given (edits first, then new ones): point its messages back at the
 *  question's place in the file. */
const inFile = (m: string, order: string[]) =>
  m.replace(/questions\[(\d+)\](?: \("[^"]*"\))?/g, (all, n: string) => order[Number(n)] ?? all);
const bankWhere = (bank: EditBank) => {
  if (!EDIT_BANKS.includes(bank)) throw new Error(`questionEdit: unknown bank "${bank}"`);
  return `q.retired_at IS NULL AND ${BANK_SQL[bank]}`;
};

export interface QuestionEditSummary {
  /** changed questions (at most LIST_MAX listed) and which fields change */
  edited: { id: string; where: string; fields: string[] }[];
  editedTotal: number;
  /** questions the file holds that don't change */
  unchanged: number;
  /** two saved copies that become one question: `drop` goes, its mocks and history move to `keep` */
  merged: { keep: string; drop: string; mocks: string[] }[];
  /** questions whose content changes, counted */
  changed: number;
  /** new questions that will be added (at most LIST_MAX listed): where in the file, and "subject › topic (type)" */
  added: number;
  addedList: { where: string; label: string }[];
  /** questions deleted ("delete": true), counted; their ids are in groups.deleted */
  deleted: number;
  /** suspension and bookmark changes, counted */
  suspended: number;
  restored: number;
  bookmarked: number;
  unbookmarked: number;
  /** the ids in each group of the preview (at most LIST_MAX each; the counts above are the totals): content changed,
   *  suspended (or a new reason), brought back, bookmarked (or a new note), bookmark removed */
  groups: Record<"changed" | "suspended" | "restored" | "bookmarked" | "unbookmarked" | "deleted", string[]>;
  /** true when the file changes nothing */
  nothing: boolean;
}
interface Work {
  images: FileImage[];
  adds: { q: FileQuestion; hash: string }[];
  deletes: string[];
  edits: { id: string; q: FileQuestion; hash: string }[];
  merges: { drop: string; keep: string }[];
  status: StatusOp[];
}
/** One question's suspension and bookmark change: only the parts set change. */
interface StatusOp {
  id: string;
  suspend?: { reason: SuspendReason; of: string | null; links: "new" | "keep" } | { restore: string | null };
  bookmark?: { on: false } | { on: true; note: string | null };
}
type SavedStatus = Pick<
  QuestionRow,
  "suspended_at" | "suspend_reason" | "suspend_of" | "suspended_links" | "bookmarked_at" | "bookmark_note"
>;

/** What a file's status fields change for a question as saved: the work, the change in words for the preview, and
 *  the reason it is refused (a new repeat with no "duplicate_of"). Whether duplicate_of exists is checked apart. */
function statusChange(
  id: string,
  row: SavedStatus,
  st: QuestionStatus,
): { op: StatusOp | null; words: string[]; error: string | null } {
  const op: StatusOp = { id };
  const words: string[] = [];
  const was = row.suspended_at !== null ? row.suspend_reason : null;
  // the reason after the edit: the file's, or the saved one when the file leaves "suspended" out
  const reason = st.suspended !== undefined ? st.suspended : (was as SuspendReason | null);
  if (st.of !== undefined && reason !== "duplicate")
    return {
      op: null,
      words,
      error: `"duplicate_of" goes only with a question suspended as "duplicate" (this one ${reason ? `is suspended as "${reason}"` : "isn't suspended"}).`,
    };
  const of = reason === "duplicate" ? (st.of ?? (was === "duplicate" ? row.suspend_of : null)) : null;
  if (reason === "duplicate" && was !== "duplicate" && !of)
    return {
      op: null,
      words,
      error: `a question suspended as "duplicate" needs "duplicate_of": the id of the question it repeats.`,
    };
  if (reason === null && row.suspended_at !== null) {
    op.suspend = { restore: row.suspended_links };
    words.push("brought back");
  } else if (reason !== null && row.suspended_at === null) {
    op.suspend = { reason, of, links: "new" };
    words.push(`suspended (${suspendLabel(reason)}${of ? ` of ${of}` : ""})`);
  } else if (reason !== null && (reason !== was || of !== row.suspend_of)) {
    op.suspend = { reason, of, links: "keep" };
    words.push(
      reason !== was
        ? `suspend reason: ${suspendLabel(reason)}${of ? ` of ${of}` : ""}`
        : `repeat of ${of ?? "(none)"}`,
    );
  }
  const had = row.bookmarked_at !== null;
  const on = st.bookmarked ?? (st.note ? true : had);
  const note = on ? (st.note !== undefined ? st.note : had ? row.bookmark_note : null) : null;
  if (!on && had) {
    op.bookmark = { on: false };
    words.push("bookmark removed");
  } else if (on && !had) {
    op.bookmark = { on: true, note };
    words.push(note ? "bookmarked with a note" : "bookmarked");
  } else if (on && note !== row.bookmark_note) {
    op.bookmark = { on: true, note };
    words.push(note ? "bookmark note" : "bookmark note removed");
  }
  return { op: words.length ? op : null, words, error: null };
}
type Plan =
  | { ok: false; errors: string[]; warnings: string[] }
  | { ok: true; warnings: string[]; summary: QuestionEditSummary; work: Work };

/** Checks an edit file against the bank and works out every change. Writes nothing. */
function planQuestionEdit(sql: Sql, text: string): Plan {
  const r = readQuestionEdit(text);
  if (!r.file) return { ok: false, errors: r.errors, warnings: r.warnings };
  const f = r.file;
  const warnings = [...r.warnings];
  const errors: string[] = [];
  const err = (m: string) => {
    if (errors.length < MAX_ERRORS) errors.push(m);
    else if (errors.length === MAX_ERRORS) errors.push("…and more. Fix these first.");
  };
  const refused = (): Plan => ({ ok: false, errors, warnings });

  // ----- questions to delete: they must exist, and nothing else in the file may lean on them -----
  const gone = new Set(f.deleted.map((d) => d.id));
  for (const d of f.deleted)
    if (!sql.get("SELECT 1 FROM questions WHERE id = ? AND retired_at IS NULL", [d.id]))
      err(`${d.where}: no question in your bank has this id (it may be deleted already).`);
  for (const e of f.questions)
    if (e.status.of !== undefined && gone.has(e.status.of))
      err(`${e.where}.duplicate_of: "${e.status.of}" is deleted by this same file. Point it at a question that stays.`);
  if (errors.length) return refused();

  // ----- the saved versions -----
  const current = loadQuestions(
    sql,
    f.questions.map((e) => e.id),
  );
  for (const e of f.questions) {
    const c = current.get(e.id);
    if (!c) {
      err(`${e.where}: no question in your bank has this id (it was deleted, or the file comes from another browser).`);
      continue;
    }
    if (e.fields.type !== undefined && String(e.fields.type).toLowerCase() !== c.question.type)
      err(
        `${e.where}: a question keeps its type ("${c.question.type}"). To change it, add the new version with **Upload** and delete this one.`,
      );
    if (e.fields.pool !== undefined && String(e.fields.pool).toLowerCase() !== c.question.pool)
      err(`${e.where}: "pool" can't change here (it is "${c.question.pool}").`);
  }
  if (errors.length) return refused();

  // every question, edited and new, through the importer's own checks ("practice" so mock-only ones don't warn; an
  // edited question keeps its pool). Edits go first, so of two that come out the same the one kept is a saved one.
  const saved = rowsOf(f.questions.map((e) => current.get(e.id)!));
  const asPractice = (q: Record<string, unknown>) => ({ ...q, pool: "practice" });
  const newRef = (k: number) => `${NEW_REF}${k}`;
  const order = [...f.questions.map((e) => e.where), ...f.added.map((a) => a.where)];
  const all = [
    ...f.questions.map((e, i) => asPractice(mergeQuestion(saved[i], e.fields))),
    ...f.added.map((a, k) => ({ ...asPractice(a.fields), id: newRef(k) })),
  ];
  // (a file that only deletes has no questions to check: the importer would refuse it as empty)
  const parsed: QuestionParse = all.length
    ? parseQuestionFile({
        format: PACK_FORMAT,
        version: PACK_VERSION,
        name: "Question edit",
        questions: all,
        images: f.images,
      })
    : {
        file: { name: "Question edit", images: [], questions: [], mocks: [], merged: {}, bankRefs: [] },
        errors: [],
        warnings: [],
      };
  if (!parsed.file) return { ok: false, errors: parsed.errors.map((e) => inFile(e, order)), warnings };
  warnings.push(
    ...parsed.warnings
      .filter((w) => !/repeat another one in this file|aren't in this file\. They show/.test(w))
      .map((w) => inFile(w, order)),
  );
  const byRef = new Map(parsed.file.questions.map((q) => [q.ref!, q]));
  // two questions of the file that came out the same: a later saved copy merges into the earlier one; a new question
  // the same as one in the file isn't added
  const mergedInto = new Map<string, string>();
  const sameNew = new Set<string>();
  for (const [drop, keep] of Object.entries(parsed.file.merged))
    if (drop.startsWith(NEW_REF)) sameNew.add(drop);
    else mergedInto.set(drop, keep);

  // the saved versions, checked the same way, to see what really changes
  const before = parseQuestionFile({
    format: PACK_FORMAT,
    version: PACK_VERSION,
    name: "Saved",
    questions: saved.map(asPractice),
  });
  const beforeByRef = new Map((before.file?.questions ?? []).map((q) => [q.ref!, q]));

  let changed: { id: string; where: string; q: FileQuestion; fields: string[]; hash: string }[] = [];
  const statusOf = new Map(f.questions.map((e) => [e.id, statusChange(e.id, current.get(e.id)!.question, e.status)]));
  for (const e of f.questions) {
    const st = statusOf.get(e.id)!;
    if (st.error) err(`${e.where}: ${st.error}`);
    else if (
      e.status.of !== undefined &&
      !sql.get("SELECT 1 FROM questions WHERE id = ? AND retired_at IS NULL", [e.status.of])
    )
      err(`${e.where}.duplicate_of: no question in your bank has the id "${e.status.of}".`);
  }
  if (errors.length) return refused();
  for (const e of f.questions) {
    if (mergedInto.has(e.id)) continue;
    const q = byRef.get(e.id)!;
    const old = beforeByRef.get(e.id);
    const fields = old ? changedFields(old, q) : ["everything (its saved copy fails today's checks)"];
    if (fields.length) changed.push({ id: e.id, where: e.where, q, fields, hash: questionHash(q) });
  }
  // options rewritten without "answer": refused when the saved letter now holds a different option (lib/mockEdit.ts)
  for (const e of f.questions) {
    if (!("options" in e.fields) || "answer" in e.fields) continue;
    const old = beforeByRef.get(e.id);
    const q = byRef.get(e.id);
    if (!old || !q || (old.type !== "mcq" && old.type !== "msq") || (q.type !== "mcq" && q.type !== "msq")) continue;
    const moved = movedAnswers(old.options, q.options, old.type === "mcq" ? [old.correct] : old.correct);
    if (moved.length) {
      const i = moved[0];
      err(
        `${e.where}: the options changed but "answer" wasn't given, and the right answer ${letterOf(i)} was "${old.options[i]}" but is now ${i < q.options.length ? `"${q.options[i]}"` : "gone"}. Give "answer" for this question.`,
      );
    }
  }
  if (errors.length) return refused();

  // a change that makes a question the same as one outside the file: it becomes that question
  const newHash = new Map(changed.map((c) => [c.id, c.hash]));
  for (const c of changed) {
    const others = sql
      .all<{
        id: string;
      }>("SELECT id FROM questions WHERE content_hash = ? AND type = ? AND retired_at IS NULL AND id <> ? LIMIT 5", [
        c.hash,
        c.q.type,
        c.id,
      ])
      .filter((o) => !gone.has(o.id) && !mergedInto.has(o.id) && (!newHash.has(o.id) || newHash.get(o.id) === c.hash));
    if (others.length) {
      const keep = others[0].id;
      for (const [d, k] of mergedInto) if (k === c.id) mergedInto.set(d, keep);
      mergedInto.set(c.id, keep);
    }
  }
  changed = changed.filter((c) => !mergedInto.has(c.id));
  const merges = [...mergedInto].map(([drop, keep]) => ({ drop, keep }));

  // new questions: one the bank already holds (as it will be after the edits) isn't added again
  const adds: (Work["adds"][number] & { where: string })[] = [];
  f.added.forEach((a, k) => {
    const ref = newRef(k);
    if (sameNew.has(ref)) {
      warnings.push(`${a.where} is the same as another question in this file, so it isn't added.`);
      return;
    }
    const q = byRef.get(ref)!;
    const hash = questionHash(q);
    const old = sql
      .all<{
        id: string;
      }>("SELECT id FROM questions WHERE content_hash = ? AND type = ? AND retired_at IS NULL LIMIT 5", [hash, q.type])
      .find((o) => !newHash.has(o.id) && !mergedInto.has(o.id) && !gone.has(o.id));
    const edited = changed.find((c) => c.hash === hash && c.q.type === q.type);
    const already = old?.id ?? edited?.id;
    if (already) warnings.push(`${a.where} is already in your bank as ${already}, so it isn't added.`);
    else if (adds.some((x) => x.hash === hash && x.q.type === q.type))
      warnings.push(`${a.where} is the same as another question in this file, so it isn't added.`);
    else adds.push({ q, hash, where: a.where });
  });
  // what deleting reaches
  const kept = f.deleted.filter(
    (d) =>
      sql.get<{ n: number }>(
        `SELECT EXISTS (SELECT 1 FROM question_answers WHERE question_id = ?1)
            OR EXISTS (SELECT 1 FROM mock_attempt_items WHERE question_id = ?1)
            OR EXISTS (SELECT 1 FROM plan_question_ticks WHERE question_id = ?1) AS n`,
        [d.id],
      )!.n === 1,
  ).length;
  if (f.deleted.length)
    warnings.push(
      `${plural(f.deleted.length, "question is", "questions are")} deleted: taken out of every mock test and plan day they aren't ticked on.${kept ? ` ${plural(kept, "of them has", "of them have")} past answers or ticks, so ${kept === 1 ? "it is" : "they are"} kept hidden and your stats stay.` : ""} This can't be undone from here.`,
    );
  const codeAdds = adds.filter((a) => a.q.type === "code").length;
  if (codeAdds && codeAdds < adds.length)
    warnings.push(
      `${plural(codeAdds, "new question is a", "new questions are")} "code" ${codeAdds === 1 ? "question" : "questions"}: ${codeAdds === 1 ? "it shows" : "they show"} under Programming, the rest under Practice.`,
    );
  // suspension and bookmark: a copy that merges away goes, so its own changes can't be made
  const status: StatusOp[] = [];
  for (const e of f.questions) {
    const s = statusOf.get(e.id)!;
    if (!s.op) continue;
    if (mergedInto.has(e.id))
      warnings.push(
        `${e.where} merges into ${mergedInto.get(e.id)}, so its ${s.words.join(", ")} change isn't made. Set it on ${mergedInto.get(e.id)} instead.`,
      );
    else status.push(s.op);
  }
  const statusIds = new Set(status.map((o) => o.id));
  const contentIds = new Set(changed.map((c) => c.id));
  const unchanged = f.questions.filter(
    (e) => !mergedInto.has(e.id) && !contentIds.has(e.id) && !statusIds.has(e.id),
  ).length;
  // the preview's list: content fields, then the status changes
  const listed = new Map<string, { id: string; where: string; fields: string[] }>();
  for (const e of f.questions) {
    if (mergedInto.has(e.id)) continue;
    const fields = [
      ...(changed.find((c) => c.id === e.id)?.fields ?? []),
      ...(statusIds.has(e.id) ? statusOf.get(e.id)!.words : []),
    ];
    if (fields.length) listed.set(e.id, { id: e.id, where: e.where, fields });
  }
  const suspendedNow = status.filter((o) => o.suspend && "reason" in o.suspend && o.suspend.links === "new").length;
  if (suspendedNow)
    warnings.push(
      `${plural(suspendedNow, "question is", "questions are")} suspended: dimmed in practice, taken off every plan day (put back when brought back) and left out of your stats until then.`,
    );

  // what else the changes reach
  const inMocks = changed.flatMap((c) => otherMocks(sql, c.id, []));
  if (inMocks.length)
    warnings.push(
      `${plural(changed.filter((c) => otherMocks(sql, c.id, []).length).length, "changed question is", "changed questions are")} also in mock tests (${names([...new Set(inMocks)])}): the change shows there too.`,
    );
  const answered = changed.filter(
    (c) => marksAnswers(c.fields) && sql.get("SELECT 1 FROM question_answers WHERE question_id = ? LIMIT 1", [c.id]),
  );
  if (answered.length)
    warnings.push(
      `${plural(answered.length, "question whose answer changes was", "questions whose answer changes were")} answered before: those past answers keep the result they got then.`,
    );
  // pictures the texts use that are neither in the file nor in the bank
  const carried = new Set(parsed.file.images.map((im) => im.hash));
  const used = imageHashes([...changed, ...adds].map((c) => c.q).flatMap(questionTexts));
  const missing = used.filter((h) => !carried.has(h) && !sql.get("SELECT 1 FROM images WHERE hash = ?", [h]));
  if (missing.length)
    warnings.push(
      `${plural(missing.length, "picture")} the questions use ${missing.length === 1 ? "isn't" : "aren't"} in your bank or in this file; ${missing.length === 1 ? "it shows" : "they show"} as missing.`,
    );

  const summary: QuestionEditSummary = {
    edited: [...listed.values()].slice(0, LIST_MAX),
    editedTotal: listed.size,
    unchanged,
    merged: merges.map((m) => ({ ...m, mocks: otherMocks(sql, m.drop, []) })),
    changed: changed.length,
    added: adds.length,
    deleted: f.deleted.length,
    addedList: adds
      .slice(0, LIST_MAX)
      .map((a) => ({ where: a.where.replace(/ \(new\)$/, ""), label: `${a.q.subject} › ${a.q.topic} (${a.q.type})` })),
    suspended: status.filter((o) => o.suspend && "reason" in o.suspend).length,
    restored: status.filter((o) => o.suspend && "restore" in o.suspend).length,
    bookmarked: status.filter((o) => o.bookmark?.on).length,
    unbookmarked: status.filter((o) => o.bookmark && !o.bookmark.on).length,
    groups: {
      changed: changed.map((c) => c.id),
      suspended: status.filter((o) => o.suspend && "reason" in o.suspend).map((o) => o.id),
      restored: status.filter((o) => o.suspend && "restore" in o.suspend).map((o) => o.id),
      bookmarked: status.filter((o) => o.bookmark?.on).map((o) => o.id),
      unbookmarked: status.filter((o) => o.bookmark && !o.bookmark.on).map((o) => o.id),
      deleted: f.deleted.map((d) => d.id),
    },
    nothing: !changed.length && !merges.length && !status.length && !adds.length && !f.deleted.length,
  };
  for (const k of Object.keys(summary.groups) as (keyof typeof summary.groups)[])
    summary.groups[k] = summary.groups[k].slice(0, LIST_MAX);
  return {
    ok: true,
    warnings: [...new Set(warnings)],
    summary,
    work: {
      images: parsed.file.images,
      adds: adds.map(({ q, hash }) => ({ q, hash })),
      deletes: f.deleted.map((d) => d.id),
      edits: changed.map((c) => ({ id: c.id, q: c.q, hash: c.hash })),
      merges,
      status,
    },
  };
}

/** Questions as rows of an edit file, with their suspension and bookmark (left out when not suspended / bookmarked). */
function withStatus(qs: (ExportQuestion & { question: QuestionRow })[]): Record<string, unknown>[] {
  return rowsOf(qs).map((row, i) => {
    const q = qs[i].question;
    return {
      ...row,
      ...(q.suspended_at !== null ? { suspended: q.suspend_reason ?? "other" } : {}),
      ...(q.suspend_of ? { duplicate_of: q.suspend_of } : {}),
      ...(q.bookmarked_at !== null ? { bookmarked: true, bookmark_note: q.bookmark_note } : {}),
    };
  });
}

const QUESTION_TABLES = [
  "questions",
  "question_mcq",
  "question_msq",
  "question_nat",
  "question_str",
  "question_code",
  "question_tags",
  "tags",
  "topics",
  "subjects",
] as const;

export const questionEditQueries = {
  /** The bank's topics that have questions, in the Topics tab's order, with how many each has. */
  "questionEdit.topics": read(["questions", "topics", "subjects"], (sql, p: { bank: EditBank }) =>
    sql.all<{ id: string; name: string; subject_name: string; questions: number }>(
      `SELECT t.id, t.name, s.name AS subject_name, count(*) AS questions
       FROM questions q JOIN topics t ON t.id = q.topic_id JOIN subjects s ON s.id = t.subject_id
       WHERE ${bankWhere(p.bank)} GROUP BY t.id ORDER BY s.position, s.name, t.position, t.name LIMIT 2000`,
    ),
  ),

  /** The bank's questions in the chosen topics as an "orbit-question-edit" file, each in full with its id (at most
   *  MAX_EDIT_EXPORT; `total` says how many there are). Pictures stay in the bank (img: links keep working). */
  "questionEdit.export": read([...QUESTION_TABLES], (sql, p: { bank: EditBank; topicIds: string[] }) => {
    const topics = p.topicIds.slice(0, 2000);
    if (!topics.length)
      return { file: { format: QUESTION_EDIT_FORMAT, version: QUESTION_EDIT_VERSION, questions: [] }, total: 0 };
    const marks = topics.map(() => "?").join(", ");
    const where = `${bankWhere(p.bank)} AND q.topic_id IN (${marks})`;
    const total = sql.get<{ n: number }>(`SELECT count(*) AS n FROM questions q WHERE ${where}`, topics)!.n;
    const ids = sql
      .all<{ id: string }>(
        `SELECT q.id FROM questions q JOIN topics t ON t.id = q.topic_id JOIN subjects s ON s.id = t.subject_id
         WHERE ${where} ORDER BY s.position, s.name, t.position, t.name, q.created_at, q.rowid
         LIMIT ${MAX_EDIT_EXPORT}`,
        topics,
      )
      .map((r) => r.id);
    const qs = loadQuestions(sql, ids);
    return {
      file: {
        format: QUESTION_EDIT_FORMAT,
        version: QUESTION_EDIT_VERSION,
        questions: withStatus(
          ids.map((id) => qs.get(id)).filter((q): q is ExportQuestion & { question: QuestionRow } => !!q),
        ),
      },
      total,
    };
  }),

  /** What an edit file would change (lib/questionEdit.ts), or why it is refused. Writes nothing. */
  "questionEdit.check": read(
    [
      ...QUESTION_TABLES,
      "mocks",
      "mock_sections",
      "mock_items",
      "question_answers",
      "mock_attempt_items",
      "plan_question_ticks",
      "images",
    ],
    (sql, p: { text: string }) => {
      const plan = planQuestionEdit(sql, p.text);
      return plan.ok
        ? { ok: true as const, warnings: plan.warnings, summary: plan.summary }
        : { ok: false as const, errors: plan.errors, warnings: plan.warnings };
    },
  ),

  /** Applies an edit file: checked again first, then every change in this one transaction; on any problem nothing
   *  is written. Questions keep their ids; repeated copies merge (lib/db/queries/mockEdit.ts mergeCopies). */
  "questionEdit.apply": guarded(
    "editing questions with JSON",
    write(
      [
        "images",
        ...QUESTION_TABLES,
        "question_images",
        "mock_items",
        "mock_attempt_items",
        "question_answers",
        "question_stats",
        "plan_day_questions",
        "plan_question_ticks",
        "plan_days",
      ],
      (sql, p: { text: string }) => {
        const plan = planQuestionEdit(sql, p.text);
        if (!plan.ok) return { ok: false as const, errors: plan.errors, warnings: plan.warnings };
        const { work, summary } = plan;
        if (summary.nothing) return { ok: false as const, errors: ["This file changes nothing."], warnings: [] };
        const now = Date.now();
        for (const im of work.images)
          sql.run(
            "INSERT OR IGNORE INTO images (hash, mime, width, height, added_at, bytes) VALUES (?, ?, ?, ?, ?, ?)",
            [im.hash, im.mime, im.width, im.height, now, fileImageBytes(im)],
          );
        for (const { id, q, hash } of work.edits) {
          sql.run(
            `UPDATE questions SET topic_id = ?, marks = ?, negative_marks = ?, difficulty = ?, stem = ?, explanation = ?,
             content_hash = ?, updated_at = ? WHERE id = ?`,
            [
              topicFor(sql, q.subject, q.topic),
              q.marks,
              q.negative_marks,
              q.difficulty,
              q.stem,
              q.explanation,
              hash,
              now,
              id,
            ],
          );
          writeDetailAndTags(sql, id, q);
        }
        for (const { drop, keep } of work.merges) mergeCopies(sql, drop, keep, now);
        for (const { q, hash } of work.adds) addQuestion(sql, q, hash, "practice", now);
        for (const o of work.status) {
          if (o.suspend && "restore" in o.suspend) restoreQuestion(sql, o.id, o.suspend.restore);
          else if (o.suspend?.links === "new") suspendQuestion(sql, o.id, o.suspend.reason, o.suspend.of);
          else if (o.suspend)
            sql.run("UPDATE questions SET suspend_reason = ?, suspend_of = ? WHERE id = ?", [
              o.suspend.reason,
              o.suspend.of,
              o.id,
            ]);
          if (o.bookmark?.on)
            sql.run("UPDATE questions SET bookmarked_at = coalesce(bookmarked_at, ?), bookmark_note = ? WHERE id = ?", [
              now,
              o.bookmark.note,
              o.id,
            ]);
          else if (o.bookmark)
            sql.run("UPDATE questions SET bookmarked_at = NULL, bookmark_note = NULL WHERE id = ?", [o.id]);
        }
        for (const id of work.deletes) removeQuestion(sql, id, now);
        return {
          ok: true as const,
          edited: work.edits.length,
          added: work.adds.length,
          deleted: work.deletes.length,
          merged: work.merges.length,
          suspended: summary.suspended,
          restored: summary.restored,
          bookmarked: summary.bookmarked,
          unbookmarked: summary.unbookmarked,
        };
      },
    ),
  ),
};
