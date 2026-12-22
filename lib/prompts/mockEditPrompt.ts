// The prompt Manage pack → Mock tests → Edit with JSON copies for any AI chat: the chosen mock tests as an
// "orbit-mock-edit" file (lib/mockEdit.ts) and how to hand back only what changes. It is a product feature
// (AGENTS.md rule 9): it must describe lib/mockEdit.ts exactly, and scripts/checks/mockEdit.ts checks that its
// example passes the reader. When the file is too long for one message (PROMPT_LIMIT), the prompt asks the user to
// attach the downloaded file in the same chat instead. Nothing here may assume a particular exam.

import { PROMPT_LIMIT } from "@/lib/planLinks";
import { EDITABLE, MOCK_EDIT_FORMAT, MOCK_EDIT_VERSION } from "@/lib/mockEdit";
import { LIMITS } from "@/lib/questionFile";

/** A small reply that edits one question, trims a mock and adds a question and a new mock. */
export const MOCK_EDIT_EXAMPLE = {
  format: MOCK_EDIT_FORMAT,
  version: MOCK_EDIT_VERSION,
  mocks: [
    {
      id: "mk_example1",
      minutes: 90,
      sections: [{ name: "Part A", questions: ["q_example1", "new-1"] }],
    },
    {
      name: "Short revision test",
      minutes: 20,
      full_screen: false,
      sections: [{ name: "All questions", questions: ["q_example1"] }],
    },
  ],
  questions: [{ id: "q_example1", text: "What is $\\frac{1}{2} + \\frac{1}{4}$?", answer: "C" }],
  new_questions: [
    {
      id: "new-1",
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
export function mockEditPrompt(file: string | null): string {
  const data =
    file === null
      ? `My mock tests are in the JSON file I attached to this message ("orbit-mock-edit" format). Read the whole file before answering.`
      : `Here are my mock tests as JSON ("orbit-mock-edit" format):\n\n${file}`;
  return `You are helping me edit mock tests (timed practice papers) in an app called Orbit. Orbit reads back a JSON file you write.

${data}

STEP 1: ASK ME FIRST. Unless I already said what I want, ask me (in one short list) what to change: fix questions (wording, maths, options, answers, explanations, marks, difficulty, topics, tags), take questions out of a mock, change a mock's time, name or sections, add questions, or add a new mock test. Wait for my answer.

STEP 2: WRITE THE EDIT FILE. Reply with ONLY the JSON (no text before or after), so I can paste it into Orbit.

How the edit file works:
- "format": "${MOCK_EDIT_FORMAT}", "version": ${MOCK_EDIT_VERSION}.
- "mocks": list every mock test you change, by its "id" exactly as given. Write only the fields that change: "name", "minutes" (whole test, 1 to ${LIMITS.minutes}), "instructions" (null = none), "full_screen" (true / false), "sections".
- "sections", when you write it, is that mock's WHOLE new layout, in order: every section with its "name", optional "minutes" (its own time limit, or leave it out to share the test's clock) and "questions" (the question ids in order). A question left out of every section leaves the mock (questions used only in that mock move to my practice questions). Leave "sections" out entirely to keep the layout as it is. At most ${LIMITS.sections} sections; a question appears once per mock.
- "questions": the questions you change, each with its "id" exactly as given plus ONLY the fields that change (${EDITABLE.join(", ")}). Use null to clear "explanation", "tags" or "starter". Never change "type" (to change a question's type, take it out of its section and add a new one). Leave out questions that don't change. A changed question must be in one of the mocks listed in "mocks".
- "new_questions": questions to add, each in full (subject, topic, type, difficulty, marks, negative_marks, text, options, answer, explanation, tags) with an "id" of your own like "new-1"; put that id in a section's "questions". To add a NEW mock test, add an item to "mocks" with no "id" and give its "name", "minutes" and "sections".

Answers: for "mcq" "answer" is one letter ("A" = first option); for "msq" a list of letters (["A", "C"]); for "nat" a number with an optional "tolerance"; for "str" a text or list of accepted texts (with "match": "exact", "list" or "set"). ALWAYS write "answer" for every "mcq" and "msq" question you put in "questions", even when only its wording or options change: answers are letters, so if an option is replaced, removed or moved, the old letter may now point at the wrong option. Work the answer out again from the new options. Orbit refuses the file when the options change and the option at the old letter is no longer the same one. "code" questions have no answer; the model solution is in "explanation".

Rules:
- Keep every "id" exactly as written; never invent an id for an existing question or mock.
- Text may use Markdown (**bold**, \`code\`, tables written as "| a | b |" rows under a "|---|---|" line) and LaTeX between dollar signs ($x^2$). In JSON every backslash must be doubled: write "$\\\\frac{a}{b}$", not "$\\frac{a}{b}$".
- Keep picture links like ![figure](img:h3f9a…) exactly as they are: the pictures are stored in Orbit. You can't see those pictures, so never replace a picture (in the text or an option) with your own guess of what it shows.
- Check that every answer you write is really correct, and that every "mcq" has exactly one right option.
- Valid JSON only: double quotes, no comments, no trailing commas.

A small example reply (it changes one question, trims a mock to two questions and 90 minutes, adds one new question and one new mock):
${JSON.stringify(MOCK_EDIT_EXAMPLE, null, 2)}
`;
}

/** The prompt for an exported file's text: the file inline when it fits, else the attach version. */
export function mockEditPromptFor(fileText: string): { prompt: string; attached: boolean } {
  const inline = mockEditPrompt(fileText);
  if (inline.length <= PROMPT_LIMIT) return { prompt: inline, attached: false };
  return { prompt: mockEditPrompt(null), attached: true };
}
