// Makes the export zip (lib/export/zip.ts) from what is in the database now, holding what the user chose
// (lib/export/options.ts). Used by the Export button and by the daily backup (lib/export/daily.ts); `exportVersion`
// makes the same zip from a restore point. Browser only.

import type { zipBackup } from "@/lib/export/zip";
import type { ZipReply } from "@/lib/export/zipWorker";
import type { StoredFile } from "@/lib/courses/store";
import { dayEnd, planClock, todayIST } from "@/lib/dates";
import { dbCall } from "@/lib/db/client";
import { withVersion } from "@/lib/db/version";
import { promptFiles } from "@/lib/export/prompts";
import { statsToFile } from "@/lib/export/stats";
import { versionFileName } from "@/lib/restorePoints";
import { clockTime } from "@/lib/routineFile";

export interface ProgressExport {
  fileName: string;
  blob: Blob;
  inside: string[]; // what the zip holds, in words
  questions: number;
  answers: number;
}

/** The zip of a restore point: what Export would have given at that moment. */
export const exportVersion = (point: { id: number; created_at: number }): Promise<ProgressExport> =>
  withVersion(point.id, async (call) => ({
    ...(await exportProgress(call, point.created_at)),
    fileName: versionFileName(point.created_at),
  }));

/** `call`: which database to read (the live one unless a restore point is given), `now`: the moment it is as of. */
export async function exportProgress(call: typeof dbCall = dbCall, now = Date.now()): Promise<ProgressExport> {
  const r = await call("backup.export", { now });
  const { options } = r; // the files the user turned off aren't even made
  const today = todayIST(now);
  const [bank, plan, summary] = await Promise.all([
    options.questions ? call("manage.export", { packId: null }) : null,
    options.plan ? call("plan.export") : null,
    options.stats ? call("stats.summary", { today }) : null,
  ]);
  const stats = summary ? statsToFile(summary, today, now) : null;
  const questions = bank && (bank.questions || bank.mocks) ? bank.file : null;
  const mistakes = options.mistakes ? r.mistakes : null;
  const prompts = options.prompts ? await gatherPrompts(call, now) : null;
  const courses = options.courses ? await gatherCourses(call, now) : null;
  const bytes = await zipInWorker({
    progress: r.text,
    questions,
    plan: plan?.file ?? null,
    mistakes,
    stats,
    routines: r.routines,
    routinesInProgress: options.routinesInProgress,
    context: r.context,
    prompts,
    courses,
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
      courses ? "your courses" : "",
      r.context ? "a study summary for AI agents" : "",
      prompts ? "the AI prompts" : "",
    ].filter(Boolean),
    questions: r.questions,
    answers: r.answers,
  };
}

/** Every course, with its files one at a time: together they can be too big for one message. */
async function gatherCourses(call: typeof dbCall, now: number) {
  const r = await call("courses.export", { now });
  if (!r) return null;
  const files: StoredFile[] = [];
  for (const hash of r.files) {
    const f = await call("courses.file", { hash });
    if (f) files.push(f);
  }
  return { backup: r.backup, files };
}

/** The prompts/ folder: each prompt built from the same data its screen in Orbit uses, as of `now`. */
async function gatherPrompts(call: typeof dbCall, now: number) {
  const clock = planClock(now); // the plan's today (a plan day runs past midnight)
  const [patch, link, routine, mocks] = await Promise.all([
    call("plan.patchInput", clock),
    call("plan.linkInput", clock),
    call("routine.promptData", { date: clock.today }),
    call("manage.mocks"),
  ]);
  const mockEdit = mocks.length ? await call("mockEdit.export", { mockIds: mocks.map((m) => m.id) }) : null;
  const linkable = link && link.open > 0 && link.input.questions.length > 0;
  const minutes = Math.floor((now - Date.parse(`${clock.today}T00:00:00+05:30`)) / 60_000);
  return promptFiles({
    today: clock.today,
    patch: patch && patch.days.length ? patch : null,
    link: linkable ? link.input : null,
    routine: routine?.plan
      ? { date: clock.today, today: clock.today, now: clockTime(minutes), dayEnd: dayEnd(), ...routine }
      : null,
    mockEdit: mockEdit?.file ?? null,
  });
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
