"use client";
// Shared dialog for editing one plan day (used by /plan, /plan/list, and ?edit=<date>).
// Supports title, type, hours, note, tasks (edit, reorder up, add, remove), linked questions,
// copy/paste links, delete day, and locked-day "Add more questions".

import { useEffect, useState } from "react";
import { KIND_LABEL } from "@/components/dashboard/kit";
import { IconPlus, IconTrash } from "@/components/icons";
import { AddQuestions, type Clock } from "@/components/planner/PlanActions";
import {
  Button,
  Callout,
  Code,
  CopyButton,
  Dialog,
  Dropdown,
  Heading,
  Pill,
  Spinner,
  Text,
  TextArea,
  TextField,
  useToast,
} from "@/components/ui";
import { dayLock, lockLabel } from "@/lib/dashboard";
import { formatLong, type IsoDate } from "@/lib/dates";
import { dbCall, useMutation, useQuery } from "@/lib/db/client";
import { previewText } from "@/lib/manage";
import { checkDay, idsFromText, type DayForm } from "@/lib/planEdit";
import { DAY_KINDS, LIMITS } from "@/lib/planFile";

type Hit = { stem: string | null; topic: string | null };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
let copiedLinks: string[] = [];

export function EditDayDialog({
  open,
  onClose,
  date,
  clock,
}: {
  open: boolean;
  onClose: () => void;
  date: IsoDate | null;
  clock: Clock;
}) {
  const { data: editDays } = useQuery("plan.editDays");
  const addDay = useMutation("plan.addDay");
  const toast = useToast();
  const [addingMore, setAddingMore] = useState(false);

  if (!date) return null;
  const dayMeta = editDays?.days.find((d) => d.on_date === date) ?? null;
  const locked = dayLock(date, clock.today, clock.hour) === "locked";

  const handleCreate = async () => {
    const r = await addDay.run({ date });
    if (!r) return;
    if (!r.ok) return toast(r.error, "error");
    toast(`Added **${formatLong(date)}**.`, "success");
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        size="wide"
        title={`Edit ${formatLong(date)}`}
        footer={
          locked || !dayMeta ? (
            <Button variant="soft" onClick={onClose}>
              Close
            </Button>
          ) : undefined
        }
      >
        {!dayMeta ? (
          <div className="grid justify-items-start gap-3">
            <Text variant="muted">Nothing is planned for this date yet.</Text>
            {!locked && (
              <Button
                variant="primary"
                icon={<IconPlus />}
                loading={addDay.pending}
                onClick={() => void handleCreate()}
              >
                Add this day to the plan
              </Button>
            )}
          </div>
        ) : (
          <DayEditorBody
            dayId={dayMeta.id}
            date={date}
            locked={locked}
            clock={clock}
            onClose={onClose}
            onAddMore={() => setAddingMore(true)}
          />
        )}
      </Dialog>

      <AddQuestions open={addingMore} onClose={() => setAddingMore(false)} clock={clock} date={date} />
    </>
  );
}

