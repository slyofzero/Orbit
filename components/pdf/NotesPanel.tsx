"use client";
// The reader's notes: the main point in your words, a card per mark in reading order, and the form for a new or
// changed one. Private notes say so on every card; a comment for the class is a different colour and says that instead.

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Button, Dropdown, IconButton, Pill, RadioGroup, Rich, Segmented, Text, TextArea } from "@/components/ui";
import { CopyButton } from "@/components/ui";
import { IconChat, IconLock, IconPencil, IconTrash, IconX } from "@/components/icons";
import { cx } from "@/components/utils";
import { AreaPicture } from "@/components/pdf/AreaPicture";
import { MARK_LABELS, labelOf, type MarkLabel, type NewMark, type ReaderMark } from "@/components/pdf/types";

type Filter = "all" | MarkLabel | "class";

export function NotesPanel({
  doc,
  marks,
  summary,
  onSummary,
  draft,
  onDraft,
  onSave,
  onChange,
  onRemove,
  onOpenClass,
  onJump,
  onClose,
  canClass,
  readOnly,
  copyText,
  current,
}: {
  doc: PDFDocumentProxy;
  marks: ReaderMark[]; // in reading order
  summary?: string;
  onSummary?: (text: string) => void;
  draft: NewMark | null;
  onDraft: (d: NewMark | null) => void;
  onSave: (d: NewMark) => Promise<boolean>;
  onChange?: (id: string, next: { label: MarkLabel; body: string }) => void;
  onRemove?: (id: string) => void;
  onOpenClass?: (id: string) => void;
  onJump: (m: ReaderMark) => void;
  onClose: () => void;
  canClass: boolean;
  readOnly: boolean;
  copyText: () => string;
  current: string | null;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<{ id: string; label: MarkLabel; body: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const hasClass = marks.some((m) => m.kind === "class");
  const shown = marks.filter((m) => filter === "all" || (filter === "class" ? m.kind === "class" : m.label === filter));

  // a mark clicked on the page: its card comes into view
  useEffect(() => {
    if (current)
      list.current?.querySelector(`[data-card="${CSS.escape(current)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-sheet">
      <div className="flex items-center gap-2 border-b border-line px-3.5 py-2.5">
        <Text as="span" className="mr-auto font-bold">
          Notes
        </Text>
        <CopyButton size="sm" variant="ghost" label="Copy notes" text={copyText} />
        <IconButton size="sm" variant="ghost" label="Close the notes" onClick={onClose}>
          <IconX />
        </IconButton>
      </div>
      <div ref={list} className="grid min-h-0 flex-1 auto-rows-max content-start gap-3 overflow-y-auto p-3.5">
        {draft && (
          <form
            className="grid gap-3 rounded-md border-[1.5px] border-accent bg-pad p-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              await onSave(draft);
              setSaving(false);
            }}
          >
            <Text as="span" className="font-bold">
              {draft.kind === "class" ? "New comment for the class" : "New note"}
            </Text>
            {draft.quote ? (
              <Quote text={draft.quote} />
            ) : (
              draft.rects[0] && <AreaPicture doc={doc} rect={draft.rects[0]} />
            )}
            <TextArea
              autoFocus
              rows={3}
              label={draft.kind === "class" ? "What do you want to say?" : "Your note (optional)"}
              value={draft.body}
              onChange={(e) => onDraft({ ...draft, body: e.target.value })}
            />
            {canClass && (
              <RadioGroup
                legend="Who can see it"
                value={draft.kind}
                onChange={(kind) => onDraft({ ...draft, kind })}
                options={[
                  { value: "note", label: "Only me" },
                  { value: "class", label: "My class" },
                ]}
              />
            )}
            {draft.kind === "note" && (
              <Dropdown
                label="Label"
                value={draft.label}
                onChange={(label: MarkLabel) => onDraft({ ...draft, label })}
                options={MARK_LABELS.map((l) => ({ value: l.value, label: l.name }))}
              />
            )}
            <div className="flex gap-2">
              <Button
                type="submit"
                size="sm"
                variant="primary"
                loading={saving}
                disabled={draft.kind === "class" && !draft.body.trim()}
              >
                {draft.kind === "class" ? "Post" : "Save"}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onDraft(null)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
        {onSummary && <SummaryField value={summary ?? ""} onChange={onSummary} readOnly={readOnly} />}
        {marks.length > 1 && (
          <div className="overflow-x-auto">
            <Segmented
              size="sm"
              label="Which notes"
              value={filter}
              onChange={setFilter}
              segments={[
                { value: "all", label: "All" },
                ...MARK_LABELS.filter((l) => marks.some((m) => m.label === l.value)).map((l) => ({
                  value: l.value as Filter,
                  label: l.name,
                })),
                ...(hasClass ? [{ value: "class" as Filter, label: "Class" }] : []),
              ]}
            />
          </div>
        )}
        {!marks.length && !draft && (
          <Text variant="muted">
            {readOnly
              ? "Students' own notes appear here. You can't see them, and nobody else can."
              : "Select some words on a page to highlight them. For a figure, press **Mark area** and draw a box around it."}
          </Text>
        )}
        {shown.map((m) => {
          const ink = m.kind === "class" ? "var(--violet)" : labelOf(m.label!).ink;
          if (editing?.id === m.id)
            return (
              <form
                key={m.id}
                className="grid gap-3 rounded-md border-[1.5px] border-accent bg-pad p-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  onChange?.(m.id, editing);
                  setEditing(null);
                }}
              >
                <TextArea
                  autoFocus
                  rows={3}
                  label="Your note"
                  value={editing.body}
                  onChange={(e) => setEditing({ ...editing, body: e.target.value })}
                />
                <Dropdown
                  label="Label"
                  value={editing.label}
                  onChange={(label: MarkLabel) => setEditing({ ...editing, label })}
                  options={MARK_LABELS.map((l) => ({ value: l.value, label: l.name }))}
                />
                <div className="flex gap-2">
                  <Button type="submit" size="sm" variant="primary">
                    Save
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                </div>
              </form>
            );
          return (
            <article
              key={m.id}
              data-card={m.id}
              className={cx(
                "grid gap-2 rounded-md border border-line bg-pad p-3 shadow-[inset_4px_0_0_var(--ink-mark)]",
                current === m.id && "ring-2 ring-accent",
              )}
              style={{ "--ink-mark": ink } as React.CSSProperties}
            >
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="ghost" className="-my-1 -ml-2" onClick={() => onJump(m)}>
                  {`Page ${m.page}`}
                </Button>
                <span className="mr-auto text-[0.82rem] font-bold text-gray">
                  {m.kind === "class" ? (m.author ?? "Class") : labelOf(m.label!).name}
                </span>
                {m.kind === "class" && m.teacher && <Pill tone="accent">Instructor</Pill>}
                {m.kind === "note" && m.own && !readOnly && (
                  <>
                    <IconButton
                      size="sm"
                      variant="ghost"
                      label="Change this note"
                      onClick={() => setEditing({ id: m.id, label: m.label!, body: m.body })}
                    >
                      <IconPencil />
                    </IconButton>
                    <IconButton size="sm" variant="ghost" label="Remove this note" onClick={() => onRemove?.(m.id)}>
                      <IconTrash />
                    </IconButton>
                  </>
                )}
              </div>
              {m.quote ? <Quote text={m.quote} /> : m.rects[0] && <AreaPicture doc={doc} rect={m.rects[0]} />}
              {m.body && <Rich block text={m.body} />}
              {m.kind === "class" ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="soft" icon={<IconChat />} onClick={() => onOpenClass?.(m.id)}>
                    {m.replies ? `${m.replies} ${m.replies === 1 ? "reply" : "replies"}` : "Reply"}
                  </Button>
                  <Text as="span" variant="hint">
                    The class can see this
                  </Text>
                </div>
              ) : (
                <span className="flex items-center gap-1.5 text-[0.8rem] text-gray [&_svg]:size-3.5">
                  <IconLock />
                  Only you can see this
                </span>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

const Quote = ({ text }: { text: string }) => (
  <blockquote className="m-0 line-clamp-5 border-l-3 border-line pl-2.5 text-[0.9rem] text-ink-2 italic">
    {text}
  </blockquote>
);

/** Saves by itself a moment after the last key, and when it is left. */
function SummaryField({
  value,
  onChange,
  readOnly,
}: {
  value: string;
  onChange: (v: string) => void;
  readOnly: boolean;
}) {
  const [text, setText] = useState(value);
  const saved = useRef(value);
  const latest = useRef({ text, onChange });
  latest.current = { text, onChange };
  const save = () => {
    if (latest.current.text === saved.current) return;
    saved.current = latest.current.text;
    latest.current.onChange(latest.current.text);
  };
  useEffect(() => {
    const t = setTimeout(save, 700);
    return () => clearTimeout(t);
  }, [text]);
  useEffect(() => save, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on leaving
  return (
    <TextArea
      rows={2}
      label="The main point, in your words"
      hint="Saved as you type. Only you can see it."
      disabled={readOnly}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
    />
  );
}
