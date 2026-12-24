"use client";
// The "type it to confirm" dialog, for every action that deletes a lot (Start fresh, Delete pack, Empty a bank,
// Delete all mock tests, Clear stats): a CAUTION box saying what goes, a box where the phrase must be typed (the
// phrase is a red chip in the label and the placeholder), and a red button that stays off until it matches
// (lib/manage.ts isPhrase: any case, spaces around it ignored). Enter in the box confirms once it matches. Closing
// clears what was typed.

import { useState, type ReactNode } from "react";
import { IconTrash } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { Dialog } from "@/components/ui/Dialog";
import { TextField } from "@/components/ui/Field";
import { txt } from "@/components/utils/txt";
import { isPhrase } from "@/lib/manage";

export function ConfirmDialog({
  open,
  onClose,
  title,
  phrase,
  warning,
  heading = "This cannot be undone.",
  keepLabel = "Cancel",
  confirmLabel,
  pending = false,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  /** what must be typed, lower case, e.g. "start fresh" */
  phrase: string;
  /** what goes and what stays (markdown) */
  warning: string;
  /** the CAUTION box's title; say so here when a restore point can bring it back */
  heading?: string;
  keepLabel?: string;
  confirmLabel: string;
  pending?: boolean;
  /** runs only once the phrase is typed; the dialog closes when it resolves to true */
  onConfirm: () => Promise<boolean>;
}) {
  const [typed, setTyped] = useState("");
  const ready = isPhrase(typed, phrase);
  const close = () => {
    setTyped("");
    onClose();
  };
  const go = async () => {
    if (ready && !pending && (await onConfirm())) close();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      footer={
        <>
          <Button variant="subtle" shape="box" disabled={pending} onClick={close}>
            {keepLabel}
          </Button>
          <Button
            variant="danger"
            shape="box"
            icon={<IconTrash />}
            loading={pending}
            disabled={!ready}
            onClick={() => void go()}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <Callout tone="caution" title={heading}>
        {warning}
      </Callout>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void go();
        }}
      >
        <TextField
          autoFocus
          label={
            <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
              {txt("Type")}
              <span className="rounded-[5px] border border-red/45 bg-red-soft px-1.5 font-mono text-red">
                {txt(phrase)}
              </span>
              {txt("to confirm")}
            </span>
          }
          placeholder={phrase}
          autoComplete="off"
          spellCheck={false}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
      </form>
    </Dialog>
  );
}
