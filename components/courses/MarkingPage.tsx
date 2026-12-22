"use client";
// /courses/teach/c/marking?course=…&item=…&student=…: marking an assignment, one student at a time or one question at
// a time across everybody. Choices, numbers and short answers are marked already; anything can be changed by hand.
// Students see nothing until their work is returned.

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Card,
  Callout,
  Dropdown,
  EmptyState,
  Heading,
  Pill,
  Rich,
  Segmented,
  Text,
  TextArea,
  TextField,
  useToast,
} from "@/components/ui";
import { IconArrowRight, IconChevronLeft, IconChevronRight, IconPencil } from "@/components/icons";
import { cx } from "@/components/utils";
import { CoursePage, useParam } from "@/components/courses/bits";
import { useCourseAction, useCourseQuery } from "@/components/courses/CoursesProvider";
import { CourseQuestion } from "@/components/courses/CourseQuestion";
import { FeedbackButton } from "@/components/courses/Feedback";
import { STATE } from "@/components/courses/WorkPage";
import { COURSE_LIMITS, fmtScore, type QuestionScore } from "@/lib/courses/rules";
import { plural } from "@/lib/courses/words";
import { to } from "@/lib/courses/routes";
import type { CourseResult, MarkingRow } from "@/lib/courses/logic";
import type { CourseQuestionRow } from "@/types/platform/courses";

type Marking = NonNullable<CourseResult<"marking">>;

export function MarkingPage() {
  const course = useParam("course");
  const item = useParam("item");
  const { data, error } = useCourseQuery("marking", { item });
  const list = useCourseQuery("course", { course });
  const give = useCourseAction("returnMarks");
  const toast = useToast();
  const [by, setBy] = useState<"student" | "question">("student");
  const online = !!data?.course.online_at;
  const ready = data?.rows.filter((r) => (r.state === "marked" || r.state === "changed") && !r.score.waiting) ?? [];
  const back = async (rows: MarkingRow[]) => {
    const n = await give.run({ submissions: rows.map((r) => r.submission.id) });
    if (n)
      toast(
        online
          ? `Returned to ${n === 1 ? rows[0].submission.student : `${n} students`}. It goes out as soon as you're online.`
          : `Returned to ${n === 1 ? rows[0].submission.student : `${n} students`}. Now save the feedback ${n === 1 ? "file and send it" : "files and send them"}.`,
      );
  };
  return (
    <CoursePage
      course={list.data}
      loading={list.loading || (data === undefined && !error)}
      error={error ?? (data === null ? "That assignment was removed." : null)}
      back={{ href: to.work(course), label: "Handed-in work" }}
      title={data?.item.name ?? ""}
      sub={
        data &&
        `${plural(data.rows.length, "student", "students")} handed it in, ${data.rows.filter((r) => r.state === "returned").length} returned`
      }
      actions={
        data &&
        data.rows.length > 0 && (
          <>
            <Segmented
              label="Mark by"
              value={by}
              onChange={setBy}
              segments={[
                { value: "student", label: "By student" },
                { value: "question", label: "By question" },
              ]}
            />
            {ready.length > 1 && (
              <Button variant="soft" loading={give.pending} onClick={() => void back(ready)}>
                {`Return all ${ready.length} that are ready`}
              </Button>
            )}
          </>
        )
      }
    >
      {data && !data.rows.length && <EmptyState title="Nobody has handed this in yet" />}
      {data && data.rows.length > 0 && by === "student" && <ByStudent m={data} onReturn={back} busy={give.pending} />}
      {data && data.rows.length > 0 && by === "question" && <ByQuestion m={data} />}
    </CoursePage>
  );
}

