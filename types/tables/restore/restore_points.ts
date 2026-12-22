// Table `restore_points`: the whole database as it was just before a big change. docs/STORAGE.md §6.
// The newest RESTORE_KEEP (lib/restorePoints.ts) of kind 'change' are kept, plus at most one 'latest'.
// PRIMARY KEY (id)

export type RestoreKind =
  | "change" // saved just before a big change
  | "latest"; // where the user was before rolling back: "Back to latest"

export interface RestorePointRow {
  id: number;
  kind: RestoreKind;
  label: string; // "Before importing progress"
  created_at: number;
  plan: string | null; // the active plan's name then
  questions: number;
  answers: number;
  data: Uint8Array; // gzipped backup JSON (lib/backup.ts) without the pictures' bytes
}
