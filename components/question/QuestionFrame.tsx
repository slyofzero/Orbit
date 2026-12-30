"use client";
import type { ReactNode } from "react";
import type { QuestionRow } from "@/types/tables";
import type { Verdict } from "@/lib/grade";
import { Button, Pill, Rich, SparkleBadge, useToast } from "@/components/ui";
import { IconCalculator, IconCheck, IconPause, IconPencil, IconRefresh, IconSparkle } from "@/components/icons";
import { cx, txt } from "@/components/utils";
import { useQuestionTools } from "@/components/question/editContext";
import { useQuestionSession } from "@/components/question/sessionContext";
import { useBookmark } from "@/components/question/Bookmark";
import { NumberFlower } from "@/components/question/NumberFlower";
import { QuestionField } from "@/components/question/QuestionField";
import { DIFFICULTY_LABEL, DIFFICULTY_TONE, TYPE_LABEL, fmtMarks } from "@/components/question/format";

export type FrameResult = {
  verdict: Verdict; // null = checked with nothing answered
  selfMarked?: boolean; // the learner judged it themselves (code questions)
  detail?: ReactNode; // e.g. "Correct answer: 3.14"
  marks?: number | null; // a mock review: the marks it earned; null = not marked automatically (code)
  reveal?: boolean; // just show the answer and explanation, no verdict (a suspended question)
};

/** Wrapper for a typed answer (nat / str): after checking, its input turns green (right) or red (wrong). */
export function typedClass(verdict: Verdict | undefined): string {
  return cx(
    "max-w-[380px] [&_input]:min-h-[50px] [&_input]:text-base",
    verdict === "correct" && "[&_input]:border-green [&_input]:bg-[color-mix(in_srgb,var(--green)_17%,var(--sheet-2))]",
    verdict === "incorrect" && "[&_input]:border-red [&_input]:bg-[color-mix(in_srgb,var(--red)_15%,var(--sheet-2))]",
  );
}

/** The shell every question type shares: meta row, stem, answer area, hint, calculator/check row, place/id row.
 *  `exam` drops checking (a mock in progress); a `result` without `onReset` is locked (a mock review). */
