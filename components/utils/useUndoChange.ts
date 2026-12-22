"use client";
// "Undo" on the toast of a big change (an import, a bulk edit, a delete-all): rolls back to the restore point the
// change kept just before it ran (`guarded`, lib/db/queries/restorePoints.ts). Call it right after the change:
//   toast("Deleted the whole pack.", "success", await undoChange());

import { useCallback } from "react";
import { useToast, type ToastAction } from "@/components/ui";
import { dbCall, useMutation } from "@/lib/db/client";

export function useUndoChange(): () => Promise<ToastAction | undefined> {
  const toast = useToast();
  const { run } = useMutation("restore.rollback");
  return useCallback(async () => {
    const point = await dbCall("restore.newest").catch(() => null); // no Undo is better than a failed toast
    if (!point) return undefined;
    return {
      label: "Undo",
      onClick: async () => {
        const r = await run({ id: point.id });
        if (!r) return; // the hook already showed the error
        if (!r.ok) return toast(`Couldn't undo: ${r.errors.join(" ")}`, "error");
        toast("Undone. Everything is back to how it was before that change.", "success");
      },
    };
  }, [run, toast]);
}
