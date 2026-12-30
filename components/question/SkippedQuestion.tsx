"use client";
// A question left unanswered in a submitted day's practice (docs/PLANS.md §2d): not timed and nothing stored. You can
// still try it on the page; Show answer replaces it with the correct answer and the explanation.

import { useState } from "react";
import type { QuestionRow } from "@/types/tables";
import { NO_RESPONSE, type ExamResponse } from "@/lib/exam";
import type { QuestionDetail } from "@/lib/questions";
import { ExamQuestion } from "@/components/question/ExamQuestion";
import { SuspendedQuestion } from "@/components/question/SuspendedQuestion";

export function SkippedQuestion({
  question,
  detail,
  number,
  shown,
  onShow,
  wrongEarlier = false,
}: {
  question: QuestionRow;
  detail: QuestionDetail;
  number?: number;
  shown: boolean; // the answer is shown
  onShow: () => void;
  wrongEarlier?: boolean; // true when retrying a wrong question during review
}) {
  const [response, setResponse] = useState<ExamResponse>(NO_RESPONSE);
  if (shown)
    return (
      <SuspendedQuestion
        question={question}
        detail={detail}
        number={number}
        skipped={!wrongEarlier}
        wrongEarlier={wrongEarlier}
      />
    );
  return (
    <ExamQuestion
      question={question}
      detail={detail}
      number={number}
      response={response}
      onChange={setResponse}
      onShow={onShow}
      wrongEarlier={wrongEarlier}
    />
  );
}
