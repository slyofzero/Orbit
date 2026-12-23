"use client";
// One question of an assignment: solving it, looking at your marks, and (with `children`) marking it. Built from the
// same options, code editor and grading as the rest of Orbit, but it reads and writes nothing itself.

import type { ReactNode } from "react";
import { Callout, CodeEditor, Pill, Rich, Text, TextField, type PillTone } from "@/components/ui";
import { OptionList } from "@/components/question/OptionList";
import { answered, fmtScore, type QuestionScore } from "@/lib/courses/rules";
import { plural } from "@/lib/courses/words";
import type { CourseAnswer, CourseQuestionRow } from "@/types/platform/courses";

const asList = (c: number | number[] | undefined) => (c === undefined ? [] : Array.isArray(c) ? c : [c]);

const verdict = (s: QuestionScore, max: number): { text: string; tone: PillTone } =>
  s.marks === null
    ? { text: "Not marked yet", tone: "amber" }
    : {
        text: `${fmtScore(s.marks)} of ${fmtScore(max)}`,
        tone: s.marks >= max ? "green" : s.marks > 0 ? "amber" : "red",
      };

export function CourseQuestion({
  q,
  n,
  answer,
  onAnswer,
  score,
  who = "Your answer",
  children,
}: {
  q: CourseQuestionRow;
  n: number;
  answer: CourseAnswer | undefined;
  /** left out = it can't be changed */
  onAnswer?: (a: CourseAnswer) => void;
  /** given = the results are showing */
  score?: QuestionScore | null;
  who?: string;
  children?: ReactNode;
}) {
  const locked = !onAnswer;
  const key = score ? q.answer : null;
  const typed = answer?.typed ?? "";
  const v = score && verdict(score, q.marks);
  const pick = (i: number) => {
    const now = answer?.choice ?? [];
    const next =
      q.type === "mcq"
        ? now.includes(i)
          ? []
          : [i]
        : now.includes(i)
          ? now.filter((x) => x !== i)
          : [...now, i].sort((a, b) => a - b);
    onAnswer?.({ choice: next, typed: null });
  };
  return (
    <section
      aria-label={`Question ${n}`}
      id={`q${n}`}
      className="glass-card scroll-mt-6 rounded-lg border border-line px-[22px] py-5"
    >
      <header className="mb-3 flex flex-wrap items-center gap-2">
        <span className="font-display text-[1.15rem] font-bold">{`Question ${n}`}</span>
        <Text as="span" variant="hint" className="mr-auto">
          {plural(q.marks, "mark", "marks")}
          {q.negative_marks > 0 && `, ${fmtScore(q.negative_marks)} off if wrong`}
        </Text>
        {v && <Pill tone={v.tone}>{v.text}</Pill>}
      </header>
      <Rich text={q.stem} block />
      <div className="mt-4 grid gap-3">
        {(q.type === "mcq" || q.type === "msq") && (
          <>
            {q.type === "msq" && !locked && <Text variant="hint">More than one can be right.</Text>}
            <OptionList
              mode={q.type === "mcq" ? "single" : "multi"}
              options={q.body.options ?? []}
              picked={answer?.choice ?? []}
              // no key: only say what was picked, never which one is right
              correct={key ? asList(key.correct) : null}
              mine={who}
              onToggle={locked ? () => undefined : pick}
            />
          </>
        )}
        {(q.type === "nat" || q.type === "str") &&
          (locked ? (
            <Text>{answered(answer) ? `${who}: **${typed.replace(/([*_$`\\])/g, "\\$1")}**` : `${who}: nothing`}</Text>
          ) : (
            <div className="max-w-[420px]">
              <TextField
                label={q.type === "nat" ? "Your answer, as a number" : "Your answer"}
                inputMode={q.type === "nat" ? "decimal" : undefined}
                autoComplete="off"
                value={typed}
                hint={
                  q.body.match === "list" || q.body.match === "set"
                    ? "Several values: put commas between them."
                    : undefined
                }
                onChange={(e) => onAnswer({ choice: null, typed: e.target.value })}
              />
            </div>
          ))}
        {q.type === "code" &&
          (locked && !answered(answer) ? (
            <Text>{`${who}: nothing`}</Text>
          ) : (
            <CodeEditor
              label={locked ? who : "Your code"}
              rows={locked ? Math.min(20, typed.split("\n").length + 1) : 12}
              readOnly={locked}
              value={answer?.typed ?? q.body.starter ?? ""}
              onChange={(t) => onAnswer?.({ choice: null, typed: t })}
              hint={locked ? undefined : "It isn't run here. Your instructor reads it."}
            />
          ))}
        {locked && !answered(answer) && (q.type === "mcq" || q.type === "msq") && (
          <Text variant="hint">{`${who}: nothing`}</Text>
        )}
        {key && q.type === "nat" && (
          <Text>{`Right answer: **${key.value}**${key.tolerance ? ` (give or take ${key.tolerance})` : ""}`}</Text>
        )}
        {key && q.type === "str" && <Text>{`Accepted: ${(key.accepted ?? []).join(" · ")}`}</Text>}
        {key?.explanation && (
          <Callout tone="info" title={q.type === "code" ? "Model solution" : "Explanation"}>
            <Rich text={key.explanation} block />
          </Callout>
        )}
        {score?.feedback && !children && (
          <Callout tone="success" title="From your instructor">
            <Rich text={score.feedback} block />
          </Callout>
        )}
        {children}
      </div>
    </section>
  );
}
