// Makes the export zip (lib/export/zip.ts) from what is in the database now. Used by the Export progress button and
// by the daily backup (lib/export/daily.ts). Browser only.

import type { zipBackup } from "@/lib/export/zip";
import type { ZipReply } from "@/lib/export/zipWorker";
import { todayIST } from "@/lib/dates";
import { dbCall } from "@/lib/db/client";

export interface ProgressExport {
  fileName: string;
  blob: Blob;
  inside: string[]; // what the zip holds, in words
  questions: number;
  answers: number;
}

export async function exportProgress(): Promise<ProgressExport> {
  const [r, bank, plan] = await Promise.all([
    dbCall("backup.export", {}),
    dbCall("manage.export", { packId: null }),
    dbCall("plan.export"),
  ]);
  const questions = bank && (bank.questions || bank.mocks) ? bank.file : null;
  const bytes = await zipInWorker({
    progress: r.text,
    questions,
    plan: plan?.file ?? null,
    mistakes: r.mistakes,
    context: r.context,
  });
  return {
    fileName: `orbit-backup-${todayIST()}.zip`,
    blob: new Blob([bytes], { type: "application/zip" }),
    inside: [
      "your progress",
      questions ? "your questions" : "",
      plan ? "your plan" : "",
      r.mistakes ? "your mistake log" : "",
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
