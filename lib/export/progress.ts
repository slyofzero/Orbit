// Makes the export zip (lib/export/zip.ts) from what is in the database now, holding what the user chose
// (lib/export/options.ts). Used by the Export button and by the daily backup (lib/export/daily.ts). Browser only.

import type { zipBackup } from "@/lib/export/zip";
import type { ZipReply } from "@/lib/export/zipWorker";
import { todayIST } from "@/lib/dates";
import { dbCall } from "@/lib/db/client";
import { statsToFile } from "@/lib/export/stats";

export interface ProgressExport {
  fileName: string;
  blob: Blob;
  inside: string[]; // what the zip holds, in words
  questions: number;
  answers: number;
}

export async function exportProgress(): Promise<ProgressExport> {
  const r = await dbCall("backup.export", {});
  const { options } = r; // the files the user turned off aren't even made
  const today = todayIST();
  const [bank, plan, summary] = await Promise.all([
    options.questions ? dbCall("manage.export", { packId: null }) : null,
    options.plan ? dbCall("plan.export") : null,
    options.stats ? dbCall("stats.summary", { today }) : null,
  ]);
  const stats = summary ? statsToFile(summary, today, Date.now()) : null;
  const questions = bank && (bank.questions || bank.mocks) ? bank.file : null;
  const mistakes = options.mistakes ? r.mistakes : null;
  const bytes = await zipInWorker({
    progress: r.text,
    questions,
    plan: plan?.file ?? null,
    mistakes,
    stats,
    routines: r.routines,
    routinesInProgress: options.routinesInProgress,
    context: r.context,
  });
  return {
    fileName: `orbit-backup-${today}.zip`,
    blob: new Blob([bytes], { type: "application/zip" }),
    inside: [
      "your progress",
      questions ? "your questions" : "",
      plan ? "your plan" : "",
      mistakes ? "your mistake log" : "",
      stats ? "your stats" : "",
      r.routines ? "your routines" : "",
      r.context ? "a study summary for AI agents" : "",
    ].filter(Boolean),
    questions: r.questions,
    answers: r.answers,
  };
}

function zipInWorker(files: Parameters<typeof zipBackup>[0]): Promise<Uint8Array<ArrayBuffer>> {
  const worker = new Worker(new URL("@/lib/export/zipWorker.ts", import.meta.url), {
    type: "module",
    name: "orbit-zip",
  });
  return new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<ZipReply>) =>
      "bytes" in e.data ? resolve(e.data.bytes) : reject(new Error(e.data.error));
    worker.onerror = (e) => reject(new Error(e.message || "The zip worker crashed."));
    worker.postMessage(files);
  }).finally(() => worker.terminate());
}
