"use client";
// The small "are you sure?" for deleting one thing (a song, a playlist): what goes, No and Yes. For deleting a lot at
// once use ConfirmDialog, where a phrase must be typed.

import { useState, type ReactNode } from "react";
import { IconTrash } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { txt } from "@/components/utils/txt";

export function YesNoDialog({
  open,
  onClose,
  title,
  children,
  yesLabel = "Yes, delete",
  onYes,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  /** what happens, in a sentence (markdown) */
  children?: ReactNode;
  yesLabel?: string;
  /** the dialog closes once it is done */
  onYes: () => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const yes = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onYes();
    } finally {
      setBusy(false);
      onClose();
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="subtle" shape="box" disabled={busy} onClick={onClose}>
            No
          </Button>
          <Button variant="danger" shape="box" icon={<IconTrash />} loading={busy} onClick={() => void yes()}>
            {yesLabel}
          </Button>
        </>
      }
    >
      {txt(children)}
    </Dialog>
  );
}
