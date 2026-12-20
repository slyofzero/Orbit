"use client";
// A mock looked through before taking it (/practice/audit?mock=<id>, issue #186): every section and question in exam
// order on one scrollable page, each as the exam shows it (ExamQuestion in exam mode), with no correct answer or
// explanation, so rendering slips (maths, code, tables, pictures) show up before a real attempt. Options can be tried,
// but nothing is recorded: no attempt, no timer, no stats; what you pick is forgotten when you leave.
// ← / → scroll to the previous / next question (useArrowNav, as in the exam), counting from the one at the top of the
// screen (while a jump scrolls, the highlight stays on its target); the palette on the right jumps. Edit opens the Manage pack editor in place (EditQuestionHost); "Edit mock
// test" opens the mock in Manage pack → Mock tests (details, sections, order).

import { useEffect, useRef, useState } from "react";
import { fitToScreen } from "@/components/utils/fitToScreen";
import { EditQuestionHost } from "@/components/manage/EditQuestionHost";
import { ExamQuestion, QuestionPalette } from "@/components/question";
import { useEditQuestion } from "@/components/question/editContext";
import { useArrowNav } from "@/components/utils/useArrowNav";
import { Button, Callout, Card, EmptyState, Heading, Loading, Pill, Text } from "@/components/ui";
import { IconChevronLeft, IconPencil, IconSearch } from "@/components/icons";
import { MOCKS } from "@/components/exam/ExamIntro";
import { useQuery } from "@/lib/db/client";
import { NO_RESPONSE, type ExamResponse } from "@/lib/exam";
import { usePageDetail } from "@/lib/global";
import type { PaletteState } from "@/lib/session";
import { suspendLabel } from "@/lib/suspend";

const num = (n: number) => String(Math.round(n * 100) / 100);
/** A question counts as the current one once its top is above this line (px from the top of the screen). */
const TOP_LINE = 140;
/** After a jump, the scroll counts as finished once no scroll event has come for this long (ms). */
const SETTLE_MS = 150;
/** Manage pack → Mock tests with this mock open. */
export const mockEditHref = (mockId: string) => `/practice/manage?tab=mock-tests&mock=${encodeURIComponent(mockId)}`;
/** The audit view of a mock. */
export const mockAuditHref = (mockId: string) => `/practice/audit?mock=${encodeURIComponent(mockId)}`;

export function MockAudit({ mockId }: { mockId: string }) {
  return (
    <EditQuestionHost>
      <Audit mockId={mockId} />
    </EditQuestionHost>
  );
}

