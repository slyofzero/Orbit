// The file "Export progress" saves: orbit-backup-YYYY-MM-DD.zip, holding
//
//   AGENTS.md           instructions for an AI chat or agent: what each file is for, how to hand changes back
//                       (lib/studyContext.ts agentGuide)
//   study-context.json  everything needed to plan a day or the whole schedule, compact (lib/studyContext.ts)
//   progress.json       the whole backup (lib/backup.ts): the file Import progress takes, enough on its own
//   questions.json      the question bank as an orbit-questions file (query `manage.export`), to share or import again
//   plan.json           the active plan as an orbit-plan file (query `plan.export`)
//   mistakes.json       the Mistake log, small enough to give an AI chat with plan.json (lib/mistakes.ts `mistakesToFile`;
//                       the same as `mistake_log` in progress.json). For reading only: nothing imports it
//
// questions.json is left out when there are no questions, plan.json and mistakes.json when there is no plan,
// study-context.json with neither. AGENTS.md is always there and names only the files that are. Export only:
// importing takes the .json files, not the zip.

import { strToU8, zipSync } from "fflate";
import { CONTEXT_FILE, GUIDE_FILE, agentGuide, contextText, type StudyContextFile } from "@/lib/studyContext";

/** Packs the files. `questions` / `plan` / `mistakes` / `context`: the export file's object, or null to leave it out. */
export function zipBackup(p: {
  progress: string;
  questions: object | null;
  plan: object | null;
  mistakes: object | null;
  context: StudyContextFile | null;
}): Uint8Array<ArrayBuffer> {
  const guide = agentGuide({
    files: { context: !!p.context, plan: !!p.plan, mistakes: !!p.mistakes, questions: !!p.questions },
    today: p.context?.as_of.date ?? null,
    firstChangeable: p.context?.as_of.first_changeable_date ?? null,
    plan: p.context?.plan ? { starts_on: p.context.plan.starts_on, ends_on: p.context.plan.ends_on } : null,
  });
  const files: Record<string, Uint8Array> = {
    [GUIDE_FILE]: strToU8(guide),
    "progress.json": strToU8(p.progress),
  };
  if (p.context) files[CONTEXT_FILE] = strToU8(contextText(p.context));
  if (p.questions) files["questions.json"] = strToU8(JSON.stringify(p.questions, null, 2));
  if (p.plan) files["plan.json"] = strToU8(JSON.stringify(p.plan, null, 2));
  if (p.mistakes) files["mistakes.json"] = strToU8(JSON.stringify(p.mistakes, null, 2));
  return zipSync(files) as Uint8Array<ArrayBuffer>;
}
