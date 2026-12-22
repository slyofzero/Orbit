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
//   stats.json          what the Stats page shows, to read (lib/export/stats.ts)
//   routines.json       the day routines and their ticked steps (lib/export/routines.ts). For reading only
//   courses.json        every course with the user's answers, notes and drafts (lib/courses/backup.ts), and courses/files/
//                       with its PDFs and pictures. Import takes it from the zip itself, not from progress.json
//   prompts/            every AI prompt Orbit gives, as .md files, plus the .json files some of them need
//                       (lib/export/prompts.ts); AGENTS.md lists them
//
// AGENTS.md, study-context.json and progress.json are always made; the user turns the others on and off
// (lib/export/options.ts, applied in lib/export/progress.ts), and progress.json may leave the routines out
// (`left_out`, lib/backup.ts). questions.json is also left out when there are no questions, plan.json and
// mistakes.json when there is no plan, stats.json when nothing was answered, routines.json when there are no routines, study-context.json with neither a
// plan nor a question. AGENTS.md names only the files that are there. Import progress takes the
// whole zip (progress.json and courses.json) or progress.json alone.

import { strToU8, zipSync } from "fflate";
import { COURSES_FILE, COURSES_FOLDER, type CoursesBackup } from "@/lib/courses/backup";
import { packName } from "@/lib/courses/file";
import type { StoredFile } from "@/lib/courses/store";
import type { promptFiles } from "@/lib/export/prompts";
import { ROUTINES_FILE } from "@/lib/export/routines";
import { STATS_FILE } from "@/lib/export/stats";
import { CONTEXT_FILE, GUIDE_FILE, agentGuide, contextText, type StudyContextFile } from "@/lib/studyContext";

/** Packs the files. `questions` / `plan` / `mistakes` / `stats` / `routines` / `context`: the export file's object, or null to
 *  leave it out. `routinesInProgress`: whether progress.json holds the routines (for AGENTS.md). */
export function zipBackup(p: {
  progress: string;
  questions: object | null;
  plan: object | null;
  mistakes: object | null;
  stats: object | null;
  routines: object | null;
  routinesInProgress: boolean;
  context: StudyContextFile | null;
  prompts?: ReturnType<typeof promptFiles> | null;
  courses?: { backup: CoursesBackup; files: StoredFile[] } | null;
}): Uint8Array<ArrayBuffer> {
  const guide = agentGuide({
    files: {
      context: !!p.context,
      plan: !!p.plan,
      mistakes: !!p.mistakes,
      questions: !!p.questions,
      stats: !!p.stats,
      routines: !!p.routines,
      courses: !!p.courses,
    },
    routinesInProgress: p.routinesInProgress,
    today: p.context?.as_of.date ?? null,
    firstChangeable: p.context?.as_of.first_changeable_date ?? null,
    plan: p.context?.plan ? { starts_on: p.context.plan.starts_on, ends_on: p.context.plan.ends_on } : null,
    prompts: p.prompts?.index ?? [],
  });
  const files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {
    [GUIDE_FILE]: strToU8(guide),
    "progress.json": strToU8(p.progress),
  };
  if (p.context) files[CONTEXT_FILE] = strToU8(contextText(p.context));
  if (p.questions) files["questions.json"] = strToU8(JSON.stringify(p.questions, null, 2));
  if (p.plan) files["plan.json"] = strToU8(JSON.stringify(p.plan, null, 2));
  if (p.mistakes) files["mistakes.json"] = strToU8(JSON.stringify(p.mistakes, null, 2));
  if (p.stats) files[STATS_FILE] = strToU8(JSON.stringify(p.stats, null, 2));
  if (p.routines) files[ROUTINES_FILE] = strToU8(JSON.stringify(p.routines, null, 2));
  if (p.courses) {
    files[COURSES_FILE] = strToU8(JSON.stringify(p.courses.backup));
    // packed already: squeezing them again costs time and saves nothing
    for (const f of p.courses.files) files[COURSES_FOLDER + packName(f)] = [f.bytes, { level: 0 }];
  }
  for (const [path, text] of Object.entries(p.prompts?.files ?? {})) files[path] = strToU8(text);
  return zipSync(files) as Uint8Array<ArrayBuffer>;
}
