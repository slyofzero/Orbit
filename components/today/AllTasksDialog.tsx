"use client";
// Full task list dialog for one plan day: search, filter (Still to do / Done / All), tick/untick, and Tick all / Untick all.

import { useMemo, useState } from "react";
import { Button, Checkbox, Dialog, Dropdown, Rich, Text, TextField } from "@/components/ui";
import { formatLong, type IsoDate } from "@/lib/dates";

export type DayTaskItem = { id: string; body: string; done: boolean };
type TaskFilter = "left" | "done" | "all";

const PAGE_SIZE = 50;

export function AllTasksDialog({
  open,
  onClose,
  date,
  note,
  tasks,
  onToggle,
  onTickAll,
}: {
  open: boolean;
  onClose: () => void;
  date: IsoDate;
  /** The plan's note for the day, shown above the list. */
  note?: string;
  tasks: DayTaskItem[];
  onToggle: (taskId: string, done: boolean) => void;
  onTickAll: (done: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<TaskFilter>(() => (tasks.some((t) => !t.done) ? "left" : "all"));
  const [limit, setLimit] = useState(PAGE_SIZE);

  const doneCount = useMemo(() => tasks.filter((t) => t.done).length, [tasks]);
  const allDone = tasks.length > 0 && doneCount === tasks.length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks
      .map((task, index) => ({ task, index }))
      .filter(({ task }) => {
        if (filter === "left" && task.done) return false;
        if (filter === "done" && !task.done) return false;
        if (q && !task.body.toLowerCase().includes(q)) return false;
        return true;
      });
  }, [tasks, query, filter]);

  const shown = filtered.slice(0, limit);
  const more = filtered.length - shown.length;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="wide"
      title={`Tasks on ${formatLong(date)}`}
      footer={
        <>
          {tasks.length > 0 && (
            <Button variant="soft" onClick={() => onTickAll(!allDone)}>
              {allDone ? "Untick all" : "Tick all"}
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      {note && <Rich block text={note} />}
      <div className="grid grid-cols-[minmax(0,1fr)_200px] items-end gap-3 max-[560px]:grid-cols-1">
        <TextField
          label="Find a task"
          type="search"
          autoComplete="off"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(PAGE_SIZE);
          }}
        />
        <Dropdown
          label="Show"
          value={filter}
          onChange={(v) => {
            setFilter(v as TaskFilter);
            setLimit(PAGE_SIZE);
          }}
          options={[
            { value: "left", label: "Still to do" },
            { value: "done", label: "Done" },
            { value: "all", label: "All" },
          ]}
        />
      </div>

      <Text variant="hint" aria-live="polite">
        {`${doneCount} of ${tasks.length} ${tasks.length === 1 ? "task" : "tasks"} done.${query.trim() ? ` ${filtered.length} found.` : ""}`}
      </Text>

      <div className="grid">
        {shown.length === 0 ? (
          <Text variant="muted" className="py-4">
            {query.trim()
              ? "No task has those words."
              : filter === "done"
                ? "Nothing is done yet."
                : "Every task is done."}
          </Text>
        ) : (
          shown.map(({ task, index }) => (
            <div key={task.id} className="grid grid-cols-[28px_minmax(0,1fr)] items-start gap-2 py-1">
              <Text as="span" variant="hint" className="pt-3 text-sm tabular-nums">
                {String(index + 1)}
              </Text>
              <Checkbox
                variant="task"
                checked={task.done}
                burst={tasks.length - doneCount === 1 && !task.done ? 60 : 12}
                onChange={(checked) => onToggle(task.id, checked)}
                label={task.body}
              />
            </div>
          ))
        )}
      </div>

      {more > 0 && (
        <div className="pt-1">
          <Button variant="soft" size="sm" onClick={() => setLimit((current) => current + PAGE_SIZE)}>
            {`Show ${Math.min(PAGE_SIZE, more)} more`}
          </Button>
        </div>
      )}
    </Dialog>
  );
}
