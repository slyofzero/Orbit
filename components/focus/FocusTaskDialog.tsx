"use client";
// Dialog to pick which of today's open tasks you are focusing on (or free time with no task).

import { IconCheck } from "@/components/icons";
import { Button, Dialog, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export type FocusTaskItem = {
  id: string;
  label: string;
  meta?: string;
};

export function FocusTaskDialog({
  open,
  tasks,
  selectedId,
  onSelect,
  onClose,
}: {
  open: boolean;
  tasks: FocusTaskItem[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Working on"
      footer={
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="grid gap-2">
        <button
          type="button"
          onClick={() => {
            onSelect(null);
            onClose();
          }}
          className={cx(
            "flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-3 rounded-[12px] px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none",
            selectedId === null ? "bg-green-soft text-ink" : "bg-sheet-2 text-ink hover:bg-line/40",
          )}
        >
          <span className="min-w-0">
            <span className="block font-medium">{txt("Free time, no task picked")}</span>
          </span>
          {selectedId === null && <IconCheck className="size-4 shrink-0 text-green" />}
        </button>

        {tasks.length === 0 ? (
          <Text variant="hint" className="px-1 pt-2">
            No open tasks for today. You can still use Focus for free time.
          </Text>
        ) : (
          tasks.map((task) => {
            const active = selectedId === task.id;
            return (
              <button
                key={task.id}
                type="button"
                onClick={() => {
                  onSelect(task.id);
                  onClose();
                }}
                className={cx(
                  "flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-3 rounded-[12px] px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none",
                  active ? "bg-green-soft text-ink" : "bg-sheet-2 text-ink hover:bg-line/40",
                )}
              >
                <span className="min-w-0">
                  <span className="block font-medium">{txt(task.label)}</span>
                  {task.meta && <span className="block text-sm text-gray">{txt(task.meta)}</span>}
                </span>
                {active && <IconCheck className="size-4 shrink-0 text-green" />}
              </button>
            );
          })
        )}
      </div>
    </Dialog>
  );
}
