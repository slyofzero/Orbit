"use client";
// Suspending a question (lib/suspend.ts): the dialog that asks for the reason, `useRestoreQuestion` to bring one back, and the
// note practice shows above a suspended question.
// Used by the question editor (so on every practice screen too) and by Manage pack's question tables. The screen behind
// refetches by itself, as after a delete.

import { useState } from "react";
import { IconPause, IconRefresh } from "@/components/icons";
import { SleepingCat } from "@/components/manage/SleepingCat";
import { Button, Dialog, Dropdown, Text, TextField, useToast } from "@/components/ui";
import { useMutation } from "@/lib/db/client";
import { SUSPEND_REASONS, suspendLabel, type SuspendReason } from "@/lib/suspend";
import type { QuestionRow } from "@/types/tables";

const CLOSE_MS = 200; // Dialog's fade-out

/** Brings a suspended question back, with a toast. Resolves to true when it worked. */
export function useRestoreQuestion() {
  const toast = useToast();
  const restore = useMutation("manage.restoreQuestion");
  const run = async (id: string) => {
    const r = await restore.run({ id });
    if (!r) return false; // the hook already showed the error
    if (!r.ok) toast(r.error, "error");
    else toast(`Brought back ${id}.`, "success");
    return r.ok;
  };
  return { run, pending: restore.pending };
}

/** Above a suspended question on a practice screen: the cat asleep on its card, why it is suspended, and Bring back.
 *  Nothing for other questions. */
export function SuspendedNote({ question }: { question: QuestionRow }) {
  const restore = useRestoreQuestion();
  if (question.suspended_at === null) return null;
  return (
    <div className="relative z-1 -mb-3 flex flex-wrap items-end gap-x-4 gap-y-2 px-6 max-[700px]:px-2">
      <SleepingCat />
      <div className="min-w-0 flex-[1_1_240px] pb-2.5">
        <Text className="font-display text-lg! leading-tight! font-semibold! text-on-sky!">
          {`Suspended: ${suspendLabel(question.suspend_reason).toLowerCase()}${question.suspend_of ? ` (of \`${question.suspend_of}\`)` : ""}`}
        </Text>
        <Text className="text-on-sky-2!">{"It isn't counted in your progress or stats."}</Text>
      </div>
      <Button
        icon={<IconRefresh />}
        loading={restore.pending}
        onClick={() => void restore.run(question.id)}
        className="mb-3 min-h-11! rounded-[13px]! bg-wood-dark! px-4! text-sm! font-medium! text-cream! shadow-[0_4px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)]! hover:bg-wood! focus-visible:bg-wood!"
      >
        Bring back
      </Button>
    </div>
  );
}

export function SuspendDialog({
  id,
  unsaved = false,
  onClose,
  onSuspended,
}: {
  id: string;
  /** the editor behind has changes that would be lost: say so */
  unsaved?: boolean;
  /** the dialog has faded out */
  onClose: () => void;
  /** right after it was suspended (`onClose` follows) */
  onSuspended?: () => void;
}) {
  const toast = useToast();
  const suspend = useMutation("manage.suspendQuestion");
  const restore = useRestoreQuestion();
  const [open, setOpen] = useState(true);
  const [reason, setReason] = useState<SuspendReason | null>(null);
  const [of, setOf] = useState(""); // reason "duplicate": the id of the question it repeats
  const needsOf = reason === "duplicate" && !of.trim();

  const close = () => {
    setOpen(false);
    setTimeout(onClose, CLOSE_MS);
  };
  const go = async () => {
    if (!reason) return;
    if (needsOf) return;
    const r = await suspend.run({ id, reason, of: reason === "duplicate" ? of.trim() : null });
    if (!r) return; // the hook already showed the error
    if (!r.ok) return toast(r.error, "error");
    toast(`Suspended ${id}: ${suspendLabel(reason)}.`, "neutral", {
      label: "Undo",
      onClick: () => void restore.run(id),
    });
    onSuspended?.();
    close();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Suspend this question?"
      footer={
        <>
          <Button variant="soft" onClick={close}>
            Cancel
          </Button>
          <Button
            variant="primary"
            icon={<IconPause />}
            loading={suspend.pending}
            disabled={!reason || needsOf}
            onClick={go}
          >
            Suspend
          </Button>
        </>
      }
    >
      {/* tall enough for the open list of reasons */}
      <div className="grid min-h-[280px] content-start gap-3">
        <Dropdown
          label="Reason"
          placeholder="Pick a reason…"
          value={reason}
          onChange={setReason}
          options={SUSPEND_REASONS.map((r) => ({ value: r.value, label: r.label }))}
        />
        {reason === "duplicate" && (
          <TextField
            label="Repeat of which question?"
            placeholder="Its id, e.g. q_3f9a…"
            value={of}
            onChange={(e) => setOf(e.target.value)}
            hint="Find it in Question pack → Questions. The id shows on the suspended question."
          />
        )}
        <Text>
          It stays in its place in practice, dimmed, with its answer showing. It isn't asked in new mock tests and
          doesn't count in your plan, Mistake log or stats, past answers included.
        </Text>
        <Text>You can bring it back any time, with its answers and its plan days.</Text>
        {unsaved && <Text variant="error">Your unsaved changes to this question will be lost. Save them first.</Text>}
      </div>
    </Dialog>
  );
}