export function QuestionFrame({
  question,
  number,
  instruction,
  children,
  result,
  canCheck,
  onCheck,
  onReset,
  actions,
  special = false,
  split = false,
  exam = false,
  skipped = false,
  wrongEarlier = false,
}: {
  question: QuestionRow;
  number?: number; // shows "Q3"
  instruction: ReactNode; // what to do, e.g. "Pick one option."
  children: ReactNode; // the answer area
  result: FrameResult | null; // null = not checked yet
  canCheck: boolean;
  onCheck: () => void;
  onReset?: () => void; // Try again; leave out to lock the result (a mock review)
  actions?: ReactNode; // replaces the Check button (code questions)
  special?: boolean; // 4px accent band on top + sparkle (e.g. question of the day)
  split?: boolean; // wide screens: the stem on the left, the answer area and verdict on the right (code questions)
  exam?: boolean; // a mock in progress: no Check button and no verdict, just the instruction under the answer
  skipped?: boolean; // shows the tilted amber "Skipped" stamp (same style as Right / Not right)
  wrongEarlier?: boolean; // shows the tilted red "Wrong" stamp when retrying a missed question in review
}) {
  const q = question;
  const marks = `${fmtMarks(q.marks)} ${q.marks === 1 ? "mark" : "marks"}`;
  const negative = q.negative_marks > 0 ? `−${fmtMarks(q.negative_marks)} if wrong` : "No negative marking";
  const tools = useQuestionTools();
  const session = useQuestionSession();
  const toast = useToast();
  const bookmark = useBookmark(q); // not during a mock: the ribbon at the top right, the note above the stem
  const suspended = q.suspended_at !== null;
  const place = session.place(q.topic_id);
  const stem = <Rich text={q.stem} block className="text-base leading-[1.55] break-words" />;
  const answer = <div className="grid gap-2.5">{children}</div>;
  const calc = !exam && !suspended && session.calculator;
  const reviewedState = !exam && !suspended ? (session.reviewed?.(q.id) ?? null) : null;

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(q.id);
      toast(`Copied ${q.id}.`, "success");
    } catch {
      toast("Couldn't copy the ID.", "error");
    }
  };

  const hintRow = instruction ? <span className="text-sm text-gray">{txt(instruction)}</span> : null;

  const skippedStamp = wrongEarlier ? (
    <div role="status" className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1.5">
      <span className="inline-block -rotate-2 rounded-[7px] border-2 border-red px-4 pt-2 pb-1.5 font-display text-[28px] leading-none font-semibold text-red">
        Wrong
      </span>
      <span className="text-base text-gray">Got this wrong earlier</span>
    </div>
  ) : skipped ? (
    <div role="status" className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1.5">
      <span className="inline-block -rotate-2 rounded-[7px] border-2 border-amber px-4 pt-2 pb-1.5 font-display text-[28px] leading-none font-semibold text-amber">
        Skipped
      </span>
      <span className="text-base text-gray">Left unanswered earlier</span>
    </div>
  ) : null;

  const reviewBtn = reviewedState ? (
    <Button
      variant="soft"
      icon={<IconCheck />}
      aria-pressed={reviewedState.done}
      aria-label={reviewedState.done ? "Reviewed" : "Mark as reviewed"}
      onClick={reviewedState.toggle}
      className={cx(
        "min-h-11 rounded-[10px]! px-4! font-semibold!",
        reviewedState.done
          ? "bg-green-soft! text-green! shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--green)_45%,transparent)]! hover:bg-green/20!"
          : "bg-sheet-2! text-ink! shadow-[inset_0_0_0_1px_var(--line)]! hover:bg-green-soft! hover:text-green!",
      )}
    >
      {reviewedState.done ? "Reviewed" : "Mark as reviewed"}
    </Button>
  ) : null;

  const footer = exam ? (
    hintRow
  ) : result ? (
    <>
      {!result.reveal ? (
        <VerdictBox q={q} result={result} onReset={onReset} extra={reviewBtn} />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
          {skippedStamp}
          {reviewBtn}
        </div>
      )}
      {q.explanation && (
        <div className="grid gap-1.5 rounded-[9px] bg-sheet-2 px-5 py-4 shadow-[inset_0_0_0_1px_var(--line)]">
          <span className="font-display text-base font-semibold text-accent">Explanation</span>
          <Rich text={q.explanation} block className="break-words" />
        </div>
      )}
    </>
  ) : (
    <>
      {skippedStamp}
      {hintRow}
      <div className="mt-2 flex flex-wrap items-center justify-end gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {reviewBtn}
          {actions ?? (
            <Button variant="primary" icon={<IconCheck />} disabled={!canCheck} onClick={onCheck}>
              Check answer
            </Button>
          )}
        </div>
      </div>
    </>
  );

  const toolBtnClass =
    "min-h-11 text-gray! hover:bg-sheet-2! hover:text-ink! max-[899px]:size-11 max-[899px]:justify-center max-[899px]:px-0";

  return (
    <article
      aria-label={number ? `Question ${number}` : "Question"}
      className={cx(
        "relative grid grid-cols-[minmax(0,1fr)] gap-4",
        exam
          ? "rounded-[14px] bg-sheet px-4 py-[22px] shadow-[0_7px_0_var(--wood-dark)] sm:px-[28px]"
          : "night-card isolate rounded-[22px] bg-sheet/93 px-[44px] pt-8 pb-[58px] text-ink shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--ink)_13%,transparent),0_14px_26px_#0000002e] max-[899px]:rounded-[18px] max-[899px]:px-5 max-[899px]:pt-6 max-[899px]:pb-[52px]",
      )}
    >
      {!exam && (
        <div className="absolute inset-0 -z-10 rounded-[inherit]">
          <QuestionField />
        </div>
      )}
      {special && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 rounded-t-[14px] bg-accent"
        />
      )}
      {!exam && bookmark.button}
      <div className={cx("flex flex-wrap items-center gap-x-4 gap-y-2", !exam && "pr-[44px] max-[899px]:pr-[36px]")}>
        {special && <SparkleBadge />}
        {exam ? (
          <>
            {number !== undefined && (
              <span className="mr-1 font-display text-lg font-semibold text-ink">Question {number}</span>
            )}
            <Pill>{TYPE_LABEL[q.type]}</Pill>
            <Pill tone={DIFFICULTY_TONE[q.difficulty]}>{DIFFICULTY_LABEL[q.difficulty]}</Pill>
            <Pill>{marks}</Pill>
            <Pill>{negative}</Pill>
          </>
        ) : (
          <div className="mr-auto flex min-w-0 items-center gap-4 max-[899px]:gap-2.5">
            {number !== undefined && <NumberFlower number={number} />}
            <div className="grid min-w-0 gap-1">
              <span className="font-display text-[28px] leading-[1.2] font-semibold text-ink max-[899px]:text-xl">
                {TYPE_LABEL[q.type]}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <Pill tone={DIFFICULTY_TONE[q.difficulty]}>{DIFFICULTY_LABEL[q.difficulty]}</Pill>
                <Pill tone="accent">{marks}</Pill>
                <Pill tone={q.negative_marks > 0 ? "red" : "green"}>{negative}</Pill>
              </div>
            </div>
          </div>
        )}
        {(calc || (tools && !exam)) && (
          <div className="flex shrink-0 flex-nowrap items-center gap-1 max-[899px]:-ml-2">
            {calc && (
              <Button
                variant="soft"
                size="sm"
                icon={<IconCalculator />}
                aria-expanded={calc.open}
                aria-label="Calculator"
                onClick={calc.toggle}
                className={cx(
                  "min-h-11 rounded-[10px]! px-3! font-semibold! max-[899px]:size-11 max-[899px]:justify-center max-[899px]:px-0!",
                  calc.open
                    ? "bg-accent! text-on-accent!"
                    : "bg-accent-soft! text-accent! shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_40%,transparent)]! hover:bg-accent/25!",
                )}
              >
                <span className="max-[899px]:sr-only">Calculator</span>
              </Button>
            )}
            {tools && !exam && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<IconPencil />}
                  aria-label="Edit"
                  onClick={() => tools.edit(q.id)}
                  className={toolBtnClass}
                >
                  <span className="max-[899px]:sr-only">Edit</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<IconSparkle />}
                  aria-label="Fix with AI"
                  onClick={() => tools.fix(q.id)}
                  className={toolBtnClass}
                >
                  <span className="max-[899px]:sr-only">Fix with AI</span>
                </Button>
                {!suspended && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<IconPause />}
                    aria-label="Suspend"
                    onClick={() => tools.suspend(q.id)}
                    className={toolBtnClass}
                  >
                    <span className="max-[899px]:sr-only">Suspend</span>
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </div>
      {!exam && bookmark.note}
      {!exam && bookmark.dialog}

      {split ? (
        <div className="grid items-start gap-5 min-[1100px]:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div className="min-[1100px]:sticky min-[1100px]:top-6">{stem}</div>
          <div className="grid gap-4">
            {answer}
            {footer}
          </div>
        </div>
      ) : (
        <>
          {stem}
          {answer}
          {footer}
        </>
      )}

      {!exam && (
        <footer className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-gray">
          <span className="min-w-0 truncate">{place ? txt(`${place.subject}, ${place.topic}`) : null}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void copyId()}
            title="Copy the question's ID"
            className="min-h-11 px-0 font-normal! text-gray! hover:bg-transparent! hover:text-ink! hover:underline"
          >
            {q.id}
          </Button>
        </footer>
      )}
    </article>
  );
}

