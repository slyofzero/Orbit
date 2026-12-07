// The file "Export progress" saves: orbit-backup-YYYY-MM-DD.zip, holding
//
//   progress.json   the whole backup (lib/backup.ts): the file Import progress takes, enough on its own
//   questions.json  the question bank as an orbit-questions file (query `manage.export`), to share or import again
//   plan.json       the active plan as an orbit-plan file (query `plan.export`)
//   mistakes.json   the Mistake log, small enough to give an AI chat with plan.json (lib/mistakes.ts `mistakesToFile`;
//                   the same as `mistake_log` in progress.json). For reading only: nothing imports it
//
// questions.json is left out when there are no questions, plan.json and mistakes.json when there is no plan. Export
// only: importing takes the .json files, not the zip.

import { strToU8, zipSync } from "fflate";

/** Packs the files. `questions` / `plan` / `mistakes`: the export file's object, or null to leave it out. */
export function zipBackup(p: {
  progress: string;
  questions: object | null;
  plan: object | null;
  mistakes: object | null;
}): Uint8Array<ArrayBuffer> {
  const files: Record<string, Uint8Array> = { "progress.json": strToU8(p.progress) };
  if (p.questions) files["questions.json"] = strToU8(JSON.stringify(p.questions, null, 2));
  if (p.plan) files["plan.json"] = strToU8(JSON.stringify(p.plan, null, 2));
  if (p.mistakes) files["mistakes.json"] = strToU8(JSON.stringify(p.mistakes, null, 2));
  return zipSync(files) as Uint8Array<ArrayBuffer>;
}
