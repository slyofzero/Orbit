"use client";
// The flat white question pane of the mock exam screen (meta row, stem, answer input, hint)
// and the bottom action footer (Mark for review and next, Clear response, Back, Next, Save and next).

import { EXAM_BTN_OUTLINE, EXAM_BTN_PRIMARY, EXAM_HEX } from "@/components/exam/examTheme";
import { OptionList } from "@/components/question/OptionList";
import { TYPE_LABEL, fmtMarks } from "@/components/question/format";
import { Button, CodeEditor, Rich, Text, TextField } from "@/components/ui";
import { cx, txt } from "@/components/utils";
import type { ExamResponse } from "@/lib/exam";
import { parseNumber } from "@/lib/grade";
import type { QuestionDetail } from "@/lib/questions";
import type { QuestionCodeRow, QuestionMcqRow, QuestionMsqRow, QuestionRow, QuestionStrRow } from "@/types/tables";

const STR_HOW = {
  exact: "Type your answer.",
  list: "Separate items with commas, in the right order.",
  set: "Separate items with commas, in any order.",
} as const;

function examHint(question: QuestionRow, detail: QuestionDetail): string {
  switch (question.type) {
    case "mcq":
      return "Pick one option.";
    case "msq":
      return "Pick every correct option. All of them must be right to score.";
    case "nat":
      return "Give the exact value.";
    case "str":
      return STR_HOW[(detail as QuestionStrRow).match];
    case "code":
      return "Write your solution. Code questions are not marked automatically.";
  }
}

export function ExamQuestionArea({
  question,
  detail,
  number,
  response,
  onChange,
}: {
  question: QuestionRow;
  detail: QuestionDetail;
  number: number;
  response: ExamResponse;
  onChange: (next: ExamResponse) => void;
}) {
  const negText = question.negative_marks > 0 ? `, −${fmtMarks(question.negative_marks)} if wrong` : "";
  const marksText = `${fmtMarks(question.marks)} ${question.marks === 1 ? "mark" : "marks"}${negText}`;

  let answerInput;
  switch (question.type) {
    case "mcq": {
      const mcq = detail as QuestionMcqRow;
      answerInput = (
        <OptionList
          mode="single"
          options={mcq.options}
          picked={response.choice ?? []}
          correct={null}
          onToggle={(index) => onChange({ choice: [index], typed: null })}
        />
      );
      break;
    }
    case "msq": {
      const msq = detail as QuestionMsqRow;
      const picked = response.choice ?? [];
      answerInput = (
        <OptionList
          mode="multi"
          options={msq.options}
          picked={picked}
          correct={null}
          onToggle={(index) => {
            const next = picked.includes(index)
              ? picked.filter((item) => item !== index)
              : [...picked, index].sort((a, b) => a - b);
            onChange({ choice: next.length ? next : null, typed: null });
          }}
        />
      );
      break;
    }
    case "nat":
    case "str": {
      const typed = response.typed ?? "";
      const notNumber = question.type === "nat" && typed.trim() !== "" && parseNumber(typed) === null;
      answerInput = (
        <div className="max-w-[360px] [&_input]:min-h-[48px] [&_input]:rounded-[4px] [&_input]:bg-[#eef2f6] [&_input]:text-base">
          <TextField
            label="Your answer"
            inputMode={question.type === "nat" ? "decimal" : undefined}
            autoComplete="off"
            spellCheck={false}
            value={typed}
            onChange={(event) =>
              onChange({ choice: null, typed: event.target.value === "" ? null : event.target.value })
            }
            error={notNumber ? "That is not a number. Use digits, a minus sign and a dot, e.g. -2.5" : undefined}
            hint={
              question.type === "str"
                ? (detail as QuestionStrRow).case_sensitive
                  ? "Capital letters matter."
                  : "Capital letters don't matter."
                : undefined
            }
          />
        </div>
      );
      break;
    }
    case "code": {
      const starter = (detail as QuestionCodeRow).starter ?? "";
      answerInput = (
        <CodeEditor
          label="Your code"
          value={response.typed ?? starter}
          onChange={(code) => onChange({ choice: null, typed: code })}
          rows={12}
        />
      );
      break;
    }
  }

  return (
    <section
      aria-label={`Question ${number}`}
      className="min-h-0 flex-1 overflow-y-auto px-5 py-4 max-[899px]:px-4"
      style={{ backgroundColor: EXAM_HEX.bg, color: EXAM_HEX.ink }}
    >
      <div
        className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b pb-2.5"
        style={{ borderColor: EXAM_HEX.rule }}
      >
        <span className="text-base font-semibold" style={{ color: EXAM_HEX.ink }}>
          {txt(`Question ${number}`)}
        </span>
        <span className="text-sm" style={{ color: EXAM_HEX.muted }}>
          {txt(TYPE_LABEL[question.type])}
        </span>
        <span className="text-sm" style={{ color: EXAM_HEX.muted }}>
          {txt(marksText)}
        </span>
      </div>

      <div className="mt-4 grid gap-4">
        <Rich text={question.stem} block className="text-base leading-[1.6] break-words text-[#1a1a1a]" />
        <div className="grid gap-2.5">{answerInput}</div>
        <Text variant="small" className="text-[#59636e]!">
          {examHint(question, detail)}
        </Text>
      </div>
    </section>
  );
}

