"use client";
// Shows a question with the component of its type, so a screen can hold a list of mixed questions.
// A suspended one shows its answer instead and can't be answered.

import type {
  AnswerOutcome,
  QuestionCodeRow,
  QuestionMcqRow,
  QuestionMsqRow,
  QuestionNatRow,
  QuestionRow,
  QuestionStrRow,
} from "@/types/tables";
import type { Verdict } from "@/lib/grade";
import type { QuestionDetail } from "@/lib/questions";
import { McqQuestion } from "@/components/question/McqQuestion";
import { MsqQuestion } from "@/components/question/MsqQuestion";
import { NatQuestion } from "@/components/question/NatQuestion";
import { StrQuestion } from "@/components/question/StrQuestion";
import { CodeQuestion } from "@/components/question/CodeQuestion";
import { SuspendedQuestion } from "@/components/question/SuspendedQuestion";

export function AnyQuestion({
  question,
  detail,
  number,
  initialOutcome,
  onAnswer,
  onRetry,
  special,
}: {
  question: QuestionRow;
  detail: QuestionDetail; // the row of the type table that matches question.type
  number?: number;
  initialOutcome?: AnswerOutcome | null;
  onAnswer?: (v: Verdict) => void;
  onRetry?: () => void; // Try again was pressed; leave out and there is no Try again
  special?: boolean;
}) {
  if (question.suspended_at !== null) return <SuspendedQuestion question={question} detail={detail} number={number} />;
  const common = { question, number, initialOutcome, onAnswer, onRetry, special };
  switch (question.type) {
    case "mcq":
      return <McqQuestion {...common} detail={detail as QuestionMcqRow} />;
    case "msq":
      return <MsqQuestion {...common} detail={detail as QuestionMsqRow} />;
    case "nat":
      return <NatQuestion {...common} detail={detail as QuestionNatRow} />;
    case "str":
      return <StrQuestion {...common} detail={detail as QuestionStrRow} />;
    case "code":
      return <CodeQuestion {...common} detail={detail as QuestionCodeRow} />;
  }
}
