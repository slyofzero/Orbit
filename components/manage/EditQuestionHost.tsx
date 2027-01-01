"use client";
// Wrap a screen's questions in this and each one gets Edit, Fix with AI and Suspend tools (QuestionFrame).
// Edit opens QuestionEditor, Fix with AI shows FixQuestionDialog alone (the editor follows once its boxes
// are filled), and Suspend opens SuspendDialog.
// Saving runs the same checks as an import (manage.saveQuestion). The screen's own query refetches by itself.

import { useMemo, useState, type ReactNode } from "react";
import { QuestionEditor } from "@/components/manage/QuestionEditor";
import { SuspendDialog } from "@/components/manage/SuspendDialog";
import { EditQuestionContext } from "@/components/question/editContext";
import { useToast } from "@/components/ui";
import { useQuery } from "@/lib/db/client";

type Action = { kind: "edit" | "fix" | "suspend"; id: string };

export function EditQuestionHost({ children }: { children: ReactNode }) {
  const [action, setAction] = useState<Action | null>(null);
  const tools = useMemo(
    () => ({
      edit: (id: string) => setAction({ kind: "edit", id }),
      fix: (id: string) => setAction({ kind: "fix", id }),
      suspend: (id: string) => setAction({ kind: "suspend", id }),
    }),
    [],
  );
  const clear = () => setAction(null);
  return (
    <EditQuestionContext.Provider value={tools}>
      {children}
      {action && (action.kind === "edit" || action.kind === "fix") && (
        <Editing
          key={`${action.kind}:${action.id}`}
          id={action.id}
          startFixing={action.kind === "fix"}
          onDone={clear}
        />
      )}
      {action && action.kind === "suspend" && (
        <SuspendDialog key={`suspend:${action.id}`} id={action.id} onClose={clear} />
      )}
    </EditQuestionContext.Provider>
  );
}

/** Loads the editor's pickers (topics, mocks) only once someone presses Edit or Fix with AI. */
function Editing({ id, startFixing, onDone }: { id: string; startFixing: boolean; onDone: () => void }) {
  const toast = useToast();
  const { data: overview } = useQuery("manage.overview");
  if (!overview) return null;
  return (
    <QuestionEditor
      overview={overview}
      id={id}
      startFixing={startFixing}
      onClose={onDone}
      onSaved={(saved) => {
        toast(`Saved ${saved}.`, "success");
      }}
    />
  );
}
