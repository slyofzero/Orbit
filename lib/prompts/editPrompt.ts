// "Fix question" in Manage pack's question editor (components/manage/FixQuestionDialog.tsx; v1's lib/editPrompt.ts):
// a ready-to-paste prompt for any AI that cleans up ONE question (OCR artifacts, broken LaTeX, missing pieces,
// pictures that only repeat the text). The question goes out as one JSON object, and the AI replies with the same
// object fixed, which readEditReply reads straight back into the editor's boxes (lib/manage.ts QuestionForm). The
// object uses the question pack's field names (lib/questionFile.ts). A product feature (AGENTS.md rule 9);
// scripts/checks/manage.ts tests it. Nothing here may assume a particular exam.

import { pictureList } from "@/lib/images";
import { letter, type QuestionForm } from "@/lib/manage";
import { repairBackslashes } from "@/lib/planFile";
import { DIFFICULTIES, LIMITS, STR_MATCHES } from "@/lib/questionFile";
import type { Difficulty, QuestionType, StrMatch } from "@/types/tables";

const TICK = "`";
const FENCE = "```";
export const FIX_FORMAT = "orbit-question-fix";

/** Where a saved question stands: suspended (the reason in words) and / or bookmarked (the learner's note). */
export interface QuestionStatus {
  suspended: string | null; // the reason in words (lib/suspend.ts suspendLabel); null = not suspended
  bookmarked: boolean;
  bookmarkNote: string | null;
}

/** The form's comma-separated tags as a list. */
const formTags = (tags: string) => [
  ...new Set(
    tags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
  ),
];

const hasOptions = (t: QuestionType) => t === "mcq" || t === "msq";

/** Every text of the question that can hold a picture, in the order the prompt shows them. */
export const questionTexts = (q: QuestionForm): string[] => [
  q.text,
  ...(hasOptions(q.type) ? q.options : []),
  q.explanation,
];

const TYPE_RULES: Record<QuestionType, string> = {
  mcq: 'MCQ: exactly ONE option is right. Make sure the option in "answer" really is the only right one.',
  msq: 'MSQ: one or more options are right. Make sure the options in "answer" are exactly the right ones, no more and no fewer.',
  nat: 'NAT: the answer is ONE number typed in. Work the question out and make sure "answer" is right (within the allowed error).',
  str: 'TEXT ANSWER: the answer is short typed text. Make sure each accepted text in "answer" is right, and written in its plainest form (for example I,D,B, no extra spaces).',
  code: "CODE: the learner writes code in an editor and then marks their own answer right or wrong against the explanation. Make sure the question says exactly what to write (the input, the output, any limits), and that the explanation holds a working model solution with a short explanation of it.",
};

function mine(q: QuestionForm, status?: QuestionStatus): Record<string, unknown> {
  const o: Record<string, unknown> = { format: FIX_FORMAT, type: q.type, text: q.text.trim() };
  if (hasOptions(q.type)) {
    o.options = q.options.map((x) => x.trim());
    o.answer = q.type === "mcq" ? (q.picked.length ? letter(q.picked[0]) : null) : q.picked.map(letter);
  } else if (q.type === "nat") {
    o.answer = q.natValue.trim() === "" || isNaN(Number(q.natValue)) ? null : Number(q.natValue);
    o.tolerance = Number(q.natTol) || 0;
  } else if (q.type === "str") {
    o.answer = q.strAnswers
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
    o.match = q.strMatch;
    o.case_sensitive = q.strCase;
  } else o.starter = q.starter;
  o.explanation = q.explanation.trim();
  o.difficulty = q.difficulty || null;
  o.tags = formTags(q.tags);
  o.suspended = status?.suspended ?? null;
  o.bookmarked = status?.bookmarked ?? false;
  o.bookmark_note = status?.bookmarked ? status.bookmarkNote?.trim() || "" : null;
  return o;
}

