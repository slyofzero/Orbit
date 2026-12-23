"use client";
// The recovery code of a new account, shown once. CoursesProvider holds this dialog, and not the sign-in form: a page
// draws itself anew the moment somebody is signed in, and the code must outlast that.

import { useState, useSyncExternalStore } from "react";
import { Button, Checkbox, CopyButton, Dialog, Text } from "@/components/ui";

let shown: string | null = null;
const listeners = new Set<() => void>();
export function showRecovery(code: string | null) {
  shown = code;
  for (const fn of listeners) fn();
}

export function RecoveryDialog() {
  const code = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    () => shown,
    () => null,
  );
  const [safe, setSafe] = useState(false);
  return (
    <Dialog
      open={code !== null}
      locked
      title="Keep your recovery code"
      footer={
        <Button
          variant="primary"
          disabled={!safe}
          onClick={() => {
            setSafe(false);
            showRecovery(null);
          }}
        >
          Go on
        </Button>
      }
    >
      <div className="grid gap-4">
        <Text>
          Orbit doesn't know your email, so it can't send you a new password. If you forget yours, **this code is the
          only way back in**. It is shown only now.
        </Text>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-sheet px-4 py-3">
          <Text as="span" className="font-mono text-lg tracking-wide select-all">
            {code ?? ""}
          </Text>
          <CopyButton text={code ?? ""} label="Copy" size="sm" />
        </div>
        <Checkbox checked={safe} onChange={setSafe} label="I've saved it somewhere safe" />
      </div>
    </Dialog>
  );
}