function Audit({ mockId }: { mockId: string }) {
  const { data } = useQuery("mock.audit", { mockId });
  usePageDetail(data?.mock?.name);
  const edit = useEditQuestion();
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<string, ExamResponse>>({}); // tried here only, never saved
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  // set while a jump's smooth scroll runs: the highlight stays on the target instead of following the questions it
  // passes; cleared once scrolling has stopped for SETTLE_MS
  const jumping = useRef<number | null>(null);
  const total = data?.items.length ?? 0;

  // the current question follows the scroll: the last one whose top has passed TOP_LINE
  useEffect(() => {
    if (!total) return;
    let frame = 0;
    const onScroll = () => {
      if (jumping.current !== null) {
        window.clearTimeout(jumping.current);
        jumping.current = window.setTimeout(() => (jumping.current = null), SETTLE_MS);
        return;
      }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        let k = 0;
        refs.current.forEach((el, i) => {
          if (el && el.getBoundingClientRect().top <= TOP_LINE) k = i;
        });
        setCurrent(k);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => {
      cancelAnimationFrame(frame);
      if (jumping.current !== null) window.clearTimeout(jumping.current);
      window.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [total]);

  const jump = (i: number) => {
    setCurrent(i);
    if (jumping.current !== null) window.clearTimeout(jumping.current);
    jumping.current = window.setTimeout(() => (jumping.current = null), SETTLE_MS); // freed at once if nothing scrolls
    refs.current[i]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  // ← / → = the previous / next question, as in the exam
  useArrowNav(
    current > 0 ? () => jump(current - 1) : undefined,
    current < total - 1 ? () => jump(current + 1) : undefined,
  );

  if (!data) return <Loading label="Loading the mock test…" />;
  if (!data.mock)
    return (
      <EmptyState
        icon={<IconSearch />}
        title="That mock test isn't here"
        action={<Button href={MOCKS}>Back to Mocks</Button>}
      >
        It may have been deleted.
      </EmptyState>
    );

  const { mock, sections, items } = data;
  const live = items.filter((x) => x.question.suspended_at === null);
  const marks = live.filter((x) => x.question.type !== "code").reduce((n, x) => n + x.question.marks, 0);
  const states: PaletteState[] = items.map((x) => (x.question.suspended_at !== null ? "suspended" : "new"));
  const groups =
    sections.length > 1
      ? sections
          .map((s, k) => ({
            title: s.name,
            start: items.findIndex((x) => x.section === k),
            size: items.filter((x) => x.section === k).length,
          }))
          .filter((g) => g.size > 0)
      : undefined;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button href={MOCKS} variant="ghost" size="sm" icon={<IconChevronLeft />}>
          Mocks
        </Button>
        <Heading level={1}>{mock.name}</Heading>
        <Pill tone="blue">Look-through</Pill>
        <div className="ml-auto flex flex-wrap items-center gap-2.5">
          <Button variant="soft" icon={<IconPencil />} href={mockEditHref(mock.id)}>
            Edit mock test
          </Button>
          <Button variant="primary" href={`/exam?mock=${encodeURIComponent(mock.id)}`}>
            Take it
          </Button>
        </div>
      </div>

      <Callout tone="info" title="Nothing here is recorded">
        {`See every question as the test shows it, without the answers, before you take it. You can try the options, but no attempt starts, no timer runs and your stats don't change. Use ← / → to go to the previous / next question, and **Edit** to fix one here.`}
      </Callout>

      <Text variant="small">
        {`${live.length} questions · ${num(marks)} marks · ${mock.minutes} minutes${sections.length > 1 ? ` · ${sections.length} sections` : ""}${items.length > live.length ? ` · ${items.length - live.length} suspended (left out of the test)` : ""}.`}
      </Text>

      {mock.instructions && (
        <Card title="Instructions">
          <Text block>{mock.instructions}</Text>
        </Card>
      )}

      {items.length === 0 ? (
        <Text variant="muted">This mock test has no questions yet. Add some with **Edit mock test**.</Text>
      ) : (
        <div ref={fitToScreen} className="grid items-start gap-5 min-[980px]:grid-cols-[minmax(0,1fr)_280px]">
          <div className="grid gap-4">
            {items.map((x, i) => (
              <div
                key={x.question.id}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                className="grid scroll-mt-6 gap-2"
              >
                {sections.length > 1 && (i === 0 || items[i - 1].section !== x.section) && (
                  <Heading level={2} className="mt-2">
                    {sections[x.section]?.name ?? "Section"}
                  </Heading>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Text variant="small" as="span">
                    {`${x.subject} › ${x.topic}`}
                  </Text>
                  {x.question.suspended_at !== null && (
                    <Pill tone="amber">{`Suspended: ${suspendLabel(x.question.suspend_reason)}`}</Pill>
                  )}
                  {edit && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="ml-auto"
                      icon={<IconPencil />}
                      onClick={() => edit(x.question.id)}
                    >
                      Edit
                    </Button>
                  )}
                </div>
                <ExamQuestion
                  question={x.question}
                  detail={x.detail}
                  number={i + 1}
                  response={answers[x.question.id] ?? NO_RESPONSE}
                  onChange={(r) => setAnswers((a) => ({ ...a, [x.question.id]: r }))}
                />
              </div>
            ))}
          </div>
          <Card
            title="Questions"
            className="flex max-h-[80dvh] flex-col min-[980px]:sticky min-[980px]:top-6 min-[980px]:max-h-(--fit-h)"
          >
            <QuestionPalette states={states} current={current} onJump={jump} groups={groups} />
          </Card>
        </div>
      )}
    </div>
  );
}
