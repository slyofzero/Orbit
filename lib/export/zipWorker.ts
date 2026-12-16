/// <reference lib="webworker" />
// Packs the export zip away from the page: with a big question bank it takes seconds, and the page would freeze.
// Started by lib/export/progress.ts, one per export.

import { zipBackup } from "@/lib/export/zip";

export type ZipReply = { bytes: Uint8Array<ArrayBuffer> } | { error: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = (e: MessageEvent<Parameters<typeof zipBackup>[0]>) => {
  try {
    const bytes = zipBackup(e.data);
    scope.postMessage({ bytes } satisfies ZipReply, [bytes.buffer]);
  } catch (err) {
    scope.postMessage({ error: err instanceof Error ? err.message : String(err) } satisfies ZipReply);
  }
};
