"use client";
// A suspended question (lib/suspend.ts) as practice shows it: nothing to answer, the correct answer and the explanation
// already open. Nothing here is ever stored.

import type { QuestionCodeRow, QuestionMcqRow, QuestionMsqRow, QuestionRow } from "@/types/tables";
import type { QuestionDetail } from "@/lib/questions";
import { CodeEditor } from "@/components/ui";
import { correctText } from "@/components/question/ExamQuestion";
import { OptionList } from "@/components/question/OptionList";
import { QuestionFrame } from "@/components/question/QuestionFrame";

function Answer({ question, detail }: { question: QuestionRow; detail: QuestionDetail }) {
  switch (question.type) {
    case "mcq":
    case "msq": {
      const { options, correct } = detail as QuestionMcqRow | QuestionMsqRow;
      return (
        <OptionList
          mode={question.type === "mcq" ? "single" : "multi"}
          options={options}
          picked={[]}
          correct={Array.isArray(correct) ? correct : [correct]}
          onToggle={() => {}}
        />
      );
    }
    case "nat":
    case "str":
      return (
        <div className="rounded-[11px] border-2 border-transparent bg-green-soft px-3.5 py-2.5 font-semibold break-words">
          {correctText(question, detail)}
        </div>
      );
    case "code": {
      const { starter } = detail as QuestionCodeRow; // the model solution is the explanation
      return starter ? (
        <CodeEditor label="Starter code" value={starter} onChange={() => {}} rows={10} readOnly />
      ) : null;
    }
  }
}

export function SuspendedQuestion({
  question,
  detail,
  number,
  split,
  skipped = false,
  wrongEarlier = false,
}: {
  question: QuestionRow;
  detail: QuestionDetail;
  number?: number;
  split?: boolean; // wide screens: the statement beside the answer (the Programming screen)
  skipped?: boolean;
  wrongEarlier?: boolean;
}) {
  return (
    <QuestionFrame
      question={question}
      number={number}
      split={split}
      skipped={skipped}
      wrongEarlier={wrongEarlier}
      instruction=""
      result={{ verdict: null, reveal: true }}
      canCheck={false}
      onCheck={() => {}}
    >
      <Answer question={question} detail={detail} />
    </QuestionFrame>
  );
}
