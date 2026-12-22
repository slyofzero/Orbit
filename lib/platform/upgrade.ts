// Changing the shape of a browser's saved data (docs/PLATFORM_DATABASE.md, "Changing the tables later"). Whatever is
// needed is a list of steps, run in ONE transaction: all of it is saved, or nothing is. The database worker asks the user first
// and passes the progress on (components/app/UpgradeDialog.tsx).
//
// 🔴 To change the tables once db/platform/ is on `main`: never edit db/platform/*.sql. Add a Change at the end of
// CHANGES with the next version. The live data, new databases and every restore point then go through it, and the user
// sees the same pop-up. Test it like the made-up change in scripts/checks/upgrade.ts.

import { transaction, type Sql } from "@/lib/db/sql";
import { COURSES_CHANGE } from "@/lib/platform/courses";

export interface Change {
  version: number; // 2, 3, … (1 is db/platform/*.sql)
  label: string; // the step the user sees: "Adding room for documents"
  run: (sql: Sql) => void;
}
export const CHANGES: readonly Change[] = [COURSES_CHANGE];

/** Tells how far a step is: 0 to 1, and in words when that helps ("3 of 20"). */
export type Tell = (part: number, detail?: string) => void;
export interface UpgradeStep {
  label: string;
  share: number; // about how long it takes next to the others
  run: (tell: Tell) => void;
}
export interface UpgradeProgress {
  step: number; // index of the step being done
  done: number; // of all steps together, 0 to 1
  detail: string | null;
}

/** The version a database has once every change is made. */
export function latestVersion(changes: readonly Change[] = CHANGES): number {
  changes.forEach((c, i) => {
    if (c.version !== i + 2) throw new Error(`Changes must be numbered 2, 3, 4… without gaps (found ${c.version})`);
  });
  return changes.length + 1;
}
export const versionOf = (sql: Sql) => sql.get<{ user_version: number }>("PRAGMA user_version")!.user_version;

/** Makes the changes a database doesn't have yet. */
export function applyChanges(sql: Sql, changes: readonly Change[] = CHANGES) {
  for (const c of changes) applyChange(sql, c);
}
export function applyChange(sql: Sql, c: Change) {
  if (c.version <= versionOf(sql)) return;
  c.run(sql);
  sql.exec(`PRAGMA user_version = ${c.version}`);
}

/** Runs the steps, all or nothing, and reports about once per percent. */
export function runSteps(sql: Sql, steps: readonly UpgradeStep[], report: (p: UpgradeProgress) => void = () => {}) {
  const total = steps.reduce((n, s) => n + s.share, 0);
  let before = 0;
  let last = "";
  const say = (step: number, done: number, detail: string | null) => {
    const key = `${step} ${Math.floor(done * 100)} ${detail}`;
    if (key !== last) report({ step, done, detail });
    last = key;
  };
  transaction(sql, () => {
    steps.forEach((s, i) => {
      say(i, before / total, null);
      s.run((part, detail) => say(i, (before + s.share * Math.min(1, Math.max(0, part))) / total, detail ?? null));
      before += s.share;
    });
  });
  say(steps.length - 1, 1, null);
}
