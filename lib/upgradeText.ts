// What the pop-up says after the data moved (components/app/UpgradeDialog.tsx).

export interface Moved {
  questions: number;
  answers: number;
  points: number; // restore points
  skipped: number; // restore points that couldn't be read
  oldDeleted: boolean; // the first database was deleted afterwards (lib/platform/oldCopy.ts)
}

/** "5,813 questions, 960 answers and 20 restore points were moved and checked. …" */
export function movedText(m: Moved | null): string {
  const parts = m
    ? (
        [
          [m.questions, "question"],
          [m.answers, "answer"],
          [m.points, "restore point"],
        ] as const
      )
        .filter(([n]) => n > 0)
        .map(([n, one]) => `${n.toLocaleString("en-IN")} ${one}${n === 1 ? "" : "s"}`)
    : [];
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  return `${list ? `All your data was moved and checked, with ${list}.` : "All your data was moved and checked."}${m?.oldDeleted ? " The old database has been deleted." : ""} You can carry on where you were.`;
}