function ByStudent({ m, onReturn, busy }: { m: Marking; onReturn: (r: MarkingRow[]) => Promise<void>; busy: boolean }) {
  const asked = useParam("student");
  const [who, setWho] = useState<string>(
    () =>
      (m.rows.find((r) => r.submission.student_id === asked) ?? m.rows.find((r) => r.score.waiting) ?? m.rows[0])
        .submission.id,
  );
  const at = Math.max(
    0,
    m.rows.findIndex((r) => r.submission.id === who),
  );
  const row = m.rows[at];
  const next = [...m.rows.slice(at + 1), ...m.rows.slice(0, at)].find((r) => r.score.waiting > 0);
  const go = (id: string) => {
    setWho(id);
    window.scrollTo({ top: 0 });
  };
  const st = STATE[row.state];
  return (
    <div className="grid items-start gap-5 min-[1000px]:grid-cols-[230px_minmax(0,1fr)]">
      <nav
        aria-label="Students"
        className="glass-card rounded-lg border border-line p-2 max-[999px]:hidden min-[1000px]:sticky min-[1000px]:top-4"
      >
        <ul className="m-0 grid max-h-[76vh] list-none gap-0.5 overflow-y-auto p-0">
          {m.rows.map((r) => (
            <li key={r.submission.id}>
              <Button
                variant="ghost"
                shape="box"
                block
                aria-current={r === row || undefined}
                className={cx("justify-between! gap-2! px-2.5! py-2!", r === row && "bg-accent-soft!")}
                onClick={() => go(r.submission.id)}
              >
                <span className="truncate">{r.submission.student}</span>
                <span
                  title={STATE[r.state].text}
                  className={cx(
                    "size-2.5 flex-none rounded-full",
                    r.state === "returned" ? "bg-green" : r.score.waiting ? "bg-amber" : "bg-blue",
                  )}
                />
              </Button>
            </li>
          ))}
        </ul>
      </nav>
      <div className="grid min-w-0 gap-5">
        <Card>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              size="sm"
              variant="ghost"
              icon={<IconChevronLeft />}
              disabled={at === 0}
              onClick={() => go(m.rows[at - 1].submission.id)}
            >
              Previous
            </Button>
            <div className="min-w-[170px] flex-1 min-[1000px]:hidden">
              <Dropdown
                label="Student"
                value={row.submission.id}
                onChange={go}
                searchable={m.rows.length > 8}
                options={m.rows.map((r) => ({
                  value: r.submission.id,
                  label: `${r.submission.student}: ${STATE[r.state].text}`,
                }))}
              />
            </div>
            <Heading level={2} className="mr-auto max-[999px]:hidden">
              {row.submission.student}
            </Heading>
            <span className="flex flex-wrap items-center gap-1.5">
              <Pill tone={st.tone}>{st.text}</Pill>
              {row.late && <Pill tone="red">Late</Pill>}
            </span>
            <span className="font-display text-[1.5rem] font-extrabold tabular-nums">
              {`${fmtScore(row.score.total)} / ${fmtScore(row.score.max)}`}
            </span>
            <Button
              size="sm"
              variant="ghost"
              iconAfter={<IconChevronRight />}
              disabled={at === m.rows.length - 1}
              onClick={() => go(m.rows[at + 1].submission.id)}
            >
              Next
            </Button>
          </div>
        </Card>
        {m.questions.map((q, i) => (
          <CourseQuestion
            key={`${row.submission.id}-${q.id}`}
            q={q}
            n={i + 1}
            who={`${row.submission.student}'s answer`}
            answer={row.submission.answers[q.id]}
            score={row.score.by[q.id]}
          >
            <MarkBox q={q} row={row} score={row.score.by[q.id]} earlier={earlier(m, q.id, row)} />
          </CourseQuestion>
        ))}
        <Overall key={row.submission.id} row={row} />
        <Card>
          <div className="flex flex-wrap items-center gap-3">
            <Text variant="muted" className="min-w-[200px] flex-1">
              {row.score.waiting
                ? `${plural(row.score.waiting, "question still needs", "questions still need")} marks before you can return this.`
                : row.state === "returned"
                  ? "Returned. Changing a mark means returning it again."
                  : "The student sees marks, feedback and the right answers once you return it."}
            </Text>
            {next && (
              <Button variant="soft" iconAfter={<IconArrowRight />} onClick={() => go(next.submission.id)}>
                Next to mark
              </Button>
            )}
            {row.state === "returned" ? (
              !m.course.online_at && (
                <FeedbackButton
                  course={m.course.id}
                  students={[row.submission.student_id]}
                  label="Save the feedback file"
                  variant={row.mark?.sent_at ? "soft" : "primary"}
                />
              )
            ) : (
              <Button
                variant="primary"
                loading={busy}
                disabled={row.score.waiting > 0}
                onClick={() => void onReturn([row])}
              >
                {`Return to ${row.submission.student}`}
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

/** Feedback given to others on this question, to use again. */
const earlier = (m: Marking, q: string, me: MarkingRow) =>
  [
    ...new Set(
      m.rows
        .filter((r) => r !== me)
        .map((r) => r.score.by[q]?.feedback)
        .filter((f): f is string => !!f),
    ),
  ].slice(0, 4);

function MarkBox({
  q,
  row,
  score,
  earlier,
}: {
  q: CourseQuestionRow;
  row: MarkingRow;
  score: QuestionScore;
  earlier: string[];
}) {
  const set = useCourseAction("setMark");
  const sub = row.submission.id;
  const [typed, setTyped] = useState(score.marks === null ? "" : fmtScore(score.marks));
  const [words, setWords] = useState(score.feedback ?? "");
  const [writing, setWriting] = useState(!!score.feedback); // the box opens on demand: most answers need none
  const [bad, setBad] = useState<string | null>(null);
  useEffect(() => setTyped(score.marks === null ? "" : fmtScore(score.marks)), [score.marks]);
  const give = (marks: number | null) => {
    setBad(null);
    void set.run({ submission: sub, question: q.id, marks });
  };
  const readTyped = () => {
    const t = typed.trim().replace(",", ".");
    if (t === (score.marks === null ? "" : fmtScore(score.marks))) return setBad(null);
    if (!t) return give(null);
    const n = Number(t);
    if (!Number.isFinite(n) || n > q.marks || n < -q.marks) return setBad(`A number up to ${fmtScore(q.marks)}.`);
    give(n);
  };
  const keepWords = (w: string) => {
    if (w.trim() !== (score.feedback ?? "")) void set.run({ submission: sub, question: q.id, feedback: w });
  };
  // leaving with the cursor still in the box keeps the words
  const last = useRef({ words, keepWords });
  last.current = { words, keepWords };
  useEffect(() => () => last.current.keepWords(last.current.words), []);
  return (
    <div className="mt-1 grid gap-3 rounded-md border border-line bg-sheet-2/50 p-3.5">
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-[130px]">
          <TextField
            label={`Marks of ${fmtScore(q.marks)}`}
            inputMode="decimal"
            value={typed}
            error={bad ?? undefined}
            onChange={(e) => setTyped(e.target.value)}
            onBlur={readTyped}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                readTyped();
              }
            }}
          />
        </div>
        {[
          { label: "Full", n: q.marks },
          { label: "Half", n: +(q.marks / 2).toFixed(2) },
          { label: "Zero", n: 0 },
        ].map((b) => (
          <Button
            key={b.label}
            size="sm"
            variant={score.marks === b.n ? "primary" : "soft"}
            className="mb-1"
            onClick={() => give(b.n)}
          >
            {b.label}
          </Button>
        ))}
        {score.byHand && q.type !== "code" ? (
          <Button size="sm" variant="ghost" className="mb-1" onClick={() => give(null)}>
            Back to the automatic mark
          </Button>
        ) : (
          !score.byHand &&
          score.marks !== null && (
            <Text as="span" variant="hint" className="mb-2.5">
              Marked automatically
            </Text>
          )
        )}
      </div>
      {writing ? (
        <TextArea
          autoFocus={!score.feedback}
          label="Feedback on this question"
          rows={2}
          maxLength={COURSE_LIMITS.comment}
          value={words}
          onChange={(e) => setWords(e.target.value)}
          onBlur={() => keepWords(words)}
        />
      ) : (
        <div>
          <Button size="sm" variant="ghost" icon={<IconPencil />} onClick={() => setWriting(true)}>
            Write feedback
          </Button>
        </div>
      )}
      {writing && !words.trim() && earlier.length > 0 && (
        <div className="grid justify-items-start gap-1.5">
          <Text variant="hint">Use what you wrote before:</Text>
          {earlier.map((f) => (
            <Button
              key={f}
              size="sm"
              variant="soft"
              className="max-w-full text-left whitespace-normal!"
              onClick={() => {
                setWords(f);
                keepWords(f);
              }}
            >
              {f.length > 120 ? `${f.slice(0, 120)}…` : f}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

function Overall({ row }: { row: MarkingRow }) {
  const set = useCourseAction("setMark");
  const [text, setText] = useState(row.mark?.feedback ?? "");
  const keep = () => {
    if (text.trim() !== (row.mark?.feedback ?? "")) void set.run({ submission: row.submission.id, feedback: text });
  };
  return (
    <Card>
      <TextArea
        label="A word on the whole assignment (optional)"
        rows={3}
        maxLength={COURSE_LIMITS.comment}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={keep}
      />
    </Card>
  );
}

function ByQuestion({ m }: { m: Marking }) {
  const waiting = useMemo(
    () => new Map(m.questions.map((q) => [q.id, m.rows.filter((r) => r.score.by[q.id].marks === null).length])),
    [m],
  );
  const [at, setAt] = useState(() =>
    Math.max(
      0,
      m.questions.findIndex((q) => waiting.get(q.id)),
    ),
  );
  const [names, setNames] = useState(true);
  const q = m.questions[Math.min(at, m.questions.length - 1)];
  if (!q) return <Callout tone="info">This assignment has no questions.</Callout>;
  const n = m.questions.indexOf(q) + 1;
  // still to mark first; the order is fixed while the question is open, so nothing jumps away under the cursor
  return (
    <div className="grid gap-5">
      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[240px] flex-1">
            <Dropdown
              label="Question"
              value={q.id}
              onChange={(id) => setAt(m.questions.findIndex((x) => x.id === id))}
              options={m.questions.map((x, i) => ({
                value: x.id,
                label: `Question ${i + 1}: ${waiting.get(x.id) ? `${waiting.get(x.id)} to mark` : "all marked"}`,
              }))}
            />
          </div>
          <Button variant="ghost" onClick={() => setNames(!names)}>
            {names ? "Hide names" : "Show names"}
          </Button>
          <Button variant="soft" disabled={n === 1} onClick={() => setAt(n - 2)}>
            Previous
          </Button>
          <Button variant="soft" disabled={n === m.questions.length} onClick={() => setAt(n)}>
            Next question
          </Button>
        </div>
        <div className="mt-4 border-t border-line pt-4">
          <Rich text={q.stem} block />
        </div>
      </Card>
      {m.rows.map((r, i) => (
        <CourseQuestion
          key={`${q.id}-${r.submission.id}`}
          q={{
            ...q,
            stem: names ? `**${r.submission.student.replace(/([*_$`\\])/g, "\\$1")}**` : `**Student ${i + 1}**`,
          }}
          n={n}
          who="Answer"
          answer={r.submission.answers[q.id]}
          score={r.score.by[q.id]}
        >
          <MarkBox q={q} row={r} score={r.score.by[q.id]} earlier={earlier(m, q.id, r)} />
        </CourseQuestion>
      ))}
    </div>
  );
}
