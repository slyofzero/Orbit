// When the daily backup runs (the browser side is lib/autoExport.ts). Pure, tested in scripts/checks/autoExport.ts.

import type { IsoDate } from "@/lib/dates";

/** What the user chose, and what happened last. `To` is the folder, or "downloads" in browsers with no folder access. */
export interface AutoExport<To = unknown> {
  to: To;
  lastDay: IsoDate | null; // the last day a backup was saved (IST); set only after the file is written
  lastAt: number | null;
  notNow: IsoDate | null; // the day the user said "Not today" to the permission question
}

/** Pages the daily backup stays away from: a mock test, and the setup. */
const QUIET = ["/exam", "/onboarding"];

/** "save" = save now, "ask" = the browser wants the user's OK first (that needs a click), "wait" = nothing to do. */
export function autoExportStep(p: {
  config: AutoExport | null;
  today: IsoDate;
  path: string;
  permission: PermissionState;
}): "save" | "ask" | "wait" {
  const { config, today } = p;
  if (!config || config.lastDay === today) return "wait";
  if (QUIET.some((q) => p.path === q || p.path.startsWith(`${q}/`))) return "wait";
  if (p.permission === "granted") return "save";
  return config.notNow === today ? "wait" : "ask";
}
