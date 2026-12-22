// Messages between the page, the database worker and other tabs. Type-only; no code.
//
//   page (leader tab) ⇄ worker            WorkerRequest / WorkerReply
//   every tab ⇄ every tab                 TabMessage over BroadcastChannel("orbit-db:<profile>")

import type { Moved } from "@/lib/upgradeText";

/** What the worker reports once the database is open. */
export interface OpenInfo {
  file: string; // e.g. "/orbit-default.sqlite3" inside the OPFS pool
  sqliteVersion: string;
  schemaVersion: number; // PRAGMA user_version after migrating
  migratedFrom: number; // version before opening (0 = new file)
  reads: Record<string, string[]>; // query name → tables it reads (for live updates)
  openMs: number; // how long opening took
}

export type Reply = { ok: true; data: unknown; changed: string[] } | { ok: false; error: string };

/** Moving the user's data to new tables (lib/platform/upgrade.ts), as the pop-up shows it
 *  (components/app/UpgradeDialog.tsx). */
export interface UpgradeState {
  // ask: waiting for Proceed · waiting: a tab with an older Orbit still holds the database
  // deleted: the data moved on an earlier visit, and the old database has just been deleted
  phase: "ask" | "running" | "done" | "failed" | "waiting" | "deleted";
  steps: string[];
  step: number; // index of the step being done
  done: number; // of all steps together, 0 to 1
  detail: string | null; // how far that step is, in words
  moved: Moved | null; // phase done
}

export type WorkerRequest =
  | { type: "open"; profile: string }
  | { type: "start-upgrade" } // the user pressed Proceed
  | { type: "call"; wid: number; name: string; params: unknown };

export type WorkerReply =
  | { type: "ready"; info: OpenInfo }
  // moving: it failed while moving the user's data to new tables; rescue: all of it as a file, if that could be made
  | { type: "open-failed"; error: string; moving: boolean; rescue: File | null }
  | { type: "upgrade"; state: UpgradeState }
  | { type: "reply"; wid: number; reply: Reply };

export type TabMessage =
  | { type: "who-leads"; from: string } // a tab asking which tab holds the database
  | { type: "leader"; tabId: string; info: OpenInfo } // "I hold it" (sent when taking over, and to answer who-leads)
  | { type: "call"; from: string; id: number; name: string; params: unknown } // follower → leader
  | { type: "result"; to: string; id: number; reply: Reply } // leader → follower
  | { type: "changed"; tables: string[] } // leader → everyone, after a write
  | { type: "upgrade"; state: UpgradeState } // the tab opening the database → everyone
  | { type: "start-upgrade" } // any tab → the one opening the database
  // follower → leader: "your build doesn't know this query, mine does": the leader hands over (client.ts)
  | { type: "outdated"; from: string; leader: string; name: string };
