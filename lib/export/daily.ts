// The daily backup: on the first visit of each day (IST) Orbit saves the export zip by itself, into a folder the
// user picked once in Settings (Data tab). When it runs: lib/export/dailyRules.ts; who starts it:
// components/app/DailyExport.tsx. Browser only.
//   * Folder access is Chrome and Edge only. Elsewhere the zip goes to the browser's downloads.
//   * The folder is a handle only IndexedDB can keep, so the choice lives there (not in the database: it belongs to
//     this browser, not to a backup). Start fresh clears it (lib/siteData.ts).
//   * One file per day: saving again the same day replaces that day's file. Older days are never touched.

import type { AutoExport } from "@/lib/export/dailyRules";
import { planToday } from "@/lib/dates";
import { dbCall } from "@/lib/db/client";
import { downloadBlob } from "@/lib/download";
import { exportProgress } from "@/lib/export/progress";

export type ExportTo = FileSystemDirectoryHandle | "downloads";
export type ExportConfig = AutoExport<ExportTo>;

const DB = "orbit-auto-export";
const STORE = "config";
const KEY = "default";
const LOCK = "orbit-auto-export";
const CHANNEL = "orbit-auto-export";
const RW = { mode: "readwrite" } as const;

export const canPickFolder = () => typeof window.showDirectoryPicker === "function";
export const placeName = (to: ExportTo) => (to === "downloads" ? "your downloads" : `the folder **${to.name}**`);

// ------------------------------------------------------------------ the saved choice
/** Runs one request. The connection is closed each time, so Start fresh can delete the database. */
async function store<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const readExportConfig = async (): Promise<ExportConfig | null> =>
  (await store<ExportConfig | undefined>("readonly", (s) => s.get(KEY))) ?? null;

/** Saves the choice (null = turned off) and tells every screen that shows it, in all tabs. */
export async function writeExportConfig(config: ExportConfig | null): Promise<void> {
  if (config) await store("readwrite", (s) => s.put(config, KEY));
  else await store("readwrite", (s) => s.delete(KEY));
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage("changed");
  channel.close();
}

export function onExportConfig(fn: () => void): () => void {
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = fn;
  return () => channel.close();
}

// ------------------------------------------------------------------ folder access
/** Opens the folder picker (needs a click). Null when the user closed it. */
export async function pickFolder(): Promise<FileSystemDirectoryHandle | null> {
  try {
    return await window.showDirectoryPicker!({ id: "orbit-backup", ...RW });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return null;
    throw e;
  }
}

export const folderPermission = async (to: ExportTo): Promise<PermissionState> =>
  to === "downloads" ? "granted" : to.queryPermission(RW);

/** Asks for access again if it ran out. Call it first thing in a click handler: the browser wants a fresh click. */
export const allowFolder = async (to: ExportTo): Promise<boolean> =>
  to === "downloads" || (await to.requestPermission(RW)) === "granted";

// ------------------------------------------------------------------ saving
/** Saves today's zip to the chosen place and notes the day. One tab at a time; with `daily`, does nothing (false)
 *  when today's is already saved. Throws in plain words when it can't; the day is then not marked as done. */
export async function saveExport({ daily }: { daily: boolean }): Promise<boolean> {
  return await navigator.locks.request(LOCK, async () => {
    const config = await readExportConfig();
    if (!config) return false;
    const today = planToday(); // the plan's day: the daily one waits until the day before has ended
    if (daily && config.lastDay !== null && config.lastDay >= today) return false;
    // an emptied Orbit must not replace a good backup
    const has = await dbCall("setup.status");
    if (!has.hasPlan && !has.hasQuestions) {
      if (daily) return false;
      throw new Error("there is no plan and there are no questions to save yet.");
    }
    const file = await exportProgress();
    if (config.to === "downloads") downloadBlob(file.fileName, file.blob);
    else await writeInto(config.to, file.fileName, file.blob);
    // the choice may have changed while the zip was being made: leave a newer one alone
    const now = await readExportConfig();
    const same =
      now &&
      (now.to === config.to ||
        (now.to !== "downloads" && config.to !== "downloads" && (await now.to.isSameEntry(config.to))));
    if (same) await writeExportConfig({ ...now, lastDay: today, lastAt: Date.now(), notNow: null });
    return true;
  });
}

/** The browser writes to a side file and swaps it in on close(), so a failed write leaves an earlier file whole. */
async function writeInto(dir: FileSystemDirectoryHandle, name: string, blob: Blob): Promise<void> {
  try {
    const file = await dir.getFileHandle(name, { create: true });
    try {
      const out = await file.createWritable();
      try {
        await out.write(blob);
        await out.close();
      } catch (e) {
        await out.abort().catch(() => {});
        throw e;
      }
    } catch (e) {
      // don't leave the empty file that `create` made: it would look like today's backup
      if ((await file.getFile().catch(() => null))?.size === 0) await dir.removeEntry(name).catch(() => {});
      throw e;
    }
  } catch (e) {
    const kind = e instanceof DOMException ? e.name : "";
    if (kind === "NotFoundError")
      throw new Error(`the folder **${dir.name}** is gone or was moved. Pick it again in Settings, on the Data tab.`);
    if (kind === "NotAllowedError") throw new Error(`the browser didn't allow saving in **${dir.name}**.`);
    if (kind === "QuotaExceededError") throw new Error("the disk is full.");
    throw e;
  }
}
