// Mock tests edited with one JSON file (Manage pack → Mock tests → Edit with JSON; the format is lib/mockEdit.ts).
//   mockEdit.export: the chosen mocks as an edit file, to change by hand or in an AI chat.
//   mockEdit.check:  what a file would change, or why it is refused (nothing is written).
//   mockEdit.apply:  the same checks again, then every change in one transaction (all or nothing).
// Edited questions keep their ids, so answers, stats, bookmarks, the Mistake log and plan links stay with them.
// Named queries (docs/STORAGE.md §2); tests: scripts/checks/mockEdit.ts.

import { guarded } from "@/lib/db/queries/restorePoints";
import { read, write } from "@/lib/db/queries/core";
import { decode, insertSql } from "@/lib/db/codec";
import type { Sql, TableName } from "@/lib/db/sql";
import { DETAIL_TABLE } from "@/lib/db/queries/question";
import { removeQuestion, writeDetailAndTags } from "@/lib/db/queries/manage";
import { exportFile, type ExportQuestion } from "@/lib/manage";
import { imageHashes } from "@/lib/images";
import {
  MOCK_EDIT_FORMAT,
  MOCK_EDIT_VERSION,
  changedFields,
  duration,
  letterOf,
  marksAnswers,
  movedAnswers,
  mergeQuestion,
  readMockEdit,
  relabel,
} from "@/lib/mockEdit";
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
import type { QuestionDetail } from "@/lib/questions";
import type { QuestionPool, QuestionRow } from "@/types/tables";

const rid = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
/** The most mocks one export holds (the Mock tests tab lists at most 200). */
const MAX_MOCKS = 200;
/** The most changed questions the preview lists one by one. */
const LIST_MAX = 300;
const MAX_ERRORS = 12;

interface BankMock {
  id: string;
  name: string;
  minutes: number;
  instructions: string | null;
  full_screen: boolean;
  sections: { id: number; name: string; minutes: number | null; questions: string[] }[];
}

/** A mock that isn't retired, with its sections and questions in exam order; null when gone. */
function loadMock(sql: Sql, id: string): BankMock | null {
  const m = sql.get<{ id: string; name: string; minutes: number; instructions: string | null; full_screen: number }>(
    "SELECT id, name, minutes, instructions, full_screen FROM mocks WHERE id = ? AND retired_at IS NULL",
    [id],
  );
  if (!m) return null;
  const sections = sql
    .all<{
      id: number;
      name: string;
      minutes: number | null;
    }>("SELECT id, name, minutes FROM mock_sections WHERE mock_id = ? ORDER BY position, id LIMIT 100", [id])
    .map((s) => ({
      ...s,
      questions: sql
        .all<{ id: string }>(
          `SELECT i.question_id AS id FROM mock_items i JOIN questions q ON q.id = i.question_id
           WHERE i.section_id = ? AND q.retired_at IS NULL ORDER BY i.position, i.question_id LIMIT 2000`,
          [s.id],
        )
        .map((r) => r.id),
    }));
  return { ...m, full_screen: m.full_screen === 1, sections };
}

/** These questions (not retired) as the export reads them, by id. */
export function loadQuestions(sql: Sql, ids: string[]): Map<string, ExportQuestion & { question: QuestionRow }> {
  const out = new Map<string, ExportQuestion & { question: QuestionRow }>();
  for (const id of new Set(ids)) {
    const row = sql.get<QuestionRow & { subject: string; topic: string }>(
      `SELECT q.*, s.name AS subject, t.name AS topic FROM questions q JOIN topics t ON t.id = q.topic_id
       JOIN subjects s ON s.id = t.subject_id WHERE q.id = ? AND q.retired_at IS NULL`,
      [id],
    );
    if (!row) continue;
    const d = sql.get(`SELECT * FROM ${DETAIL_TABLE[row.type]} WHERE question_id = ?`, [id]);
    if (!d) continue;
    const tags = sql
      .all<{
        name: string;
      }>(
        "SELECT t.name FROM question_tags qt JOIN tags t ON t.id = qt.tag_id WHERE qt.question_id = ? ORDER BY t.name LIMIT 20",
        [id],
      )
      .map((t) => t.name);
    out.set(id, {
      id,
      subject: row.subject,
      topic: row.topic,
      question: row,
      detail: decode<QuestionDetail>(DETAIL_TABLE[row.type], d),
      tags,
    });
  }
  return out;
}

