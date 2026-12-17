// The prompt Manage pack → Questions → Edit with JSON copies for any AI chat: the chosen questions as an
// "orbit-question-edit" file (lib/questionEdit.ts) and how to hand back only what changes or is added. It is a product feature
// (AGENTS.md rule 9): it must describe lib/questionEdit.ts exactly, and scripts/checks/questionEdit.ts checks that its
// example passes the reader. When the file is too long for one message (PROMPT_LIMIT), the prompt asks the user to
// attach the downloaded file in the same chat instead. Nothing here may assume a particular exam.

import { PROMPT_LIMIT } from "@/lib/planLinks";
import { EDITABLE } from "@/lib/mockEdit";
import { QUESTION_EDIT_FORMAT, QUESTION_EDIT_VERSION } from "@/lib/questionEdit";
import { BOOKMARK_NOTE_MAX } from "@/lib/bookmarks";
import { SUSPEND_REASONS } from "@/lib/suspend";

/** A small reply that fixes the maths of one question, the options and answer of another, suspends a third as a
 *  repeat of the first, bookmarks a fourth with a note, deletes a fifth and adds a new question. */
export const QUESTION_EDIT_EXAMPLE = {
  format: QUESTION_EDIT_FORMAT,
  version: QUESTION_EDIT_VERSION,
  questions: [
    { id: "q_example1", text: "What is $\\frac{1}{2} + \\frac{1}{4}$?" },
    {
      id: "q_example2",
      options: ["$2$", "$4$", "$8$", "$16$"],
      answer: "C",
      explanation: "$2^3 = 8$.",
    },
    { id: "q_example3", suspended: "duplicate", duplicate_of: "q_example1" },
    { id: "q_example4", bookmarked: true, bookmark_note: "Revise the change-of-base rule before the test." },
    { id: "q_example5", delete: true },
    {
      subject: "Arithmetic",
      topic: "Fractions",
      type: "nat",
      difficulty: "easy",
      marks: 1,
      text: "What is $0.25 \\times 8$?",
      answer: 2,
      tolerance: 0,
      explanation: "$0.25 \\times 8 = 2$.",
    },
  ],
};

/** The prompt. `file` is the exported edit file as text; null = too long to paste, so it is attached instead. */
export function questionEditPrompt(file: string | null): string {
  const data =
    file === null
      ? `My questions are in the JSON file I attached to this message ("${QUESTION_EDIT_FORMAT}" format). Read the whole file before answering.`
      : `Here are my questions as JSON ("${QUESTION_EDIT_FORMAT}" format):\n\n${file}`;
  return `You are helping me fix and add practice questions in an app called Orbit. Orbit reads back a JSON file you write.

${data}

STEP 1: ASK ME FIRST. Unless I already said what I want, ask me (in one short list) what to change: wording, maths and formatting, options, answers, explanations, marks, difficulty, topics or tags, suspending questions or bringing them back, or bookmarks and their notes, for all of the questions or only some, new questions to add, or questions to delete. Wait for my answer.

STEP 2: WRITE THE EDIT FILE. Reply with ONLY the JSON (no text before or after), so I can paste it into Orbit.

How the edit file works:
- "format": "${QUESTION_EDIT_FORMAT}", "version": ${QUESTION_EDIT_VERSION}.
- "questions": ONLY the questions you change, each with its "id" exactly as given plus ONLY the fields that change (${EDITABLE.join(", ")}). Leave out every question that doesn't change, and every field that doesn't change.
- Use null to clear "explanation", "tags" or "starter". Never change "type" of a question that has an "id".
- To ADD a new question, put it in "questions" with NO "id", written in full: "subject", "topic", "type" ("mcq", "msq", "nat", "str" or "code"), "difficulty" ("easy", "medium" or "hard"), "marks", optional "negative_marks", "text", "options" (mcq and msq), "answer", optional "explanation" and "tags". Never invent an "id". Use the subject and topic names from my file (the same spelling) unless I ask for a new topic. A new question can't be suspended or bookmarked yet: leave those fields out of it.
- To DELETE a question, write only { "id": "…", "delete": true }. Delete ONLY the questions I ask you to delete. For a question that is wrong or a repeat, prefer "suspended" (it can be brought back); a delete can't be undone.
- A "subject" or "topic" you write moves the question there (a new name makes a new topic).
- "suspended" takes a question out of my practice counts and stats until I bring it back. To suspend one, write one of these reasons: ${SUSPEND_REASONS.map((r) => `"${r.value}" (${r.label.toLowerCase()})`).join(", ")}. Write "suspended": null to bring a suspended question back. A question suspended as "duplicate" MUST also have "duplicate_of": the "id" of the question it repeats (one from this file, or one I give you).
- "bookmarked": true or false. "bookmark_note": a short note on why (optional, at most ${BOOKMARK_NOTE_MAX} characters; null = no note). A note on a question that isn't bookmarked bookmarks it.
- Questions that are already suspended or bookmarked show "suspended", "duplicate_of", "bookmarked" and "bookmark_note" in my file: leave those out of your reply unless I ask you to change them.

Answers: for "mcq" "answer" is one letter ("A" = first option); for "msq" a list of letters (["A", "C"]); for "nat" a number with an optional "tolerance"; for "str" a text or list of accepted texts (with "match": "exact", "list" or "set"). ALWAYS write "answer" for every "mcq" and "msq" question whose "options" you write, even when only their formatting changes: answers are letters, so if an option is replaced, removed or moved, the old letter may now point at the wrong option. Work the answer out again from the new options. Orbit refuses the file when the options change and the option at the old letter is no longer the same one. "code" questions have no answer; the model solution is in "explanation".

Rules:
- Keep every "id" exactly as written.
- Text may use Markdown (**bold**, \`code\`, tables written as "| a | b |" rows under a "|---|---|" line) and LaTeX between dollar signs ($x^2$). In JSON every backslash must be doubled: write "$\\\\frac{a}{b}$", not "$\\frac{a}{b}$".
- Keep picture links like ![figure](img:h3f9a…) exactly as they are: the pictures are stored in Orbit. You can't see those pictures, so never replace a picture (in the text or an option) with your own guess of what it shows.
- Check that every answer you write is really correct, and that every "mcq" has exactly one right option.
- Valid JSON only: double quotes, no comments, no trailing commas.

A small example reply (it fixes the maths in one question, rewrites the options, answer and explanation of another, suspends a third as a repeat of the first, bookmarks a fourth with a note, deletes a fifth, and adds a new question):
${JSON.stringify(QUESTION_EDIT_EXAMPLE, null, 2)}
`;
}

/** The prompt for an exported file's text: the file inline when it fits, else the attach version. */
export function questionEditPromptFor(fileText: string): { prompt: string; attached: boolean } {
  const inline = questionEditPrompt(fileText);
  if (inline.length <= PROMPT_LIMIT) return { prompt: inline, attached: false };
  return { prompt: questionEditPrompt(null), attached: true };
}