function DayEditorBody({
  dayId,
  date,
  locked,
  clock,
  onClose,
  onAddMore,
}: {
  dayId: string;
  date: IsoDate;
  locked: boolean;
  clock: Clock;
  onClose: () => void;
  onAddMore: () => void;
}) {
  const toast = useToast();
  const { data } = useQuery("plan.editDay", { dayId });
  const save = useMutation("plan.saveDay");
  const del = useMutation("plan.deleteDay");
  const [form, setForm] = useState<DayForm | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [known, setKnown] = useState<Map<string, Hit>>(new Map());
  const [find, setFind] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [askDelete, setAskDelete] = useState(false);
  const { data: hits } = useQuery("plan.findQuestions", { search: find });

  useEffect(() => {
    if (!data || form) return;
    setForm({
      title: data.day.title ?? "",
      kind: data.day.kind,
      hours: data.day.hours === null ? "" : String(data.day.hours),
      note: data.day.note ?? "",
      tasks: data.tasks.map((t) => ({ id: t.id, body: t.body })),
      questions: data.questions.map((q) => q.id),
    });
    setDone(new Set(data.tasks.filter((t) => t.done).map((t) => t.id)));
    setKnown(new Map(data.questions.map((q) => [q.id, { stem: q.stem, topic: q.topic }])));
  }, [data, form]);

  if (!data || !form) return <Spinner label="Opening the day" />;

  const set = (patch: Partial<DayForm>) => setForm({ ...form, ...patch });
  const setTask = (i: number, body: string) => set({ tasks: form.tasks.map((t, j) => (j === i ? { ...t, body } : t)) });
  const moveTaskUp = (i: number) => {
    if (i <= 0) return;
    const next = [...form.tasks];
    const [item] = next.splice(i, 1);
    next.splice(i - 1, 0, item);
    set({ tasks: next });
  };
  const learn = (rows: { id: string; stem: string | null; topic: string | null }[]) =>
    setKnown((m) => new Map([...m, ...rows.map((r) => [r.id, { stem: r.stem, topic: r.topic }] as const)]));

  const copyLinks = () => {
    copiedLinks = form.questions;
    toast(`Copied ${plural(form.questions.length, "link")}. Open another day and press **Paste links**.`);
  };

  const pasteLinks = async () => {
    let text = "";
    try {
      text = await navigator.clipboard.readText();
    } catch {
      /* fallback to in-memory copy */
    }
    let ids = idsFromText(text);
    let found = ids.length ? await dbCall("plan.findQuestions", { search: "", ids }) : [];
    if (!found.length && copiedLinks.length) {
      ids = copiedLinks;
      found = await dbCall("plan.findQuestions", { search: "", ids });
    }
    const fresh = found.filter((h) => !form.questions.includes(h.id));
    if (!fresh.length) {
      return toast(
        ids.length
          ? "Those questions are linked here already, or aren't practice questions in your bank."
          : "Nothing to paste. Press **Copy all links** on another day first.",
        "error",
      );
    }
    learn(fresh);
    set({ questions: [...form.questions, ...fresh.map((h) => h.id)] });
    toast(`Pasted ${plural(fresh.length, "link")}. Save the day to keep them.`);
  };

  const handleSave = async () => {
    const checked = checkDay(form);
    if (!checked.day) return setErrors(checked.errors);
    const r = await save.run({ ...clock, dayId, form });
    if (!r) return;
    if (!r.ok) return setErrors(r.errors);
    toast(
      `Saved **${formatLong(date)}**: ${plural(r.tasks, "task")}, ${plural(r.questions, "linked question")}.`,
      "success",
    );
    onClose();
  };

  const handleDelete = async () => {
    const r = await del.run({ ...clock, dayId });
    if (!r) return;
    if (!r.ok) return toast(r.error, "error");
    toast(`Deleted **${formatLong(date)}**.`, "success");
    onClose();
  };

  const searchHits = (hits ?? []).filter((h) => !form.questions.includes(h.id));

  return (
    <div className="grid gap-4">
      {locked && (
        <Callout tone="caution" title={date === clock.today ? "Today is locked" : "This day is over"}>
          <Text>
            {date === clock.today
              ? `It locked at ${lockLabel()}. You can still tick tasks and questions, and **add** more questions.`
              : "It can't be changed any more. You can still tick its tasks."}
          </Text>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {date === clock.today && (
              <Button size="sm" variant="primary" onClick={onAddMore}>
                Add more questions
              </Button>
            )}
            {form.questions.length > 0 && (
              <CopyButton
                size="sm"
                text={() => form.questions.join("\n")}
                label="Copy this day's links"
                copiedLabel="Copied"
                onCopied={copyLinks}
              />
            )}
          </div>
        </Callout>
      )}

      <fieldset disabled={locked} className="m-0 grid min-w-0 gap-4 border-0 p-0">
        <div className="grid grid-cols-3 gap-3 rounded-[13px] bg-sheet-2 p-3.5 max-[650px]:grid-cols-1">
          <TextField
            label="Title"
            value={form.title}
            maxLength={LIMITS.title}
            onChange={(e) => set({ title: e.target.value })}
          />
          <Dropdown
            label="Type"
            value={form.kind}
            onChange={(k) => set({ kind: k })}
            options={DAY_KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))}
          />
          <TextField
            label="Hours"
            type="number"
            min={0}
            max={24}
            step={0.5}
            value={form.hours}
            onChange={(e) => set({ hours: e.target.value })}
            placeholder="Not set"
          />
        </div>

        <TextArea
          label="Note"
          value={form.note}
          rows={2}
          maxLength={LIMITS.note}
          onChange={(e) => set({ note: e.target.value })}
          placeholder="Optional: anything to remember about this day"
        />

        {/* Tasks */}
        <div className="grid gap-2">
          <Heading level={3} className="text-lg text-ink">
            Tasks
          </Heading>
          {form.tasks.length === 0 && <Text variant="muted">No tasks on this day.</Text>}
          {form.tasks.map((task, idx) => (
            <div key={task.id ?? `new-${idx}`} className="flex flex-wrap items-center gap-2">
              <TextField
                className="min-w-[180px] flex-1"
                aria-label={`Task ${idx + 1}`}
                value={task.body}
                maxLength={LIMITS.task}
                onChange={(e) => setTask(idx, e.target.value)}
              />
              {task.id !== null && done.has(task.id) && <Pill tone="green">ticked</Pill>}
              <Button size="sm" variant="soft" disabled={idx === 0} onClick={() => moveTaskUp(idx)}>
                Up
              </Button>
              <Button size="sm" variant="soft" onClick={() => set({ tasks: form.tasks.filter((_, j) => j !== idx) })}>
                Remove
              </Button>
            </div>
          ))}
          <div>
            <Button
              variant="soft"
              size="sm"
              icon={<IconPlus />}
              disabled={form.tasks.length >= LIMITS.tasks}
              onClick={() => set({ tasks: [...form.tasks, { id: null, body: "" }] })}
            >
              Add a task
            </Button>
          </div>
        </div>

        {/* Linked questions */}
        <div className="grid gap-2">
          <Heading level={3} className="text-lg text-ink">
            {`Linked questions, ${form.questions.length}`}
          </Heading>
          {form.questions.length === 0 ? (
            <Text variant="muted">None yet.</Text>
          ) : (
            form.questions.map((id) => {
              const q = known.get(id);
              return (
                <div key={id} className="flex items-center gap-2.5 rounded-[9px] border border-line px-3 py-2">
                  <div className="grid min-w-0 flex-1 gap-0.5">
                    <span>
                      <Code>{id}</Code>
                    </span>
                    <Text as="span" variant="small">
                      {q?.stem
                        ? `${q.topic ? `${q.topic}: ` : ""}${previewText(q.stem, 90)}`
                        : "No longer in your question bank"}
                    </Text>
                  </div>
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={() => set({ questions: form.questions.filter((x) => x !== id) })}
                  >
                    Unlink
                  </Button>
                </div>
              );
            })
          )}
          {!locked && (
            <div className="flex flex-wrap gap-2">
              {form.questions.length > 0 && (
                <CopyButton
                  size="sm"
                  text={() => form.questions.join("\n")}
                  label="Copy all links"
                  copiedLabel="Copied"
                  onCopied={copyLinks}
                />
              )}
              <Button size="sm" variant="soft" onClick={() => void pasteLinks()}>
                Paste links
              </Button>
              {form.questions.length > 0 && (
                <Button size="sm" variant="soft" onClick={() => set({ questions: [] })}>
                  Remove all
                </Button>
              )}
            </div>
          )}
          {!locked && (
            <>
              <TextField
                label="Find a question to add"
                value={find}
                onChange={(e) => setFind(e.target.value)}
                placeholder="Part of its ID, topic or text"
              />
              {find.trim() &&
                (searchHits.length === 0 ? (
                  <Text variant="small">No match in your practice questions.</Text>
                ) : (
                  <div className="grid gap-1">
                    {searchHits.slice(0, 5).map((h) => (
                      <div
                        key={h.id}
                        className="flex items-center gap-2.5 rounded-[8px] border border-line px-2.5 py-2"
                      >
                        <div className="grid min-w-0 flex-1 gap-0.5">
                          <span>
                            <Code>{h.id}</Code>
                          </span>
                          <Text as="span" variant="small">{`${h.topic}: ${previewText(h.stem, 90)}`}</Text>
                        </div>
                        <Button
                          size="sm"
                          variant="soft"
                          disabled={form.questions.length >= LIMITS.questions}
                          onClick={() => {
                            learn([h]);
                            set({ questions: [...form.questions, h.id] });
                          }}
                        >
                          Add
                        </Button>
                      </div>
                    ))}
                  </div>
                ))}
            </>
          )}
        </div>
      </fieldset>

      {errors.length > 0 && (
        <Callout tone="caution" title="Fix this first">
          <ul className="m-0 grid gap-1 pl-5">
            {errors.map((e) => (
              <li key={e}>
                <Text as="span">{e}</Text>
              </li>
            ))}
          </ul>
        </Callout>
      )}

      {!locked && (
        <div className="flex flex-wrap items-center gap-2 border-t-2 border-line pt-3">
          {askDelete ? (
            <>
              <Text variant="small" className="mr-auto">
                Delete this day, its tasks, ticks and linked questions? Your answers stay.
              </Text>
              <Button variant="danger" icon={<IconTrash />} loading={del.pending} onClick={() => void handleDelete()}>
                Delete the day
              </Button>
              <Button variant="soft" onClick={() => setAskDelete(false)}>
                Keep it
              </Button>
            </>
          ) : (
            <>
              <Button variant="soft" icon={<IconTrash />} onClick={() => setAskDelete(true)}>
                Delete this day
              </Button>
              <span className="flex-1" />
              <Button variant="soft" onClick={onClose}>
                Cancel
              </Button>
              <Button variant="primary" loading={save.pending} onClick={() => void handleSave()}>
                Save this day
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
