// What Import progress takes: the zip Export progress saved (its progress.json and courses.json are used, the rest is
// for reading), or one of those two files on its own. Everything is checked before anything is saved. Browser-free, so
// scripts/checks/courses.ts tests it.

import { strFromU8, unzipSync } from "fflate";
import { parseBackup, type BackupParse } from "@/lib/backup";
import { COURSES_FILE, COURSES_FOLDER, backupFiles, readCoursesBackup, type CoursesBackup } from "@/lib/courses/backup";
import { unpackFile } from "@/lib/courses/file";
import type { StoredFile } from "@/lib/courses/store";

export interface BackupFile {
  text: string | null; // progress.json as it is
  progress: BackupParse | null; // …and checked
  courses: CoursesBackup | null;
  files: StoredFile[]; // the courses' PDFs and pictures
  missing: number; // files the courses name that aren't in the zip
  errors: string[];
}

/** Most a backup may unpack to: stops a small file from filling the memory. */
const MAX_UNPACKED = 1500 * 1024 * 1024;
class TooBig extends Error {}

export async function readBackupFile(bytes: Uint8Array, hash: (b: Uint8Array) => Promise<string>): Promise<BackupFile> {
  const out: BackupFile = { text: null, progress: null, courses: null, files: [], missing: 0, errors: [] };
  const fail = (...errors: string[]) => ({ ...out, errors });
  let coursesText: string | null = null;
  const packed: [string, Uint8Array][] = [];
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    let entries: Record<string, Uint8Array>;
    try {
      let total = 0;
      entries = unzipSync(bytes, {
        filter: (f) => {
          const wanted = f.name === "progress.json" || f.name === COURSES_FILE || f.name.startsWith(COURSES_FOLDER);
          if (wanted && (total += f.originalSize) > MAX_UNPACKED) throw new TooBig();
          return wanted;
        },
      });
    } catch (e) {
      return fail(
        e instanceof TooBig
          ? "This zip is too big to open. Unzip it and use its progress.json."
          : "This zip is damaged. Use another backup.",
      );
    }
    if (entries["progress.json"]) out.text = strFromU8(entries["progress.json"]);
    if (entries[COURSES_FILE]) coursesText = strFromU8(entries[COURSES_FILE]);
    if (out.text === null && coursesText === null)
      return fail("This zip isn't an Orbit backup: it has no progress.json.");
    for (const [k, v] of Object.entries(entries))
      if (k.startsWith(COURSES_FOLDER)) packed.push([k.slice(COURSES_FOLDER.length), v]);
  } else {
    const text = strFromU8(bytes);
    if (/"format"\s*:\s*"orbit-courses"/.test(text.slice(0, 200))) coursesText = text;
    else out.text = text;
  }
  if (out.text !== null) {
    out.progress = parseBackup(out.text);
    if (!out.progress.backup) return fail(...out.progress.errors);
  }
  if (coursesText !== null) {
    const r = readCoursesBackup(coursesText);
    if (!r.backup) return fail(...r.errors);
    out.courses = r.backup;
    const used = new Set(backupFiles(r.backup));
    for (const [name, b] of packed) {
      const f = await unpackFile(name, b, hash);
      if (f && used.delete(f.hash)) out.files.push(f);
    }
    out.missing = used.size;
  }
  return out;
}