export function editPrompt(q: QuestionForm, status?: QuestionStatus): string {
  const pics = pictureList(questionTexts(q)).length;
  const marked = !!status?.suspended || !!status?.bookmarked;

  return String.raw`I have a study question that was typed in or copied from a scanned or OCR'd source. It may contain OCR artifacts or other mistakes, and it does not render properly in my practice app. Go through it carefully and fix it, so that a learner can read it, understand it and answer it.

YOUR JOB, IN THIS ORDER
1. Read the whole question, ${hasOptions(q.type) ? "every option, the right answer(s)" : "the answer"} and the explanation${pics ? ", and look at the pictures if I attached them" : ""}. Work the question out yourself.
2. Fix OCR artifacts and typing slips: broken or glued words, letters and digits mixed up (l / 1 / I, O / 0, rn / m, S / 5), stray line breaks in the middle of a sentence, hyphenation left over from a line break, page numbers, headers, footers or question numbers that crept in, duplicated words, garbled symbols (a wrong summation, integral, Greek letter, minus sign, inequality or subscript), lost superscripts and subscripts, and spaces that fell out of formulas or code.
3. Make sure it can be answered: nothing needed is missing, the numbers and symbols agree between the question, the options and the explanation, and the question says clearly what is asked.
4. ${TYPE_RULES[q.type]}
5. If you are CERTAIN a piece was damaged (for example a lost minus sign that the explanation proves), repair it. If you are NOT certain, do not guess: leave it as it is and report it in "notes".
6. Never change what the question is about, or the order of the options. Keep "answer" as it is unless you are CERTAIN it is wrong and your working proves it; if you change it, explain why in "notes".${
    marked
      ? `
7. I have marked this question ("suspended" and / or "bookmark_note" in MY QUESTION). Read why first: it often says what is wrong. Say in "notes" whether your fixes deal with it.`
      : ""
  }

HOW TO WRITE IT (so it renders)
The app draws every question, option and explanation as markdown, with KaTeX for maths and a code highlighter.
1. Put inline maths between single dollar signs: $x^2 + 1$. Put big or important equations on their own line between double dollar signs: $$\int_0^1 x^2\,dx = \frac{1}{3}$$
2. Write ALL maths as LaTeX, even a single variable: $x$, not x. A plain number with no formula around it stays plain.
3. Backslashes: your reply is JSON, so EVERY backslash is doubled inside the JSON strings: "$\\frac{a}{b} \\times \\sqrt{x}$", not "$\frac{a}{b}$". (The examples in this list show single backslashes; double each one in the JSON.) A line break inside a string is written \n.
4. A real dollar sign (money) is written \$ (\\$ in the JSON), for example costs \$5. Never leave a lone $ in the text.
5. Do not use \( \) or \[ \], and do not use packages, \begin{align} or \begin{equation}. Use $$ ... $$ and, for several lines, \begin{aligned} ... \end{aligned} inside $$.
6. Keep each formula short enough to read on a phone. Break a long derivation into several $ $ pieces or an aligned block.
7. Keep formatting light: **bold** only for a word that really matters, no headings, no tables. Put a blank line between paragraphs or steps.
8. CODE: never put code or program text between dollar signs.
   - A piece of code inside a sentence goes between single backticks, for example What does ${TICK}len(xs)${TICK} return? It is shown exactly as typed.
   - A block of code goes between triple backticks on their own lines (\n before and after them in the JSON), with the language right after the opening ones:
${FENCE}python
print(2 + 3)
${FENCE}
     Use python for pseudocode. A whole program is ONE block: never wrap each line in its own backticks.${q.type === "code" ? ' "starter" is the exception: it holds bare code, with no backticks around it.' : ""}
9. PICTURES are written ![caption](img:abc123) or ![caption](https://...). Never change, shorten or invent a picture link: every link you keep must be copied exactly as it is.${pics ? ` This question has ${pics} picture${pics === 1 ? "" : "s"}; I may attach ${pics === 1 ? "it" : "them"} to this chat, in the order the links appear.` : ""}
   YOU decide whether each picture stays. Often a picture is just a scan of written text (the question, an option, the answer or the working), and once you have typed that text out, the picture only repeats it, or gives the answer away. Then REMOVE its link wherever it appears: in "text", in any of the "options" and in "explanation". Keep a picture only when it shows something words and LaTeX can't (a graph, a diagram, a circuit, a tree, a plot, a complex table). If you can't see a picture, keep its link. List every picture you removed in "notes", and why.
10. Useful LaTeX: \frac{a}{b}, \sqrt{x}, x^{2}, x_{i}, \sum_{i=1}^{n}, \int_a^b f(x)\,dx, \lim_{x \to 0}, \alpha \beta \theta \lambda \mu \pi \sigma, \leq \geq \neq \approx \times \cdot \pm \infty, \in \subseteq \cup \cap \emptyset \forall \exists \Rightarrow, \text{words inside maths}, \vec{v}, A^{T}, A^{-1}, \begin{bmatrix} a & b \\ c & d \end{bmatrix}, P(A \mid B), \mathbb{E}[X], \mathcal{N}(\mu, \sigma^2).

HOW TO REPLY (strict)
Reply with ONE code block of JSON (start it with ${FENCE}json), holding ONE object in exactly the shape of MY QUESTION below, with the fixed text. Write nothing before the block. My app reads it straight back into the question.
- "type": keep it as it is.
${
  hasOptions(q.type)
    ? `- "options": the fixed options, the same number in the same order. Write each option's text only, without "A." or "(A)" in front.
- "answer": ${q.type === "mcq" ? `ONE letter, "B" (A is the first option)` : `a list of letters, ["A", "C"] (A is the first option)`}.
`
    : q.type === "nat"
      ? `- "answer": a number, 3.5 (NOT text). "tolerance": the allowed error, 0 or more.
`
      : q.type === "str"
        ? `- "answer": a list of accepted texts (any one counts). "match": "exact" (the text as is), "list" (comma-separated items in order) or "set" (the same items in any order). "case_sensitive": true or false.
`
        : `- "starter": the starter code only, no fences ("" if there is none).
`
}- "explanation": ${q.type === "code" ? "the model solution and its explanation" : "the worked explanation"}.
- "difficulty": one of ${DIFFICULTIES.map((d) => `"${d}"`).join(", ")}. Change it if, having worked the question, it is clearly easier or harder than marked (or if it is null); say why in "notes".
- "tags": a list of at most ${LIMITS.tags} short tags (each at most ${LIMITS.tag} characters) for general skills or traits only, like "formula", "trap" or "conceptual", never the topic itself. Add, fix or remove tags if that clearly helps.
- "suspended", "bookmarked" and "bookmark_note": copy them back unchanged. They tell you why I marked the question; my app does not change them from here.
- Add "notes": a short list (as text) of what you fixed, which pictures you removed and why, and anything you were unsure about. If you changed the answer, say so here with your working. "" if there is nothing to report.

MY QUESTION (exactly as it is stored now)
${FENCE}json
${JSON.stringify(mine(q, status), null, 2)}
${FENCE}
`;
}