/** The verdict (right / wrong / not answered, marks, any detail) with Try again beside it. */
function VerdictBox({
  q,
  result,
  onReset,
  extra,
}: {
  q: QuestionRow;
  result: FrameResult;
  onReset?: () => void;
  extra?: ReactNode;
}) {
  const { verdict, selfMarked, detail, marks } = result;
  const by = selfMarked ? " (marked by you)" : "";
  const label =
    marks === null
      ? "Not marked"
      : verdict === "correct"
        ? "Right"
        : verdict === "incorrect"
          ? "Not right"
          : "Not answered";
  const note =
    marks === null
      ? "0"
      : verdict === "correct"
        ? `+${fmtMarks(q.marks)}${q.marks === 1 ? " mark" : " marks"}${by}`
        : verdict === "incorrect"
          ? `${q.negative_marks > 0 ? `In a mock this would cost ${fmtMarks(q.negative_marks)}` : "No marks lost"}${by}`
          : "0";
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2.5">
      <div role="status" className="grid min-w-0 flex-1 gap-1.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span
            className={cx(
              "inline-block -rotate-2 rounded-[7px] border-2 px-4 pt-2 pb-1.5 font-display text-[28px] leading-none font-semibold",
              marks !== null && verdict === "correct"
                ? "border-green text-green"
                : marks !== null && verdict === "incorrect"
                  ? "border-red text-red"
                  : "border-gray text-ink",
            )}
          >
            {label}
          </span>
          <span className="text-base text-gray">{txt(note)}</span>
        </div>
        {detail && <div className="font-semibold break-words text-ink">{txt(detail)}</div>}
      </div>
      {extra}
      {onReset && (
        <Button variant="soft" icon={<IconRefresh />} onClick={onReset}>
          Try again
        </Button>
      )}
    </div>
  );
}
