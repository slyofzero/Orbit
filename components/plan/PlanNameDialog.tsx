"use client";
// Dialog to edit the active plan's name and description, and to save a copy of the plan as a file.

import { useEffect, useState } from "react";
import { Button, Dialog, TextArea, TextField, useToast } from "@/components/ui";
import { useExportPlan } from "@/components/planner/PlanActions";
import { useMutation } from "@/lib/db/client";
import { LIMITS } from "@/lib/planFile";

export function PlanNameDialog({
  open,
  onClose,
  name,
  description,
}: {
  open: boolean;
  onClose: () => void;
  name: string;
  description: string | null;
}) {
  const toast = useToast();
  const save = useMutation("plan.saveDetails");
  const exportPlan = useExportPlan();
  const [n, setN] = useState(name);
  const [d, setD] = useState(description ?? "");
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setN(name);
      setD(description ?? "");
      setError("");
    }
  }, [open, name, description]);

  const handleSave = async () => {
    const r = await save.run({ name: n, description: d });
    if (!r) return;
    if (!r.ok) return setError(r.error);
    setError("");
    toast("Saved the plan's name and description.", "success");
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Name and description"
      footer={
        <>
          <Button
            variant="ghost"
            className="mr-auto"
            loading={exportPlan.pending}
            onClick={() => void exportPlan.run()}
          >
            Save as a file
          </Button>
          <Button variant="soft" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="plan-name-form" variant="primary" disabled={!n.trim()} loading={save.pending}>
            Save
          </Button>
        </>
      }
    >
      <form
        id="plan-name-form"
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSave();
        }}
      >
        <TextField
          label="Name"
          value={n}
          maxLength={LIMITS.name}
          onChange={(e) => setN(e.target.value)}
          error={error || undefined}
        />
        <TextArea
          label="What the plan is for"
          hint="Link questions hands this to the AI."
          value={d}
          rows={3}
          maxLength={LIMITS.description}
          onChange={(e) => setD(e.target.value)}
        />
      </form>
    </Dialog>
  );
}