/** What a pasted reply fills in: the form fields it read, the AI's "notes" ("" if none), and things to check. */
export type EditReply =
  | { ok: true; patch: Partial<QuestionForm>; notes: string; warnings: string[] }
  | { ok: false; errors: string[] };

/** JSON text with lone LaTeX backslashes (\sqrt, \lambda: not valid JSON escapes) doubled, so it parses. */
function escapeLoneBackslashes(json: string): string {
  return json.replace(/\\(u[0-9a-fA-F]{4}|.)/gs, (m, c: string) =>
    c.length > 1 || `"\\/bfnrt`.includes(c) ? m : `\\\\${c}`,
  );
}

const LETTERS = /^[A-Z]$/;

/** Reads the AI's reply to editPrompt (one JSON object, usually in a ```json block, maybe with words around it)
 *  into the form's boxes. Refuses (with reasons) rather than half-fill: the type must stay, the options keep their
 *  number, the answer must be a valid one, and no picture link may be new. Warns when the answer changed or a
 *  picture was dropped. "suspended" and "bookmark_note" are never read: they are changed elsewhere. */
export function readEditReply(reply: string, q: QuestionForm): EditReply {
  const errors: string[] = [];
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start < 0 || end < start)
    return {
      ok: false,
      errors: ["No JSON found. Paste the AI's whole reply: one { … } object, usually in a code block."],
    };
  let data: unknown;
  try {
    data = JSON.parse(escapeLoneBackslashes(reply.slice(start, end + 1)));
  } catch (e) {
    return {
      ok: false,
      errors: [
        `The reply isn't valid JSON (${e instanceof Error ? e.message : String(e)}). Ask the AI for "only the JSON, with every backslash doubled".`,
      ],
    };
  }
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return { ok: false, errors: ['The reply must be one JSON object: { "type": …, "text": …, … }.'] };
  const o = data as Record<string, unknown>;

  let fixed = 0;
  const clean = (v: string) => {
    const r = repairBackslashes(v.trim());
    fixed += r.fixed;
    return r.text;
  };
  const str = (key: string, max: number, required: boolean): string | undefined => {
    const v = o[key];
    if (v === undefined || v === null) {
      if (required) errors.push(`"${key}" is missing.`);
      return required ? undefined : "";
    }
    if (typeof v !== "string") return void errors.push(`"${key}" must be text.`);
    const t = clean(v);
    if (required && !t) errors.push(`"${key}" is empty.`);
    if (t.length > max) errors.push(`"${key}" is longer than ${max} characters.`);
    return t;
  };

  if (o.type !== undefined && o.type !== q.type)
    errors.push(
      `The reply is for a "${String(o.type)}" question, but this one is "${q.type}". The type can't change here.`,
    );
  const patch: Partial<QuestionForm> = {};
  const warnings: string[] = [];
  const text = str("text", LIMITS.text, true);
  if (text !== undefined) patch.text = text;
  const explanation = str("explanation", LIMITS.explanation, false);
  if (explanation !== undefined) patch.explanation = explanation;

  if (o.difficulty !== undefined && o.difficulty !== null) {
    const d = typeof o.difficulty === "string" ? o.difficulty.trim().toLowerCase() : "";
    if (!DIFFICULTIES.includes(d as Difficulty))
      errors.push(`"difficulty" must be one of ${DIFFICULTIES.map((x) => `"${x}"`).join(", ")}.`);
    else {
      patch.difficulty = d as Difficulty;
      if (q.difficulty && q.difficulty !== d)
        warnings.push(`The AI changed the difficulty from **${q.difficulty}** to **${d}**.`);
    }
  }
  if (o.tags !== undefined && o.tags !== null) {
    const t = o.tags;
    if (!Array.isArray(t) || t.some((x) => typeof x !== "string" || !x.trim() || x.trim().length > LIMITS.tag))
      errors.push(`"tags" must be a list of short texts (at most ${LIMITS.tag} characters each).`);
    else if (t.length > LIMITS.tags) errors.push(`The reply has ${t.length} tags; the most is ${LIMITS.tags}.`);
    else patch.tags = [...new Set((t as string[]).map((x) => x.trim()))].join(", ");
  }

  if (hasOptions(q.type)) {
    const opts = o.options;
    if (!Array.isArray(opts) || !opts.every((x) => typeof x === "string"))
      errors.push(`"options" must be a list of texts.`);
    else if (opts.length !== q.options.length)
      errors.push(
        `The reply has ${opts.length} options; this question has ${q.options.length}. The number must stay the same.`,
      );
    else {
      patch.options = opts.map(clean);
      if (patch.options.some((x) => !x)) errors.push("An option is empty.");
      if (patch.options.some((x) => x.length > LIMITS.option))
        errors.push(`An option is longer than ${LIMITS.option} characters.`);
    }
    const raw = q.type === "mcq" ? [o.answer] : Array.isArray(o.answer) ? o.answer : [o.answer];
    const letters = raw.map((x) => (typeof x === "string" ? x.trim().toUpperCase() : ""));
    const picked = letters.map((l) => (LETTERS.test(l) ? l.charCodeAt(0) - 65 : -1));
    if (picked.some((i) => i < 0 || i >= q.options.length) || !picked.length)
      errors.push(
        q.type === "mcq"
          ? `"answer" must be ONE option letter, A to ${letter(q.options.length - 1)}.`
          : `"answer" must be a list of option letters, A to ${letter(q.options.length - 1)}.`,
      );
    else {
      patch.picked = [...new Set(picked)].sort((a, b) => a - b);
      const was = [...q.picked].sort((a, b) => a - b);
      if (was.length && was.join() !== patch.picked.join())
        warnings.push(
          `The AI changed the right answer from **${was.map(letter).join(", ")}** to **${patch.picked.map(letter).join(", ")}**. Read its notes before you save.`,
        );
    }
  } else if (q.type === "nat") {
    const n = typeof o.answer === "string" ? Number(o.answer.trim()) : o.answer;
    if (typeof n !== "number" || !Number.isFinite(n)) errors.push(`"answer" must be a number, like 3.5.`);
    else {
      patch.natValue = String(n);
      if (q.natValue.trim() && Number(q.natValue) !== n)
        warnings.push(
          `The AI changed the answer from **${q.natValue.trim()}** to **${n}**. Read its notes before you save.`,
        );
    }
    if (o.tolerance !== undefined) {
      const t = typeof o.tolerance === "string" ? Number(o.tolerance) : o.tolerance;
      if (typeof t !== "number" || !(t >= 0)) errors.push(`"tolerance" must be a number, 0 or more.`);
      else patch.natTol = String(t);
    }
  } else if (q.type === "str") {
    const list = Array.isArray(o.answer) ? o.answer : [o.answer];
    if (!list.length || !list.every((x) => typeof x === "string" && x.trim()))
      errors.push(`"answer" must be a list of accepted texts.`);
    else {
      patch.strAnswers = list.map((x) => (x as string).trim()).join("\n");
      if (q.strAnswers.trim() && q.strAnswers.trim() !== patch.strAnswers)
        warnings.push("The AI changed the accepted answers. Read its notes before you save.");
    }
    if (o.match !== undefined) {
      if (!STR_MATCHES.includes(o.match as StrMatch)) errors.push(`"match" must be "exact", "list" or "set".`);
      else patch.strMatch = o.match as StrMatch;
    }
    if (o.case_sensitive !== undefined) {
      if (typeof o.case_sensitive !== "boolean") errors.push(`"case_sensitive" must be true or false.`);
      else patch.strCase = o.case_sensitive;
    }
  } else {
    const v = o.starter;
    if (v !== undefined && v !== null && typeof v !== "string") errors.push(`"starter" must be text.`);
    else if (typeof v === "string") {
      if (v.length > LIMITS.starter) errors.push(`"starter" is longer than ${LIMITS.starter} characters.`);
      patch.starter = v.replace(/^\s*\n/, "").trimEnd();
    }
  }

  // pictures: the AI may drop one (it only repeated the text), never add or change one
  const before = new Set(pictureList(questionTexts(q)).map((p) => p.src));
  const after = pictureList(questionTexts({ ...q, ...patch })).map((p) => p.src);
  const unknown = after.filter((s) => !before.has(s));
  if (unknown.length)
    errors.push(
      `The reply has picture link${unknown.length === 1 ? "" : "s"} this question didn't have (${unknown.join(", ")}). The AI must copy links exactly, never change or invent one.`,
    );
  const dropped = [...before].filter((s) => !after.includes(s)).length;
  if (dropped)
    warnings.push(
      `The AI removed ${dropped === 1 ? "a picture" : `${dropped} pictures`} (it typed out what ${dropped === 1 ? "it showed" : "they showed"}). Its notes say why; check before you save.`,
    );
  if (fixed) warnings.push(`${fixed} maths backslash(es) broken by JSON were put back.`);

  if (errors.length) return { ok: false, errors };
  const notes = typeof o.notes === "string" ? o.notes.trim() : Array.isArray(o.notes) ? o.notes.join("\n").trim() : "";
  return { ok: true, patch, notes: /^nothing to report\.?$/i.test(notes) ? "" : notes, warnings };
}