/** Questions as rows of an edit file (exportFile's rows; "pool" left out: it never changes here). */
export function rowsOf(qs: ExportQuestion[]): Record<string, unknown>[] {
  return (exportFile("x", qs, []).questions as Record<string, unknown>[]).map((r) => {
    const row = { ...r };
    delete row.pool;
    return row;
  });
}

/** The live mocks (not in `skip`) a question is in, by name. */
export function otherMocks(sql: Sql, id: string, skip: string[]): string[] {
  return sql
    .all<{ name: string; id: string }>(
      `SELECT DISTINCT m.id, m.name FROM mock_items i JOIN mock_sections ms ON ms.id = i.section_id
       JOIN mocks m ON m.id = ms.mock_id WHERE i.question_id = ? AND m.retired_at IS NULL LIMIT 50`,
      [id],
    )
    .filter((m) => !skip.includes(m.id))
    .map((m) => m.name);
}

/** "a", "a and b", "a, b and 3 more". */
export function names(list: string[]): string {
  const q = list.map((n) => `"${n}"`);
  if (q.length <= 2) return q.join(" and ");
  return q.length === 3 ? `${q[0]}, ${q[1]} and ${q[2]}` : `${q[0]}, ${q[1]} and ${q.length - 2} more`;
}
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One mock's line in the preview. */
export interface MockEditMock {
  id: string | null;
  name: string;
  /** what changes in its details and layout, in words */
  changes: string[];
  /** questions after the edit */
  questions: number;
  added: number;
  dropped: number;
  /** changed questions that are in it */
  edited: number;
}
export interface MockEditSummary {
  mocks: MockEditMock[];
  /** changed questions (at most LIST_MAX listed) and which fields change */
  edited: { id: string; where: string; fields: string[] }[];
  editedTotal: number;
  /** edited questions the file holds that don't change */
  unchanged: number;
  /** new questions saved */
  added: number;
  /** new questions that are already in the bank: the bank's copy is used */
  reused: number;
  /** mock-only questions that leave every mock: moved to Practice, or deleted when asked (see mockEdit.apply) */
  removed: number;
  /** two saved copies that become one question: `drop` goes, its mocks and history move to `keep` */
  merged: { keep: string; drop: string; mocks: string[] }[];
  /** true when the file changes nothing */
  nothing: boolean;
}

interface Layout {
  name: string;
  minutes: number | null;
  /** bank ids, or "new:<file id>" for a question this file adds */
  questions: string[];
}
interface MockWork {
  id: string | null;
  name: string;
  minutes: number;
  instructions: string | null;
  full_screen: boolean;
  /** true when name / minutes / instructions / full screen change */
  details: boolean;
  /** the new layout, when the file gives one */
  sections: Layout[] | null;
}
interface Work {
  images: FileImage[];
  edits: { id: string; q: FileQuestion; hash: string }[];
  adds: { ref: string; q: FileQuestion; hash: string }[];
  mocks: MockWork[];
  remove: string[];
  merges: { drop: string; keep: string }[];
}
type Plan =
  | { ok: false; errors: string[]; warnings: string[] }
  | { ok: true; warnings: string[]; summary: MockEditSummary; work: Work };

