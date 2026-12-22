// Questions of an assignment ↔ the forms and files the rest of Orbit uses for questions (lib/manage.ts,
// lib/questionFile.ts), so they are written and checked in the same way. Exam's own rows are never touched.
// Tests: scripts/checks/courses.ts.

import { checkForm, emptyForm, type QuestionForm } from "@/lib/manage";
import type { FileQuestion } from "@/lib/questionFile";
import type { QuestionInput } from "@/lib/courses/logic";
import type { QuestionType } from "@/types/tables";

/** The parts of the form an assignment has no use for, filled in so the shared checks pass. */
const REST = { difficulty: "medium" as const, tags: "", topicId: "course" };

export const newForm = (type: QuestionType): QuestionForm => ({
  ...emptyForm(REST.topicId),
  ...REST,
  type,
  picked: [], // nothing ticked yet: a right answer nobody chose would mark a whole class wrongly
});

export function toForm(q: QuestionInput): QuestionForm {
  const f = { ...newForm(q.type), text: q.stem, marks: String(q.marks), negativeMarks: String(q.negative_marks) };
  const k = q.answer;
  f.explanation = k?.explanation ?? "";
  if (q.type === "mcq" || q.type === "msq") {
    f.options = [...(q.body.options ?? [])];
    f.picked = typeof k?.correct === "number" ? [k.correct] : [...(k?.correct ?? [])];
  } else if (q.type === "nat") {
    f.natValue = String(k?.value ?? "");
    f.natTol = String(k?.tolerance ?? 0);
  } else if (q.type === "str") {
    f.strAnswers = (k?.accepted ?? []).join("\n");
    f.strMatch = q.body.match ?? "exact";
    f.strCase = !!q.body.case_sensitive;
  } else f.starter = q.body.starter ?? "";
  return f;
}

export function ofFile(q: FileQuestion): QuestionInput {
  const base = { type: q.type, stem: q.stem, marks: q.marks, negative_marks: q.negative_marks };
  const explanation = q.explanation || null;
  switch (q.type) {
    case "mcq":
    case "msq":
      return { ...base, body: { options: q.options }, answer: { correct: q.correct, explanation } };
    case "nat":
      return { ...base, body: {}, answer: { value: q.value, tolerance: q.tolerance, explanation } };
    case "str":
      return {
        ...base,
        body: { match: q.match, case_sensitive: q.case_sensitive },
        answer: { accepted: q.accepted, explanation },
      };
    case "code":
      return { ...base, body: { starter: q.starter }, answer: { explanation } };
  }
}

/** Options left empty are dropped, unless one is ticked as right: that has to be filled in. */
function withoutBlanks(f: QuestionForm): QuestionForm {
  if (f.type !== "mcq" && f.type !== "msq") return f;
  const kept = f.options.map((_, i) => i).filter((i) => f.options[i].trim() || f.picked.includes(i));
  if (kept.length < 2) return f;
  return { ...f, options: kept.map((i) => f.options[i]), picked: f.picked.map((i) => kept.indexOf(i)) };
}

/** The form as a question, or what is wrong with it. */
export function fromForm(f: QuestionForm): { question: QuestionInput | null; errors: string[] } {
  const r = checkForm({ ...withoutBlanks(f), ...REST }, "Course", "Assignment", "practice");
  return { question: r.question && ofFile(r.question), errors: r.errors };
}
