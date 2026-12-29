"use client";
// One question card in Question pack → Questions: bg-sheet-2 with a subject-coloured left strip
// (type icon at the top, marks in Laila at the bottom), question text, topic chip, type name,
// difficulty pill, last-attempt status, dotted footer with mono id and Edit / Suspend / Delete buttons.

import { SuspendBarsIcon, TypeIcon } from "@/components/manage/TypeIcon";
import { IconBookmark, IconCheck, IconPencil, IconRefresh, IconTrash, IconX } from "@/components/icons";
import { Button, Pill, Rich, Text } from "@/components/ui";
import type { ResultOf } from "@/lib/db/queries";
import { DIFFICULTY_LABEL, previewText, type QuestionBank } from "@/lib/manage";
import { suspendLabel } from "@/lib/suspend";
import type { Difficulty, QuestionType } from "@/types/tables";

export type QuestionRowItem = ResultOf<"manage.questions">["rows"][number];

const TYPE_NAME: Record<QuestionType, string> = {
  mcq: "Multiple choice",
  msq: "Multiple select",
  nat: "Numeric",
  str: "Short answer",
  code: "Programming",
};

const DIFF_TONE: Record<Difficulty, "green" | "amber" | "red"> = {
  easy: "green",
  medium: "amber",
  hard: "red",
};

const SUBJECT_EDGE = [
  "var(--pond)",
  "var(--brick)",
  "var(--leaf-dark)",
  "var(--plum)",
  "var(--indigo)",
  "var(--wood)",
] as const;

export function subjectEdgeClass(subjectIndex: number): string {
  const safe = subjectIndex >= 0 ? subjectIndex : 0;
  return SUBJECT_EDGE[safe % SUBJECT_EDGE.length];
}

export function PackQuestionCard({
  row,
  bank,
  edgeClass,
  confirming,
  removing,
  restoring,
  onOpen,
  onEdit,
  onNote,
  onSuspend,
  onRestore,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
}: {
  row: QuestionRowItem;
  bank: QuestionBank;
  edgeClass: string;
  confirming: boolean;
  removing: boolean;
  restoring: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onNote: () => void;
  onSuspend: () => void;
  onRestore: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}) {
  const markWord = row.marks === 1 ? "mark" : "marks";
  const colour = edgeClass.startsWith("var(") ? edgeClass : "var(--pond)";
  const note =
    bank === "suspended"
      ? `${suspendLabel(row.suspend_reason)}${row.suspend_of ? ` · ${row.suspend_of}` : ""}`
      : bank === "bookmarked"
        ? row.bookmark_note
          ? previewText(row.bookmark_note, 90)
          : "No note yet"
        : bank === "mock"
          ? (row.place ?? "Not in a mock test")
          : null;

  return (
    <article className="grid min-w-0 grid-cols-[62px_1fr] overflow-hidden rounded-[13px] bg-sheet-2 text-ink shadow-[0_4px_0_var(--line)]">
      <div
        className="flex flex-col items-center px-1 py-3.5 leading-[1.15] text-[#fff8ea] shadow-[inset_-7px_0_0_#0000001f]"
        style={{ background: colour }}
      >
        <TypeIcon type={row.type} className="mb-auto size-7" />
        <span className="mt-3 font-display text-[28px] font-semibold leading-none tabular-nums">{row.marks}</span>
        <span className="text-sm leading-tight">{markWord}</span>
      </div>

      <div className="flex min-w-0 flex-col px-4 pt-3 pb-[11px]">
        <button
          type="button"
          onClick={onOpen}
          className="min-h-[44px] cursor-pointer text-left font-body text-base font-medium leading-[1.45] wrap-anywhere text-ink hover:underline hover:decoration-accent underline-offset-4 focus-visible:outline-none focus-visible:underline focus-visible:decoration-accent"
        >
          <Rich text={previewText(row.stem, 200)} />
        </button>

        {note && (
          <p className="my-0.5 line-clamp-1 font-hand text-base leading-[1.35] text-ink">
            <Rich text={note} />
          </p>
        )}

        <div className="my-[7px] mb-[11px] flex flex-wrap items-center gap-x-[11px] gap-y-[5px] text-sm text-gray">
          <span
            className="rounded-[7px] px-2.5 py-[1px] font-medium text-ink"
            style={{ background: `color-mix(in srgb, ${colour} 32%, var(--sheet))` }}
          >
            <Rich text={row.topic_name} />
          </span>
          <span className="whitespace-nowrap">{TYPE_NAME[row.type]}</span>
          <Pill tone={DIFF_TONE[row.difficulty]}>{DIFFICULTY_LABEL[row.difficulty]}</Pill>
          {row.latest === "correct" && (
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <IconCheck className="size-[15px] stroke-[3] text-leaf" />
              Right last time
            </span>
          )}
          {row.latest === "incorrect" && (
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <IconX className="size-[15px] stroke-[3] text-brick" />
              Wrong last time
            </span>
          )}
        </div>

        <footer className="mt-auto flex flex-wrap items-center gap-1.5 border-t-2 border-dotted border-line pt-[9px]">
          <span className="mr-auto font-mono text-sm text-gray">{row.id}</span>

          {confirming ? (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <Text as="span" variant="small">
                Delete?
              </Text>
              <Button size="sm" variant="danger" loading={removing} onClick={onConfirmDelete}>
                Yes
              </Button>
              <Button size="sm" variant="soft" className="bg-sheet! px-2.5! py-1!" onClick={onCancelDelete}>
                No
              </Button>
            </span>
          ) : (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="soft"
                icon={<IconPencil className="size-4" />}
                className="bg-sheet! px-2.5! py-1! hover:bg-line!"
                onClick={onEdit}
              >
                Edit
              </Button>
              {bank === "bookmarked" ? (
                <Button
                  size="sm"
                  variant="soft"
                  icon={<IconBookmark className="size-4" />}
                  className="bg-sheet! px-2.5! py-1! hover:bg-line!"
                  onClick={onNote}
                >
                  Note
                </Button>
              ) : row.suspend_reason !== null ? (
                <Button
                  size="sm"
                  variant="soft"
                  icon={<IconRefresh className="size-4" />}
                  className="bg-sheet! px-2.5! py-1! hover:bg-line!"
                  disabled={restoring}
                  onClick={onRestore}
                >
                  Bring back
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="soft"
                  icon={<SuspendBarsIcon className="size-4" />}
                  className="bg-sheet! px-2.5! py-1! hover:bg-line!"
                  onClick={onSuspend}
                >
                  Suspend
                </Button>
              )}
              <Button
                size="sm"
                variant="soft"
                icon={<IconTrash className="size-4" />}
                className="bg-sheet! px-2.5! py-1! hover:bg-line!"
                onClick={onAskDelete}
              >
                Delete
              </Button>
            </span>
          )}
        </footer>
      </div>
    </article>
  );
}
