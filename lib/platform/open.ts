// What a platform database file (db/platform/) needs before it can be used: its tables, everything the browser's first
// database holds, or the changes made to the tables since it was last open (lib/platform/upgrade.ts). All in one
// transaction and checked, so it is either complete or not there at all. The first database is only read from here;
// the worker deletes it once all of it is safely in the new one (lib/platform/oldCopy.ts).

import type { Sql } from "@/lib/db/sql";
import { BACKUP_ORDER } from "@/lib/backup";
import { bulkLoad } from "@/lib/platform/bulk";
import { COMPARE_ALL, compareData } from "@/lib/platform/compareData";
import { moveData } from "@/lib/platform/moveData";
import { changePoints, movePoints, type Memory, type PointCount, type Tools } from "@/lib/platform/movePoints";
import {
  CHANGES,
  applyChange,
  applyChanges,
  latestVersion,
  versionOf,
  type Change,
  type UpgradeStep,
} from "@/lib/platform/upgrade";

/** The version this build's databases have. */
export const PLATFORM_VERSION = latestVersion();

export interface OpenWith {
  schema: string;
  /** The first database, up to date with its own migrations; null = this browser has none. */
  openOld: () => Memory | null;
  memory: () => Memory;
  changes?: readonly Change[]; // tests only
}
export interface Opening {
  from: number; // the version the file had (0 = new)
  steps: UpgradeStep[]; // runSteps; none = it is ready
  ask: boolean; // there is data of the user's to move: ask first, show the progress
  points: PointCount; // filled in by the steps
  close: () => void; // lets go of the first database
}

/** Makes the tables of a new, empty database. */
export function createPlatform(sql: Sql, schema: string, changes: readonly Change[] = CHANGES) {
  sql.exec(schema);
  applyChanges(sql, changes);
}

/** Works out what a file needs. Changes nothing itself. */
export function planOpening(sql: Sql, w: OpenWith): Opening {
  const changes = w.changes ?? CHANGES;
  const latest = latestVersion(changes);
  const from = versionOf(sql);
  if (from > latest)
    throw new Error(
      `This data was saved by a newer version of Orbit (schema ${from}; this one knows ${latest}). Reload the page.`,
    );
  const tools: Tools = { schema: w.schema, memory: w.memory, changes };
  const opening: Opening = { from, steps: [], ask: false, points: { moved: 0, skipped: 0 }, close: () => {} };
  if (from === latest) return opening;

  if (from > 0) {
    opening.ask = true;
    opening.steps = changes
      .filter((c) => c.version > from)
      .map((c) => ({ label: c.label, share: 2, run: () => applyChange(sql, c) }));
    if (sql.get("SELECT 1 FROM restore_points LIMIT 1"))
      opening.steps.push({
        label: "Updating your restore points",
        share: 6,
        run: (tell) => Object.assign(opening.points, changePoints(sql, tools, tell)),
      });
    return opening;
  }

  const old = w.openOld();
  const create = () => createPlatform(sql, w.schema, changes);
  if (!old) {
    opening.steps = [{ label: "Getting Orbit ready", share: 1, run: create }];
    return opening;
  }
  opening.close = old.close;
  const count = (table: string) => old.sql.get<{ n: number }>(`SELECT count(*) AS n FROM ${table}`)!.n;
  const points = count("restore_points");
  opening.ask = points > 0 || ["plans", "questions", "question_answers", "day_routines"].some((t) => count(t) > 0);
  opening.steps = [
    {
      label: "Copying your plan, questions, answers and settings",
      share: 8,
      run: (tell) => {
        const total = BACKUP_ORDER.reduce((n, t) => n + count(t), 1);
        let n = 0;
        sql.exec(w.schema);
        bulkLoad(sql, () => moveData(old.sql, sql, null, () => ++n % 100 === 0 && tell(n / total)));
      },
    },
    {
      label: "Checking that nothing is missing",
      share: 3,
      run: (tell) => {
        const wrong = compareData(old.sql, sql, tell, COMPARE_ALL).filter((c) => !c.same);
        if (wrong.length) throw new Error(`These didn't arrive whole: ${wrong.map((c) => c.what).join(", ")}.`);
        applyChanges(sql, changes);
      },
    },
  ];
  if (points)
    opening.steps.push({
      label: "Moving your restore points",
      share: 1.5 * points,
      run: (tell) => Object.assign(opening.points, movePoints(old.sql, sql, tools, tell)),
    });
  return opening;
}
