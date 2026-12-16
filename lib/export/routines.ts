// routines.json in the export zip (lib/export/zip.ts), when "Routines file" is on (lib/export/options.ts): every day
// routine (tables day_routines and day_routine_ticks, docs/PLANS.md §6) written out to read, one entry per date, oldest
// first, with the steps ticked on it. For reading only (an AI chat or a person): nothing imports it; progress.json
// is the file that restores routines.

import type { IsoDate } from "@/types/tables";

export const ROUTINES_FILE = "routines.json";
export const ROUTINES_FORMAT = "orbit-routines";
export const ROUTINES_VERSION = 1;

export interface RoutineRow {
  on_date: IsoDate;
  routine: string; // JSON text (the checked orbit-routine file, lib/routineFile.ts)
  saved_at: number;
}
export interface RoutineTickRow {
  on_date: IsoDate;
  step: string; // `<quest id>:<step index from 0>`
  done_at: number;
}

export interface RoutinesFile {
  format: typeof ROUTINES_FORMAT;
  version: number;
  exported_at: number;
  about: string;
  days: { date: IsoDate; saved_at: number; routine: unknown; ticked: { step: string; done_at: number }[] }[];
}

/** The rows → routines.json's object. Null when there are no routines (the file is then left out). */
export function routinesToFile(rows: readonly RoutineRow[], ticks: readonly RoutineTickRow[], now: number) {
  if (!rows.length) return null;
  const byDate = new Map<string, { step: string; done_at: number }[]>();
  for (const t of ticks) {
    const list = byDate.get(t.on_date) ?? [];
    list.push({ step: t.step, done_at: t.done_at });
    byDate.set(t.on_date, list);
  }
  const file: RoutinesFile = {
    format: ROUTINES_FORMAT,
    version: ROUTINES_VERSION,
    exported_at: now,
    about:
      "Day routines from Orbit: each day broken into quests (each with steps) and a timeline. `ticked` lists the steps done, as `<quest id>:<step index from 0>`, with when (Unix milliseconds). For reading only.",
    days: [...rows]
      .sort((a, b) => (a.on_date < b.on_date ? -1 : a.on_date > b.on_date ? 1 : 0))
      .map((r) => ({
        date: r.on_date,
        saved_at: r.saved_at,
        routine: readJson(r.routine),
        ticked: (byDate.get(r.on_date) ?? []).sort((a, b) => (a.step < b.step ? -1 : a.step > b.step ? 1 : 0)),
      })),
  };
  return file;
}

/** The saved text as an object (the table only takes valid JSON); the text itself if it ever isn't. */
function readJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
