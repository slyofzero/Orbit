"use client";
import { useState } from "react";
import type { AnswerOutcome, QuestionMsqRow, QuestionRow } from "@/types/tables";
import { gradeMsq, type Verdict } from "@/lib/grade";
import { QuestionFrame, type FrameResult } from "@/components/question/QuestionFrame";
import { OptionList } from "@/components/question/OptionList";

export function MsqQuestion({
  question,
  detail,
  number,
  initialOutcome,
  onAnswer,
  onRetry,
  special,
}: {
  question: QuestionRow;
  detail: QuestionMsqRow;
  number?: number;
  initialOutcome?: AnswerOutcome | null;
  onAnswer?: (v: Verdict) => void;
  onRetry?: () => void; // Try again was pressed (a new attempt); leave out and there is no Try again
  special?: boolean;
}) {
  const [picks, setPicks] = useState<number[]>(() => (initialOutcome === "correct" ? detail.correct : []));
  const [result, setResult] = useState<FrameResult | null>(() => {
    if (initialOutcome === "correct" || initialOutcome === "incorrect") {
      return { verdict: initialOutcome };
    }
    return null;
  });
  const toggle = (i: number) => setPicks((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i].sort()));
  const check = () => {
    const verdict = gradeMsq(detail.correct, picks);
    setResult({ verdict });
    onAnswer?.(verdict);
  };
  return (
    <QuestionFrame
      question={question}
      number={number}
      special={special}
      instruction="Pick every correct option. All of them must be right to score."
      result={result}
      canCheck={picks.length > 0}
      onCheck={check}
      onReset={
        onRetry &&
        (() => {
          onRetry();
          setPicks([]);
          setResult(null);
        })
      }
    >
      <OptionList
        mode="multi"
        options={detail.options}
        picked={picks}
        correct={result ? detail.correct : null}
        onToggle={toggle}
      />
    </QuestionFrame>
  );
}
