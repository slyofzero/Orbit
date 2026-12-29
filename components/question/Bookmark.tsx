"use client";
// Bookmarks on a question (lib/bookmarks.ts): the ribbon button at the top right of every question (not during a mock),
// the dialog that asks why, and the note shown above the question while it is bookmarked. QuestionFrame shows both.
// The screen behind re-reads the question by itself (its query reads `questions`); until then the button shows what
// was just saved, so it never lags.

import { useEffect, useState } from "react";
import { IconBookmark, IconPencil } from "@/components/icons";
import { Button, Dialog, PicturePreview, Rich, RichEditor, Text, useToast } from "@/components/ui";
import { useAddImage } from "@/components/app/ImageStore";
import { cx } from "@/components/utils";
import { useMutation } from "@/lib/db/client";
import { BOOKMARK_NOTE_MAX, cleanNote, noteError } from "@/lib/bookmarks";
import type { QuestionRow } from "@/types/tables";

type Mark = { on: boolean; note: string | null };

/** The question's bookmark: what is stored, or what was just saved until the screen re-reads it. */
function useMark(q: QuestionRow) {
  const stored: Mark = { on: q.bookmarked_at != null, note: q.bookmark_note ?? null };
  const [mine, setMine] = useState<Mark | null>(null);
  useEffect(() => setMine(null), [q.bookmarked_at, q.bookmark_note]); // the fresh row wins
  return [mine ?? stored, setMine] as const;
}

/** The ribbon button, the note bar (null while not bookmarked) and the dialog both open. */
export function useBookmark(q: QuestionRow) {
  const [mark, setMark] = useMark(q);
  const [open, setOpen] = useState(false);
  const dialog = <BookmarkDialog q={q} mark={mark} open={open} onClose={() => setOpen(false)} onSaved={setMark} />;
  const label = mark.on ? "Bookmarked: change the note or remove it" : "Bookmark this question";
  const button = (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={mark.on}
      onClick={() => setOpen(true)}
      className="group absolute top-0 right-2 z-10 grid h-[52px] w-[40px] cursor-pointer justify-items-center bg-transparent focus-visible:outline-none sm:right-[22px]"
    >
      <svg
        viewBox="0 0 28 44"
        width={28}
        height={44}
        aria-hidden="true"
        className={cx(
          "block h-[44px] w-[28px] stroke-[1.6] transition-[fill,stroke] duration-150",
          mark.on
            ? "fill-red stroke-red"
            : "fill-sheet-2 stroke-gray group-hover:stroke-red group-focus-visible:stroke-red",
        )}
      >
        <path d="M1 0H27V42L14 33L1 42Z" />
      </svg>
    </button>
  );
  const note = mark.on ? (
    <div className="flex items-start gap-3 rounded-md border-l-4 border-amber bg-amber-soft py-2 pr-2 pl-3.5">
      <IconBookmark filled className="mt-0.5 size-4 shrink-0 text-amber" />
      <div className="min-w-0 flex-1 text-base">
        {mark.note ? (
          <Rich text={`**Bookmarked:** ${mark.note}`} block />
        ) : (
          <Rich text="**Bookmarked.** No note on why." />
        )}
      </div>
      <Button variant="ghost" size="sm" icon={<IconPencil />} onClick={() => setOpen(true)}>
        {mark.note ? "Edit note" : "Add a note"}
      </Button>
    </div>
  ) : null;
  return { button, note, dialog };
}

/** Asks why (optional) and saves the bookmark; on a bookmarked question it also takes it off. Also used by Manage
 *  pack → Questions → Bookmarked to change a note. */
export function BookmarkDialog({
  q,
  mark,
  open,
  onClose,
  onSaved,
}: {
  q: Pick<QuestionRow, "id">;
  mark: Mark;
  open: boolean;
  onClose: () => void;
  onSaved: (m: Mark) => void;
}) {
  const toast = useToast();
  const save = useMutation("bookmark.save");
  const remove = useMutation("bookmark.remove");
  const addImage = useAddImage(); // pictures in a note: kept by image.sweep while a note names them
  const [text, setText] = useState(mark.note ?? "");
  useEffect(() => {
    if (open) setText(mark.note ?? ""); // each opening starts from the saved note
  }, [open, mark.note]);
  const error = noteError(text);

  const onSave = async () => {
    const r = await save.run({ id: q.id, note: text });
    if (!r) return; // the hook already showed the error
    if (!r.ok) return toast(r.error, "error");
    onSaved({ on: true, note: cleanNote(text) });
    toast(mark.on ? "Bookmark note saved." : "Bookmarked. Find it in Practice, under **Bookmarks**.", "success");
    onClose();
  };
  const onRemove = async () => {
    const r = await remove.run({ id: q.id });
    if (!r) return;
    onSaved({ on: false, note: null });
    toast("Bookmark removed.", "success");
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="wide"
      title={mark.on ? "Your bookmark" : "Bookmark this question"}
      footer={
        <div className="flex w-full flex-wrap items-center gap-2.5">
          {mark.on && (
            <Button variant="danger" loading={remove.pending} onClick={() => void onRemove()}>
              Remove bookmark
            </Button>
          )}
          <Button variant="ghost" className="ml-auto" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={save.pending} disabled={!!error} onClick={() => void onSave()}>
            {mark.on ? "Save note" : "Bookmark"}
          </Button>
        </div>
      }
    >
      <div className="grid gap-2.5">
        <RichEditor
          label="Why are you bookmarking it? (optional)"
          placeholder="e.g. Tricky MSQ trap: option C looks right but isn't"
          value={text}
          onChange={setText}
          onAddImage={addImage}
          rows={4}
          hint={`Shown above the question whenever it comes up again. Up to ${BOOKMARK_NOTE_MAX} characters.`}
        />
        {error && <Text variant="error">{error}</Text>}
        {text.trim() && (
          <div className="grid gap-1.5">
            <Text variant="small" className="font-semibold">
              Preview: how it shows above the question
            </Text>
            <div className="flex items-start gap-3 rounded-md border-l-4 border-amber bg-amber-soft py-2 pr-2 pl-3.5">
              <IconBookmark filled className="mt-0.5 size-4 shrink-0 text-amber" />
              <div className="min-w-0 flex-1 text-base">
                <PicturePreview text={text} onChange={setText} />
              </div>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
