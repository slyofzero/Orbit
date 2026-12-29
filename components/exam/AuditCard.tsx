"use client";
// One question of a mock being looked through (/practice/audit): what it is, its text and its options, with nothing to
// press but its id (copies it) and Edit. The answer is never shown.

import { DIFFICULTY_LABEL, DIFFICULTY_TONE, TYPE_LABEL, fmtMarks, letter } from "@/components/question";
import { Button, Callout, Heading, Pill, Rich, Text, useToast } from "@/components/ui";
import { copyText } from "@/components/ui/CopyButton";
import { cx } from "@/components/utils/cx";
import type { QuestionDetail } from "@/lib/questions";
import { suspendLabel } from "@/lib/suspend";
import type { QuestionRow, QuestionType } from "@/types/tables";

const TYPED_HINT: Partial<Record<QuestionType, string>> = {
  nat: "Type a number.",
  str: "Type your answer.",
  code: "Write your solution, run it on your own machine, then mark how it went.",
};

export function AuditCard({
  question,
  detail,
  number,
  onEdit,
}: {
  question: QuestionRow;
  detail: QuestionDetail;
  number: number;
  onEdit?: () => void;
}) {
  const toast = useToast();
  const options = "options" in detail ? detail.options : null;
  const copyId = async () =>
    (await copyText(question.id)) ? toast(`Copied ${question.id}.`) : toast("Couldn't copy the ID.", "error");
  return (
    <article
      aria-label={`Question ${number}`}
      className="rounded-[14px] bg-sheet px-7 pt-[22px] pb-6 text-ink shadow-[inset_0_0_0_2px_var(--line)] max-[899px]:px-4 max-[899px]:pt-[18px] max-[899px]:pb-5"
    >
      <div className="flex flex-wrap items-center gap-[7px]">
        <Heading level={3} className="mr-1.5 text-lg! leading-[1.25]!">{`Question ${number}`}</Heading>
        <Pill>{TYPE_LABEL[question.type]}</Pill>
        <Pill tone={DIFFICULTY_TONE[question.difficulty]}>{DIFFICULTY_LABEL[question.difficulty]}</Pill>
        <Pill>{`${fmtMarks(question.marks)} ${question.marks === 1 ? "mark" : "marks"}`}</Pill>
        <Pill>
          {question.negative_marks > 0 ? `−${fmtMarks(question.negative_marks)} if wrong` : "No negative marking"}
        </Pill>
      </div>
      <div className="mt-[7px] mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <button
          type="button"
          title="Copy the question's ID"
          onClick={copyId}
          className="min-h-[30px] cursor-pointer rounded-[7px] bg-sheet-2 px-[9px] py-1 font-mono text-sm text-ink hover:bg-line focus-visible:bg-line focus-visible:outline-none"
        >
          {question.id}
        </button>
        {onEdit && (
          <Button variant="ghost" size="sm" className="text-gray!" onClick={onEdit}>
            Edit
          </Button>
        )}
      </div>
      {question.suspended_at !== null && (
        <Callout tone="warn" title="Suspended, left out of the test">
          {suspendLabel(question.suspend_reason)}
        </Callout>
      )}
      <Rich text={question.stem} block className="mt-3.5 mb-1 text-base leading-[1.6] break-words" />
      {options ? (
        <ul className="mt-3.5 grid list-none gap-2.5 p-0">
          {options.map((option, i) => (
            <li
              key={i}
              className="flex min-h-[50px] items-center gap-3.5 rounded-[11px] border-2 border-line px-[15px] py-2.5"
            >
              <span
                className={cx(
                  "grid size-[27px] shrink-0 place-items-center border-2 border-gray text-sm font-semibold text-gray",
                  question.type === "msq" ? "rounded-[7px]" : "rounded-full",
                )}
              >
                {letter(i)}
              </span>
              <Rich text={option} className="min-w-0 flex-1 text-base break-words" />
            </li>
          ))}
        </ul>
      ) : (
        <Text variant="small" className="text-gray!">
          {TYPED_HINT[question.type]}
        </Text>
      )}
    </article>
  );
}