/** Sticky bottom action bar: full-width across desktop, stacked reachably on phones. */
export function ExamFooter({
  canBack,
  canNext,
  onMarkNext,
  onClear,
  onBack,
  onNext,
  onSaveNext,
}: {
  canBack: boolean;
  canNext: boolean;
  onMarkNext: () => void;
  onClear: () => void;
  onBack: () => void;
  onNext: () => void;
  onSaveNext: () => void;
}) {
  return (
    <footer
      className="shrink-0 border-t px-4 py-2.5"
      style={{ backgroundColor: EXAM_HEX.bg, borderColor: EXAM_HEX.border }}
    >
      {/* Desktop: single horizontal row */}
      <div className="hidden items-center gap-2.5 min-[900px]:flex">
        <Button variant="ghost" onClick={onMarkNext} className={cx("shadow-none", EXAM_BTN_OUTLINE)}>
          Mark for review and next
        </Button>
        <Button variant="ghost" onClick={onClear} className={cx("shadow-none", EXAM_BTN_OUTLINE)}>
          Clear response
        </Button>
        <span className="flex-1" />
        <Button variant="ghost" disabled={!canBack} onClick={onBack} className={cx("shadow-none", EXAM_BTN_OUTLINE)}>
          Back
        </Button>
        <Button variant="ghost" disabled={!canNext} onClick={onNext} className={cx("shadow-none", EXAM_BTN_OUTLINE)}>
          Next
        </Button>
        <Button variant="primary" onClick={onSaveNext} className={cx("shadow-none", EXAM_BTN_PRIMARY)}>
          Save and next
        </Button>
      </div>

      {/* Phone: stacked cleanly matching exam-360.jpg */}
      <div className="grid gap-2 min-[900px]:hidden">
        <Button variant="ghost" block onClick={onMarkNext} className={cx("shadow-none", EXAM_BTN_OUTLINE)}>
          Mark for review and next
        </Button>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={onClear} className={cx("flex-1 shadow-none", EXAM_BTN_OUTLINE)}>
            Clear response
          </Button>
          <Button variant="ghost" disabled={!canBack} onClick={onBack} className={cx("shadow-none", EXAM_BTN_OUTLINE)}>
            Back
          </Button>
          <Button variant="ghost" disabled={!canNext} onClick={onNext} className={cx("shadow-none", EXAM_BTN_OUTLINE)}>
            Next
          </Button>
        </div>
        <Button variant="primary" block onClick={onSaveNext} className={cx("shadow-none", EXAM_BTN_PRIMARY)}>
          Save and next
        </Button>
      </div>
    </footer>
  );
}
