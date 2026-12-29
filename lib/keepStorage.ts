// Asks the browser to keep Orbit's storage. Without that, OPFS (the database) is "best effort": the browser may
// clear it on its own when the disk runs low. Chrome and Edge decide by themselves (sites used often are kept);
// Firefox asks the user, so Orbit asks at most once a week by itself, never during a test or before the first plan.
// Asked by components/app/KeepStorage.tsx; shown in Settings → Data and on /dev/db.

import { sizeText } from "@/lib/restorePoints";

export type StorageState = "kept" | "may_clear" | "unknown"; // unknown = the browser can't say
export interface StorageInfo {
  state: StorageState;
  usage: number | null; // bytes
  quota: number | null; // bytes
}
/** The parts of navigator.storage used here (a fake one in tests). */
export type StorageLike = Partial<Pick<StorageManager, "persisted" | "persist" | "estimate">>;

export const ASK_EVERY_MS = 7 * 24 * 60 * 60 * 1000;

/** Whether to ask now without a click. `askedAt` = when Orbit last asked by itself (ms), or null. */
export function shouldAskToKeep(p: { state: StorageState; path: string; askedAt: number | null; now: number }) {
  if (p.state !== "may_clear") return false;
  // a browser prompt could end a full-screen test; the welcome screen has nothing to lose yet
  if (p.path === "/" || /^\/exam(\/|$)/.test(p.path)) return false;
  return p.askedAt === null || p.askedAt > p.now || p.now - p.askedAt >= ASK_EVERY_MS;
}

/** What the browser says now. Never throws. */
export async function readStorage(storage: StorageLike | undefined): Promise<StorageInfo> {
  let state: StorageState = "unknown";
  let usage: number | null = null;
  let quota: number | null = null;
  try {
    if (storage?.persisted) state = (await storage.persisted()) ? "kept" : "may_clear";
  } catch {
    /* blocked: unknown */
  }
  try {
    const e = await storage?.estimate?.();
    usage = e?.usage ?? null;
    quota = e?.quota ?? null;
  } catch {
    /* no estimate here */
  }
  return { state, usage, quota };
}

/** Asks the browser to keep the storage. True if it is kept. Never throws. */
export async function askToKeep(storage: StorageLike | undefined): Promise<boolean> {
  try {
    return (await storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export const STORAGE_LABEL: Record<StorageState, string> = {
  kept: "Kept",
  may_clear: "May be cleared by the browser",
  unknown: "Unknown",
};

/** The Settings row's text: whether the data is safe from the browser, and the space used. */
export function storageAbout({ state, usage, quota }: StorageInfo): string {
  const about = {
    kept: "Kept: the browser won't clear Orbit's data on its own when the disk runs low.",
    may_clear:
      "May be cleared by the browser if the disk runs low. Ask it to keep Orbit's data. If it says no, turn on **Daily backup** so you always have a copy.",
    unknown:
      "This browser can't say whether it keeps Orbit's data. Turn on **Daily backup** so you always have a copy.",
  }[state];
  if (usage === null) return about;
  return `${about} Using ${sizeText(usage)}${quota ? ` of ${sizeText(quota)}` : ""}.`;
}