/** Checks an edit file against the bank and works out every change. Writes nothing. */
function planMockEdit(sql: Sql, text: string): Plan {
  const r = readMockEdit(text);
  if (!r.file) return { ok: false, errors: r.errors, warnings: r.warnings };
  const f = r.file;
  const warnings = [...r.warnings];
  const errors: string[] = [];
  const err = (m: string) => {
    if (errors.length < MAX_ERRORS) errors.push(m);
    else if (errors.length === MAX_ERRORS) errors.push("…and more. Fix these first.");
  };
  const refused = (): Plan => ({ ok: false, errors, warnings });

  // ----- the mocks it names -----
  const bank = new Map<string, BankMock>();
  for (const m of f.mocks)
    if (m.id) {
      const b = loadMock(sql, m.id);
      if (!b)
        err(
          `${m.where}: no mock test has this id (it was deleted, or the file comes from another browser). To add it as a new mock, leave "id" out.`,
        );
      else bank.set(m.id, b);
    }
  if (errors.length) return refused();
  const listed = [...bank.keys()];

  // ----- edited questions: their saved versions -----
  const current = loadQuestions(
    sql,
    f.questions.map((e) => e.id),
  );
  for (const e of f.questions) {
    const c = current.get(e.id);
    if (!c) {
      err(`${e.where}: no question in your bank has this id.`);
      continue;
    }
    if (e.fields.type !== undefined && String(e.fields.type).toLowerCase() !== c.question.type)
      err(
        `${e.where}: a question keeps its type ("${c.question.type}"). To change it, take it out of its section and add a new question in "new_questions".`,
      );
    if (e.fields.pool !== undefined && String(e.fields.pool).toLowerCase() !== c.question.pool)
      err(`${e.where}: "pool" can't change here (it is "${c.question.pool}").`);
  }
  if (errors.length) return refused();

  // every question, old and new, through the importer's own checks ("practice" here only so the importer doesn't
  // warn about mock questions no mock uses; the real pool is kept apart)
  const saved = rowsOf(f.questions.map((e) => current.get(e.id)!));
  const asPractice = (q: Record<string, unknown>) => ({ ...q, pool: "practice" });
  const all = [
    ...f.questions.map((e, i) => asPractice(mergeQuestion(saved[i], e.fields))),
    ...f.newQuestions.map(asPractice),
  ];
  // (with no questions at all the importer would refuse the file as empty: only the mocks change then)
  const parsed: QuestionParse = all.length
    ? parseQuestionFile({
        format: PACK_FORMAT,
        version: PACK_VERSION,
        name: "Mock edit",
        questions: all,
        images: f.images,
      })
    : {
        file: { name: "Mock edit", images: [], questions: [], mocks: [], merged: {}, bankRefs: [] },
        errors: [],
        warnings: [],
      };
  if (!parsed.file) return { ok: false, errors: parsed.errors.map((e) => relabel(e, f.questions.length)), warnings };
  warnings.push(
    ...parsed.warnings.filter((w) => !/repeat another one in this file|aren't in this file\. They show/.test(w)),
  );
  const byRef = new Map(parsed.file.questions.map((q) => [q.ref!, q]));
  const editIds = new Set(f.questions.map((e) => e.id));
  // two questions of the file that came out the same (edits come first in the list, so the one kept is the earlier):
  // two saved copies become one question (the later one's mocks, answers and plan links move to the one kept); a new
  // question the same as an edited one is that question; two new ones are added once
  const sameAs: Record<string, string> = {}; // dropped new question → the new one kept
  const mergedInto = new Map<string, string>(); // dropped saved copy, or new question → the saved question kept
  for (const [dropped, kept] of Object.entries(parsed.file.merged)) {
    if (editIds.has(kept)) mergedInto.set(dropped, kept);
    else sameAs[dropped] = kept;
  }

  // the saved versions, checked the same way, to see what really changes
  const before = parseQuestionFile({
    format: PACK_FORMAT,
    version: PACK_VERSION,
    name: "Saved",
    questions: saved.map(asPractice),
  });
  const beforeByRef = new Map((before.file?.questions ?? []).map((q) => [q.ref!, q]));

  let changed: { id: string; where: string; q: FileQuestion; fields: string[]; hash: string }[] = [];
  let unchanged = 0;
  for (const e of f.questions) {
    if (mergedInto.has(e.id)) continue;
    const q = byRef.get(e.id)!;
    const old = beforeByRef.get(e.id);
    const fields = old ? changedFields(old, q) : ["everything (its saved copy fails today's checks)"];
    if (fields.length) changed.push({ id: e.id, where: e.where, q, fields, hash: questionHash(q) });
    else unchanged++;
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
      .filter((o) => !mergedInto.has(o.id) && (!newHash.has(o.id) || newHash.get(o.id) === c.hash));
    // the same as a question outside the file (another mock, or Practice): it becomes that question, as above
    if (others.length) {
      const keep = others[0].id;
      for (const [d, k] of mergedInto) if (k === c.id) mergedInto.set(d, keep);
      mergedInto.set(c.id, keep);
    }
  }
  changed = changed.filter((c) => !mergedInto.has(c.id));
  const merges = [...mergedInto].filter(([drop]) => editIds.has(drop)).map(([drop, keep]) => ({ drop, keep }));
  const keptIds = new Set(mergedInto.values());
  /** A saved question's id after the merges. */
  const canon = (id: string) => (editIds.has(id) ? (mergedInto.get(id) ?? id) : id);

  // ----- new questions: a copy already in the bank is used instead -----
  const reusedAs = new Map<string, string>(); // file id → bank id
  const adds: Work["adds"] = [];
  f.newQuestions.forEach((raw, k) => {
    const ref = String(raw.id);
    if (sameAs[ref] || mergedInto.has(ref)) return;
    const q = byRef.get(ref)!;
    const hash = questionHash(q);
    const old = sql
      .all<{
        id: string;
      }>("SELECT id FROM questions WHERE content_hash = ? AND type = ? AND retired_at IS NULL LIMIT 5", [hash, q.type])
      .find((o) => !newHash.has(o.id));
    if (old) {
      reusedAs.set(ref, old.id);
      warnings.push(`new_questions[${k}] ("${ref}") is already in your bank as ${old.id}; that copy is used.`);
    } else adds.push({ ref, q, hash });
  });
  const newRefs = new Set(f.newQuestions.map((q) => String(q.id)));
  /** A section's question id → a bank id or "new:<file id>". */
  const resolve = (r: string) => {
    if (mergedInto.has(r)) return mergedInto.get(r)!;
    if (!newRefs.has(r)) return r;
    const kept = sameAs[r] ?? r;
    return reusedAs.get(kept) ?? `new:${kept}`;
  };

  // ----- the layouts -----
  const work: MockWork[] = [];
  const finalSets = new Map<string, Set<string>>(); // listed mock id (or "new:<i>") → its questions after
  f.mocks.forEach((m, i) => {
    const base = m.id ? bank.get(m.id)! : null;
    const minutes = m.minutes ?? base!.minutes;
    let sections: Layout[] | null = null;
    if (m.sections) {
      const seen = new Set<string>();
      sections = m.sections.map((s, k) => {
        const sw = `${m.where}.sections[${k}]`;
        if (s.minutes !== null && s.minutes > minutes)
          err(`${sw}.minutes (${s.minutes}) is more than the whole test's ${minutes} minutes.`);
        const qs = s.questions.flatMap((raw) => {
          const id = resolve(raw);
          if (!newRefs.has(raw) && !sql.get("SELECT 1 FROM questions WHERE id = ? AND retired_at IS NULL", [id]))
            err(`${sw} lists "${raw}", which isn't in your bank or in "new_questions".`);
          if (seen.has(id)) {
            // two copies that become one question: the mock keeps it once, where it comes first
            if (keptIds.has(id)) return [];
            err(`${sw}: "${raw}" is the same question as another one in this mock (once per mock).`);
          }
          seen.add(id);
          return [id];
        });
        return { name: s.name, minutes: s.minutes, questions: qs };
      });
    } else if (base) {
      const longest = Math.max(0, ...base.sections.map((s) => s.minutes ?? 0));
      if (longest > minutes)
        err(`${m.where}.minutes: a section of this mock has its own ${longest} minutes, so the test can't be shorter.`);
    }
    const layout = sections ?? base!.sections;
    finalSets.set(m.id ?? `new:${i}`, new Set(layout.flatMap((s) => s.questions).map(canon)));
    const name = m.name ?? base!.name;
    const instructions = m.instructions !== undefined ? m.instructions : (base?.instructions ?? null);
    const full_screen = m.full_screen ?? base?.full_screen ?? true;
    work.push({
      id: m.id,
      name,
      minutes,
      instructions,
      full_screen,
      details:
        !base ||
        name !== base.name ||
        minutes !== base.minutes ||
        instructions !== base.instructions ||
        full_screen !== base.full_screen,
      sections,
    });
  });
  if (errors.length) return refused();

  // every changed question must stay in a mock this file lists
  const inListed = (id: string) => [...finalSets.values()].some((s) => s.has(id));
  for (const c of changed)
    if (!inListed(c.id)) {
      const where = otherMocks(sql, c.id, []);
      err(
        `${c.where} changes a question that isn't in any mock test this file lists${where.length ? ` (it is in ${names(where)})` : ""}. Add that mock to "mocks", or leave the question out.`,
      );
    }
  for (const a of adds)
    if (!inListed(`new:${a.ref}`))
      err(`new_questions ("${a.ref}") isn't in any section, so it would be saved nowhere. List it in a section.`);
  if (errors.length) return refused();

  // questions that leave a mock; mock-only ones that end up in no mock at all are removed
  const remove = new Set<string>();
  const summaryMocks: MockEditMock[] = work.map((w, i) => {
    const base = w.id ? bank.get(w.id)! : null;
    const after = finalSets.get(w.id ?? `new:${i}`)!;
    const beforeIds = new Set(base ? base.sections.flatMap((s) => s.questions).map(canon) : []);
    const dropped = [...beforeIds].filter((id) => !after.has(id));
    for (const id of dropped) {
      if (inListed(id)) continue;
      const pool = sql.get<{ pool: string }>("SELECT pool FROM questions WHERE id = ?", [id])?.pool;
      if (pool === "mock" && otherMocks(sql, id, listed).length === 0) remove.add(id);
    }
    const changes: string[] = [];
    if (!base) changes.push("New mock test");
    else {
      if (w.name !== base.name) changes.push(`Renamed to "${w.name}"`);
      if (w.minutes !== base.minutes) changes.push(`Time: ${duration(base.minutes)} → ${duration(w.minutes)}`);
      if (w.instructions !== base.instructions) changes.push(w.instructions ? "New instructions" : "No instructions");
      if (w.full_screen !== base.full_screen) changes.push(w.full_screen ? "Full screen on" : "Full screen off");
      if (w.sections) {
        const key = (s: { name: string; minutes: number | null }[]) =>
          JSON.stringify(s.map((x) => [x.name, x.minutes]));
        if (key(w.sections) !== key(base.sections))
          changes.push(
            `Sections: ${base.sections.map((s) => s.name).join(", ")} → ${w.sections.map((s) => s.name).join(", ")}`,
          );
        else if (
          JSON.stringify(w.sections.map((s) => s.questions)) !==
            JSON.stringify(base.sections.map((s) => [...new Set(s.questions.map(canon))])) &&
          !dropped.length &&
          ![...after].some((id) => !beforeIds.has(id))
        )
          changes.push("Question order changes");
      }
    }
    return {
      id: w.id,
      name: w.name,
      changes,
      questions: after.size,
      added: [...after].filter((id) => !beforeIds.has(id)).length,
      dropped: dropped.length,
      edited: changed.filter((c) => after.has(c.id)).length,
    };
  });

  // what else the changes reach
  const elsewhere = changed.filter((c) => otherMocks(sql, c.id, listed).length > 0);
  if (elsewhere.length)
    warnings.push(
      `${plural(elsewhere.length, "changed question is", "changed questions are")} also in other mock tests (${names([...new Set(elsewhere.flatMap((c) => otherMocks(sql, c.id, listed)))])}): the change shows there too.`,
    );
  const practice = changed.filter((c) => current.get(c.id)!.question.pool === "practice");
  if (practice.length)
    warnings.push(
      `${plural(practice.length, "changed question is a practice question", "changed questions are practice questions")}: the change shows in Practice too.`,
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
  const used = imageHashes([...changed.map((c) => c.q), ...adds.map((a) => a.q)].flatMap(questionTexts));
  const missing = used.filter((h) => !carried.has(h) && !sql.get("SELECT 1 FROM images WHERE hash = ?", [h]));
  if (missing.length)
    warnings.push(
      `${plural(missing.length, "picture")} the questions use ${missing.length === 1 ? "isn't" : "aren't"} in your bank or in this file; ${missing.length === 1 ? "it shows" : "they show"} as missing.`,
    );

  const summary: MockEditSummary = {
    mocks: summaryMocks,
    edited: changed.slice(0, LIST_MAX).map((c) => ({ id: c.id, where: c.where, fields: c.fields })),
    editedTotal: changed.length,
    unchanged,
    added: adds.length,
    reused: reusedAs.size,
    removed: remove.size,
    merged: merges.map((m) => ({ ...m, mocks: otherMocks(sql, m.drop, []) })),
    nothing: false,
  };
  summary.nothing =
    !changed.length &&
    !merges.length &&
    !adds.length &&
    !remove.size &&
    summaryMocks.every((m) => !m.changes.length && !m.added && !m.dropped);
  return {
    ok: true,
    warnings: [...new Set(warnings)],
    summary,
    work: {
      images: parsed.file.images,
      edits: changed.map((c) => ({ id: c.id, q: c.q, hash: c.hash })),
      adds,
      mocks: work,
      remove: [...remove],
      merges,
    },
  };
}

/** A topic's id by subject and topic name (without case), made when missing; a retired topic comes back. */
export function topicFor(sql: Sql, subject: string, topic: string): string {
  let sid = sql.get<{ id: string }>("SELECT id FROM subjects WHERE lower(name) = lower(?) LIMIT 1", [subject])?.id;
  if (!sid) {
    sid = rid("sb");
    const pos = sql.get<{ n: number }>("SELECT coalesce(max(position), 0) + 1 AS n FROM subjects")!.n;
    sql.run("INSERT INTO subjects (id, name, position) VALUES (?, ?, ?)", [sid, subject, pos]);
  }
  const old = sql.get<{ id: string }>("SELECT id FROM topics WHERE subject_id = ? AND lower(name) = lower(?) LIMIT 1", [
    sid,
    topic,
  ]);
  if (old) {
    sql.run("UPDATE topics SET retired_at = NULL WHERE id = ? AND retired_at IS NOT NULL", [old.id]);
    return old.id;
  }
  const id = rid("tp");
  const pos = sql.get<{ n: number }>("SELECT coalesce(max(position), 0) + 1 AS n FROM topics WHERE subject_id = ?", [
    sid,
  ])!.n;
  sql.run("INSERT INTO topics (id, subject_id, name, position) VALUES (?, ?, ?, ?)", [id, sid, topic, pos]);
  return id;
}

function insert(sql: Sql, table: TableName, row: Record<string, unknown>) {
  const ins = insertSql(table, row);
  sql.run(ins.query, ins.params);
}

/** Adds a checked question to the bank under a new id (in no pack; its topic made when missing). Returns the id. */
export function addQuestion(sql: Sql, q: FileQuestion, hash: string, pool: QuestionPool, now: number): string {
  const id = rid("q");
  insert(sql, "questions", {
    id,
    type: q.type,
    topic_id: topicFor(sql, q.subject, q.topic),
    pack_id: null,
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
  writeDetailAndTags(sql, id, q);
  return id;
}

/** Lays a mock out again: sections matched by name keep their row, the rest are added or deleted, and every
 *  question goes in again in the file's order. */
function writeLayout(
  sql: Sql,
  mockId: string,
  layout: { name: string; minutes: number | null; questions: string[] }[],
) {
  const old = sql.all<{ id: number; name: string }>(
    "SELECT id, name FROM mock_sections WHERE mock_id = ? ORDER BY position, id LIMIT 100",
    [mockId],
  );
  sql.run("DELETE FROM mock_items WHERE section_id IN (SELECT id FROM mock_sections WHERE mock_id = ?)", [mockId]);
  const kept = new Set<number>();
  layout.forEach((s, k) => {
    const match = old.find((o) => !kept.has(o.id) && o.name.toLowerCase() === s.name.toLowerCase());
    let sid: number;
    if (match) {
      sid = match.id;
      sql.run("UPDATE mock_sections SET name = ?, position = ?, minutes = ? WHERE id = ?", [
        s.name,
        k + 1,
        s.minutes,
        sid,
      ]);
    } else
      sid = sql.get<{ id: number }>(
        "INSERT INTO mock_sections (mock_id, name, position, minutes) VALUES (?, ?, ?, ?) RETURNING id",
        [mockId, s.name, k + 1, s.minutes],
      )!.id;
    kept.add(sid);
    s.questions.forEach((q, j) =>
      sql.run("INSERT INTO mock_items (section_id, question_id, position) VALUES (?, ?, ?)", [sid, q, j + 1]),
    );
  });
  for (const o of old) if (!kept.has(o.id)) sql.run("DELETE FROM mock_sections WHERE id = ?", [o.id]);
}

/** Two copies of one question become one: `drop`'s mock slots, answers, mock attempt rows, plan links (with their
 *  ticks), bookmark and practice pool move to `keep`, then `drop` goes (retired if some history couldn't move). */
export function mergeCopies(sql: Sql, drop: string, keep: string, now: number) {
  // a mock that has both keeps `keep` where it already is
  sql.run(
    `DELETE FROM mock_items WHERE question_id = ?1 AND section_id IN (SELECT ms.id FROM mock_sections ms
       WHERE ms.mock_id IN (SELECT s2.mock_id FROM mock_items i2 JOIN mock_sections s2 ON s2.id = i2.section_id
       WHERE i2.question_id = ?2))`,
    [drop, keep],
  );
  sql.run("UPDATE mock_items SET question_id = ?1 WHERE question_id = ?2", [keep, drop]);
  sql.run(
    `UPDATE question_answers SET question_id = ?1 WHERE question_id = ?2 AND (attempt_id IS NULL OR NOT EXISTS
       (SELECT 1 FROM question_answers a WHERE a.attempt_id = question_answers.attempt_id AND a.question_id = ?1))`,
    [keep, drop],
  );
  sql.run(
    `UPDATE mock_attempt_items SET question_id = ?1 WHERE question_id = ?2 AND NOT EXISTS
       (SELECT 1 FROM mock_attempt_items x WHERE x.attempt_id = mock_attempt_items.attempt_id AND x.question_id = ?1)`,
    [keep, drop],
  );
  sql.run(
    `INSERT OR IGNORE INTO plan_day_questions (day_id, question_id, position)
       SELECT day_id, ?1, position FROM plan_day_questions WHERE question_id = ?2`,
    [keep, drop],
  );
  sql.run(
    `INSERT OR IGNORE INTO plan_question_ticks (day_id, question_id, answer_id, done_at)
       SELECT day_id, ?1, answer_id, done_at FROM plan_question_ticks WHERE question_id = ?2`,
    [keep, drop],
  );
  sql.run("DELETE FROM plan_day_questions WHERE question_id = ?", [drop]);
  sql.run(
    `UPDATE questions SET bookmarked_at = (SELECT bookmarked_at FROM questions WHERE id = ?2),
       bookmark_note = (SELECT bookmark_note FROM questions WHERE id = ?2)
     WHERE id = ?1 AND bookmarked_at IS NULL AND (SELECT bookmarked_at FROM questions WHERE id = ?2) IS NOT NULL`,
    [keep, drop],
  );
  sql.run(
    `UPDATE questions SET pool = 'practice' WHERE id = ?1 AND (SELECT pool FROM questions WHERE id = ?2) = 'practice'`,
    [keep, drop],
  );
  sql.run("UPDATE questions SET updated_at = ? WHERE id = ?", [now, keep]);
  removeQuestion(sql, drop, now);
}

export const mockEditQueries = {
  /** The chosen mocks as an "orbit-mock-edit" file: each mock with its id,
   *  details and sections, and every question in them in full with its id. Pictures stay in the bank (img: links
   *  keep working), so the file stays small enough for an AI chat. */
  "mockEdit.export": read(
    [
      "mocks",
      "mock_sections",
      "mock_items",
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
    ],
    (sql, p: { mockIds: string[] }) => {
      const ids = p.mockIds.slice(0, MAX_MOCKS);
      const mocks = ids.map((id) => loadMock(sql, id)).filter((m): m is BankMock => m !== null);
      const qids = [...new Set(mocks.flatMap((m) => m.sections.flatMap((s) => s.questions)))];
      const qs = loadQuestions(sql, qids);
      const file = {
        format: MOCK_EDIT_FORMAT,
        version: MOCK_EDIT_VERSION,
        mocks: mocks.map((m) => ({
          id: m.id,
          name: m.name,
          minutes: m.minutes,
          ...(m.instructions ? { instructions: m.instructions } : {}),
          full_screen: m.full_screen,
          sections: m.sections.map((s) => ({
            name: s.name,
            ...(s.minutes ? { minutes: s.minutes } : {}),
            questions: s.questions,
          })),
        })),
        questions: rowsOf(
          qids.map((id) => qs.get(id)).filter((q): q is ExportQuestion & { question: QuestionRow } => !!q),
        ),
        new_questions: [],
      };
      return { file, mocks: mocks.length, questions: qs.size, names: mocks.map((m) => m.name) };
    },
  ),

  /** What an edit file would change (lib/mockEdit.ts), or why it is refused. Writes nothing. */
  "mockEdit.check": read(
    [
      "mocks",
      "mock_sections",
      "mock_items",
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
      "question_answers",
      "images",
    ],
    (sql, p: { text: string }) => {
      const plan = planMockEdit(sql, p.text);
      return plan.ok
        ? { ok: true as const, warnings: plan.warnings, summary: plan.summary }
        : { ok: false as const, errors: plan.errors, warnings: plan.warnings };
    },
  ),

  /** Applies an edit file: checked again first, then every change in this one transaction; on any problem nothing
   *  is written. Edited questions keep their ids; mock-only questions that leave every mock move to Practice, or with
   *  leftover "delete" are deleted (retired when history needs them, as Delete does). */
  "mockEdit.apply": guarded(
    "editing mock tests with JSON",
    write(
      [
        "images",
        "subjects",
        "topics",
        "tags",
        "questions",
        "question_mcq",
        "question_msq",
        "question_nat",
        "question_str",
        "question_code",
        "question_tags",
        "question_images",
        "mocks",
        "mock_sections",
        "mock_items",
        "mock_attempt_items",
        "question_answers",
        "question_stats",
        "plan_day_questions",
        "plan_question_ticks",
      ],
      (sql, p: { text: string; leftover?: "practice" | "delete" }) => {
        const plan = planMockEdit(sql, p.text);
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
        const idOf = new Map<string, string>(); // "new:<file id>" → its new bank id
        for (const { ref, q, hash } of work.adds) idOf.set(`new:${ref}`, addQuestion(sql, q, hash, "mock", now));
        const real = (layout: Layout[]) =>
          layout.map((s) => ({ ...s, questions: s.questions.map((id) => idOf.get(id) ?? id) }));
        let mocksAdded = 0;
        for (const m of work.mocks) {
          if (m.id) {
            if (m.details)
              sql.run("UPDATE mocks SET name = ?, minutes = ?, instructions = ?, full_screen = ? WHERE id = ?", [
                m.name,
                m.minutes,
                m.instructions,
                m.full_screen ? 1 : 0,
                m.id,
              ]);
            if (m.sections) writeLayout(sql, m.id, real(m.sections));
            sql.run("UPDATE mocks SET updated_at = ? WHERE id = ?", [now, m.id]);
          } else {
            const id = rid("mk");
            const pos = sql.get<{ n: number }>("SELECT coalesce(max(position), 0) + 1 AS n FROM mocks")!.n;
            insert(sql, "mocks", {
              id,
              pack_id: null,
              name: m.name,
              instructions: m.instructions,
              minutes: m.minutes,
              full_screen: m.full_screen,
              position: pos,
              legacy_id: null,
              created_at: now,
              updated_at: now,
              retired_at: null,
            });
            writeLayout(sql, id, real(m.sections!));
            mocksAdded++;
          }
        }
        for (const { drop, keep } of work.merges) mergeCopies(sql, drop, keep, now);
        // questions that leave every mock: moved to Practice (the default), or deleted like Delete does
        let retired = 0;
        const toPractice = p.leftover !== "delete";
        for (const id of work.remove)
          if (toPractice)
            sql.run("UPDATE questions SET pool = 'practice', updated_at = ? WHERE id = ? AND pool = 'mock'", [now, id]);
          else if (removeQuestion(sql, id, now)) retired++;
        return {
          ok: true as const,
          edited: work.edits.length,
          added: work.adds.length,
          mocksAdded,
          mocksChanged: work.mocks.length - mocksAdded,
          removed: toPractice ? 0 : work.remove.length,
          toPractice: toPractice ? work.remove.length : 0,
          merged: work.merges.length,
          retired,
        };
      },
    ),
  ),
};
