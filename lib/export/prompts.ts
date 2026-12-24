// The prompts/ folder of the export zip (lib/export/zip.ts, issue #191): every AI prompt Orbit hands out, as files,
// so an agent working in the extracted backup folder can do the task without the user copying prompts out of Orbit.
// Each file is the same prompt the app's copy button gives (built from the same data at export time, so it still
// works pasted as-is into a plain web AI chat, AGENTS.md rule 9), with a short header on top: the task, what to
// attach, and where the reply goes back in Orbit. AGENTS.md indexes them (lib/studyContext.ts `agentGuide`, from
// PROMPT_INDEX). Pure: lib/export/progress.ts gathers the inputs.

import type { IsoDate } from "@/lib/dates";
import { linkFiles, type LinkInput } from "@/lib/planLinks";
import { mockEditPrompt } from "@/lib/prompts/mockEditPrompt";
import { patchPrompt, type PatchInput } from "@/lib/prompts/patchPrompt";
import { planPrompt } from "@/lib/prompts/planPrompt";
import { questionsPrompt } from "@/lib/prompts/questionsPrompt";
import { routineEditPrompt } from "@/lib/prompts/routineEditPrompt";
import { routinePrompt, type RoutinePromptInput } from "@/lib/prompts/routinePrompt";

export const PROMPTS_DIR = "prompts";

/** One prompt as AGENTS.md lists it. `attach`: the files that go with it (paths inside the zip). */
export interface PromptEntry {
  file: string; // e.g. prompts/plan.md
  task: string;
  attach: string[];
  importTo: string; // where the reply is pasted or dropped in Orbit
}

/** What the prompts are built from; null leaves a prompt out (no plan, no questions, every day locked…). */
export interface PromptInputs {
  today: IsoDate;
  patch: PatchInput | null; // plan.patchInput
  link: LinkInput | null; // plan.linkInput, when the plan has an open day and the bank has questions
  routine: RoutinePromptInput | null; // routinePrompt's input for today
  mockEdit: object | null; // mockEdit.export of every mock: the orbit-mock-edit file
}

const fenced = (s: string) => s.replace(/\r\n?/g, "\n").trimEnd();

function page(e: PromptEntry, prompt: string): string {
  return `# ${e.task}

- **Attach:** ${e.attach.length ? e.attach.map((f) => `\`${f}\``).join(", ") : "nothing"}
- **The reply goes to:** ${e.importTo}

Everything below the line is the prompt. Paste it into any AI chat${e.attach.length ? " with the files above attached" : ""}, or, as an agent, follow it yourself and give the user the JSON it asks for.

---

${fenced(prompt)}
`;
}

/** The prompt files (path → text) and their index, in the order AGENTS.md lists them. */
export function promptFiles(x: PromptInputs): { files: Record<string, string>; index: PromptEntry[] } {
  const files: Record<string, string> = {};
  const index: PromptEntry[] = [];
  const add = (e: PromptEntry, prompt: string, extra: Record<string, string> = {}) => {
    index.push(e);
    files[e.file] = page(e, prompt);
    Object.assign(files, extra);
  };
  const p = (name: string) => `${PROMPTS_DIR}/${name}`;
  const json = (v: unknown) => JSON.stringify(v, null, 2);

  add(
    {
      file: p("plan.md"),
      task: "Make a new study plan",
      attach: [],
      importTo:
        "Orbit → Planner → Manage plan → **Upload plan** (it replaces the current plan), or **Load a plan** on the Dashboard when there is none",
    },
    planPrompt(x.today),
  );
  if (x.patch)
    add(
      {
        file: p("day-patch.md"),
        task: "Change some days of the plan (a day patch)",
        attach: [],
        importTo: "Orbit → Planner → Manage plan → Edit plan → **Change days with JSON**",
      },
      patchPrompt(x.today, x.patch),
    );
  if (x.link) {
    const f = linkFiles(x.link);
    add(
      {
        file: p("link-questions.md"),
        task: "Link practice questions to the plan's days",
        attach: [p("link-questions/plan.json"), p("link-questions/question-bank.json")],
        importTo: "Orbit → Planner → Manage plan → **Link questions** → paste the reply",
      },
      f.prompt, // filesPrompt: the files are named plan.json and question-bank.json, as attached
      { [p("link-questions/plan.json")]: json(f.plan), [p("link-questions/question-bank.json")]: json(f.bank) },
    );
  }
  if (x.routine)
    add(
      {
        file: p("routine-today.md"),
        task: `Plan today (${x.routine.date}) as a day routine`,
        attach: [],
        importTo: `Orbit → Planner → pick ${x.routine.date} → **Routine** → paste the reply`,
      },
      routinePrompt(x.routine),
    );
  if (x.routine?.current && x.routine.savedAt != null)
    add(
      {
        file: p("routine-edit.md"),
        task: `Change part of the routine saved for today (${x.routine.date})`,
        attach: [],
        importTo: `Orbit → Planner → pick ${x.routine.date} → **Routine** → **Edit with JSON** → paste or drop the reply`,
      },
      routineEditPrompt(x.routine, { kind: "all" }),
    );
  add(
    {
      file: p("questions-pack.md"),
      task: "Make a question pack (subjects, topics and questions)",
      attach: [],
      importTo: "Orbit → Practice → Manage pack → **Upload**",
    },
    questionsPrompt("pack"),
  );
  add(
    {
      file: p("questions-topics.md"),
      task: "Make practice questions for some topics",
      attach: [],
      importTo: "Orbit → Practice → Manage pack → **Upload**",
    },
    questionsPrompt("topics"),
  );
  add(
    {
      file: p("questions-programming.md"),
      task: "Make programming (code) questions",
      attach: [],
      importTo: "Orbit → Practice → Manage pack → **Upload**",
    },
    questionsPrompt("programming"),
  );
  add(
    {
      file: p("mock-new.md"),
      task: "Make a new mock test",
      attach: [],
      importTo: "Orbit → Practice → Manage pack → Mock tests → **Upload a mock test**",
    },
    questionsPrompt("mocks"),
  );
  if (x.mockEdit)
    add(
      {
        file: p("mock-edit.md"),
        task: "Edit the mock tests (fix questions, change times or sections, add a mock)",
        attach: [p("mock-edit.json")],
        importTo: "Orbit → Practice → Manage pack → Mock tests → **Edit with JSON** → paste or drop the reply",
      },
      mockEditPrompt(null),
      { [p("mock-edit.json")]: json(x.mockEdit) },
    );
  return { files, index };
}
