// Reads a restore point as if it were the live database (lib/db/versionWorker.ts). Browser only.

import { dbCall } from "@/lib/db/client";
import type { VersionReply, VersionRequest } from "@/lib/db/versionWorker";

/** Runs `work` with a `call` that answers like dbCall, from restore point `pointId`; closes it afterwards. */
export async function withVersion<T>(pointId: number, work: (call: typeof dbCall) => Promise<T>): Promise<T> {
  const file = await dbCall("restore.file", { id: pointId });
  if (!file) throw new Error("that restore point is gone. Newer ones have replaced it.");
  const worker = new Worker(new URL("@/lib/db/versionWorker.ts", import.meta.url), {
    type: "module",
    name: "orbit-version",
  });
  const waiting = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  let next = 1;
  worker.onmessage = (e: MessageEvent<VersionReply>) => {
    const w = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    if ("error" in e.data) w?.reject(new Error(e.data.error));
    else w?.resolve(e.data.data);
  };
  worker.onerror = (e) => {
    for (const w of waiting.values()) w.reject(new Error(e.message || "The version worker crashed."));
    waiting.clear();
  };
  const send = (m: VersionRequest) =>
    new Promise<unknown>((resolve, reject) => {
      waiting.set(m.id, { resolve, reject });
      worker.postMessage(m);
    });
  try {
    await send({ type: "open", id: next++, file });
    return await work(((name: string, params?: unknown) =>
      send({ type: "call", id: next++, name, params })) as unknown as typeof dbCall);
  } finally {
    worker.terminate();
  }
}
