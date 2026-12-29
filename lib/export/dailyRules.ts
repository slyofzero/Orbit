// When the daily backup runs (the browser side is lib/export/daily.ts). Pure, tested in scripts/checks/autoExport.ts.

import type { IsoDate } from "@/lib/dates";

/** What the user chose, and what happened last. `To` is the folder, or "downloads" in browsers with no folder access. */
export interface AutoExport<To = unknown> {
  to: To;
  lastDay: IsoDate | null; // the last plan day a backup was saved on (planToday); set only after the file is written
  lastAt: number | null;
  notNow: IsoDate | null; // the day the user said "Not today" to the permission question
}

/** Pages the daily backup stays away from: a mock test (the welcome screen and first visit, at /, don't run it at all). */
const QUIET = ["/exam"];

/** "save" = save now, "ask" = the browser wants the user's OK first (that needs a click), "wait" = nothing to do.
 *  `today` is the plan's today (planToday), so a day's backup only comes once the day before has ended (3 AM by
 *  default, Settings → Study → The day ends at). Before that hour it is still the day before, already saved. */
export function autoExportStep(p: {
  config: AutoExport | null;
  today: IsoDate;
  path: string;
  permission: PermissionState;
}): "save" | "ask" | "wait" {
  const { config, today } = p;
  // `>=`: backups saved before 13 Dec 2026 noted the calendar date, which can be a day ahead of the plan's
  if (!config || (config.lastDay !== null && config.lastDay >= today)) return "wait";
  if (QUIET.some((q) => p.path === q || p.path.startsWith(`${q}/`))) return "wait";
  if (p.permission === "granted") return "save";
  return config.notNow === today ? "wait" : "ask";
}
