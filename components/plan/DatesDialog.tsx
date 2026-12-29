"use client";
// "Dates you count down to" dialog: table of milestones with Edit / Remove (with Undo toast)
// and an inline "Add one" form below.

import { useState } from "react";
import { IconSparkle } from "@/components/icons";
import { Button, DatePicker, Dialog, Heading, Table, Text, TextField, useToast, type Column } from "@/components/ui";
import { formatDate, type IsoDate } from "@/lib/dates";
import { useMutation, useQuery } from "@/lib/db/client";
import { checkMilestone, type MilestoneData } from "@/lib/milestones";
import { LIMITS } from "@/lib/planFile";

type EditDraft = { id: string; name: string; date: IsoDate | null; note: string };

export function DatesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const { data } = useQuery("dashboard.milestones");
  const add = useMutation("milestone.add");
  const edit = useMutation("milestone.edit");
  const { run: remove } = useMutation("milestone.remove");
  const { run: undo } = useMutation("milestone.undo");

  const [newName, setNewName] = useState("");
  const [newDate, setNewDate] = useState<IsoDate | null>(null);
  const [newNote, setNewNote] = useState("");
  const [addErrors, setAddErrors] = useState<string[]>([]);

  const [draft, setDraft] = useState<EditDraft | null>(null);
  const [editErrors, setEditErrors] = useState<string[]>([]);

  const list = data ?? [];

  const undoAction = (drop: string | undefined, rows: MilestoneData[]) => ({
    label: "Undo",
    onClick: async () => {
      const r = await undo({ drop, rows });
      if (r && !r.ok) toast(`Couldn't undo: ${r.errors.join(" ")}`, "error");
    },
  });

  const handleAdd = async () => {
    const form = { name: newName, date: newDate, note: newNote };
    const checked = checkMilestone(form);
    if (!checked.milestone) return setAddErrors(checked.errors);
    const r = await add.run({ form });
    if (!r) return;
    if (!r.ok) return setAddErrors(r.errors);
    setAddErrors([]);
    setNewName("");
    setNewDate(null);
    setNewNote("");
    toast(`Added **${checked.milestone.name}**.`, "success", undoAction(r.id, []));
  };

  const handleSaveEdit = async () => {
    if (!draft) return;
    const form = { name: draft.name, date: draft.date, note: draft.note };
    const checked = checkMilestone(form);
    if (!checked.milestone) return setEditErrors(checked.errors);
    const r = await edit.run({ id: draft.id, form });
    if (!r) return;
    if (!r.ok) return setEditErrors(r.errors);
    setDraft(null);
    setEditErrors([]);
    toast(`Saved **${checked.milestone.name}**.`, "success", undoAction(undefined, [r.before]));
  };

  const handleRemove = async (m: MilestoneData) => {
    const before = await remove({ id: m.id });
    if (before) toast(`Removed **${before.name}**.`, "neutral", undoAction(undefined, [before]));
  };

  const columns: Column<MilestoneData>[] = [
    {
      key: "name",
      header: "",
      cell: (m) => (
        <Text as="span" className="font-semibold text-ink">
          {m.name}
        </Text>
      ),
    },
    {
      key: "date",
      header: "Date",
      cell: (m) => <span className="whitespace-nowrap text-ink-2">{formatDate(m.on_date)}</span>,
    },
    {
      key: "note",
      header: "Note",
      cell: (m) => (
        <Text as="span" variant="small">
          {m.note ?? ""}
        </Text>
      ),
    },
    {
      key: "actions",
      header: "",
      cell: (m) => (
        <div className="flex flex-wrap justify-end gap-1.5">
          <Button
            size="sm"
            variant="soft"
            onClick={() => {
              setEditErrors([]);
              setDraft({ id: m.id, name: m.name, date: m.on_date, note: m.note ?? "" });
            }}
          >
            Edit
          </Button>
          <Button size="sm" variant="soft" onClick={() => void handleRemove(m)}>
            Remove
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <Dialog open={open} onClose={onClose} size="wide" title="Dates you count down to">
        <Table
          columns={columns}
          rows={list}
          rowKey={(m) => m.id}
          empty="No dates yet. Add an exam or deadline and the countdown starts."
        />

        <div className="mt-2 grid gap-2.5">
          <Heading level={3} className="flex items-center gap-2 text-lg text-ink">
            <IconSparkle className="size-4 text-accent" />
            Add one
          </Heading>
          <form
            className="grid grid-cols-[minmax(140px,1.2fr)_minmax(150px,1fr)_minmax(140px,1.2fr)_auto] items-end gap-2.5 max-[700px]:grid-cols-1"
            onSubmit={(e) => {
              e.preventDefault();
              void handleAdd();
            }}
          >
            <TextField
              label="Name"
              maxLength={LIMITS.milestoneName}
              placeholder="e.g. Viva"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <DatePicker label="Date" value={newDate} onChange={setNewDate} />
            <TextField
              label="Note (optional)"
              maxLength={LIMITS.milestoneNote}
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
            />
            <Button type="submit" variant="primary" loading={add.pending}>
              Add
            </Button>
          </form>
          {addErrors.map((err) => (
            <Text key={err} variant="error">
              {err}
            </Text>
          ))}
        </div>
      </Dialog>

      <Dialog
        open={draft !== null}
        onClose={() => setDraft(null)}
        title="Edit date"
        footer={
          <>
            <Button variant="soft" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button type="submit" form="edit-milestone-form" variant="primary" loading={edit.pending}>
              Save
            </Button>
          </>
        }
      >
        {draft && (
          <form
            id="edit-milestone-form"
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSaveEdit();
            }}
          >
            <TextField
              label="Name"
              maxLength={LIMITS.milestoneName}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
            <DatePicker label="Date" value={draft.date} onChange={(date) => setDraft({ ...draft, date })} />
            <TextField
              label="Note"
              maxLength={LIMITS.milestoneNote}
              value={draft.note}
              onChange={(e) => setDraft({ ...draft, note: e.target.value })}
            />
            {editErrors.map((err) => (
              <Text key={err} variant="error">
                {err}
              </Text>
            ))}
          </form>
        )}
      </Dialog>
    </>
  );
}
