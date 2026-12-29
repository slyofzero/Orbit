"use client";
// Review of a mock attempt (/practice/review?attempt=<id>): big kite score summary above the wall line,
// section breakdown, shelf of actions (Copy for AI, Download, Take it again), filters, and questions one
// at a time beside QuestionHouse.

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SkyPage } from "@/components/app/SkyPage";
import { MOCKS, mockIntroHref } from "@/components/exam/ExamIntro";
import { KiteSvg, ReviewShelf } from "@/components/mocks";
import { IconBars, IconChevronLeft, IconChevronRight, IconClock, IconSearch, IconX } from "@/components/icons";
import { ExamQuestion } from "@/components/question";
import { QuestionHouse } from "@/components/question/QuestionHouse";
import { Button, EmptyState, Heading, Loading, Rich, Text } from "@/components/ui";
import { useArrowNav } from "@/components/utils/useArrowNav";
import { useQuery } from "@/lib/db/client";
import { downloadText } from "@/lib/download";
import { gradeResponse, isScored } from "@/lib/exam";
import { mockResultFileName, mockResultToText } from "@/lib/export/mockResult";
import { usePageDetail } from "@/lib/global";
import type { HouseGroup, HouseQuestionState, HouseWindowState } from "@/lib/questionHouse";
import type { AttemptStatus } from "@/types/tables";

type ReviewFilter = "all" | "right" | "wrong" | "skipped";

const STATUS_LABEL: Record<AttemptStatus, string> = {
  submitted: "Submitted",
  in_progress: "In progress",
  abandoned: "Quit",
  failed: "Failed",
};

const num = (n: number) => String(Math.round(n * 100) / 100);
function spent(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m >= 60) return `${Math.floor(m / 60)} h ${m % 60} min`;
  return rem ? `${m} min ${rem} s` : `${m} min`;
}
const duration = (minutes: number) => (minutes >= 60 && minutes % 60 === 0 ? `${minutes / 60} h` : `${minutes} min`);
const when = (ms: number) =>
  new Date(ms).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export function AttemptReview({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const { data } = useQuery("mock.attempt", { attemptId });
  const { data: names } = useQuery("mock.attemptNames", { attemptId });
  usePageDetail(data?.mock?.name);
  const [at, setAt] = useState(0);
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const questionRef = useRef<HTMLDivElement>(null);
  const status = data?.attempt?.status;

  useEffect(() => {
    if (status === "in_progress") router.replace(`/exam?attempt=${encodeURIComponent(attemptId)}`);
  }, [status, router, attemptId]);

  const graded = useMemo(
    () => (data?.items ?? []).map((x) => ({ ...x, grade: gradeResponse(x.question, x.detail, x.item) })),
    [data],
  );

  const windowStates = useMemo<HouseWindowState[]>(
    () =>
      graded.map((g) => {
        if (!isScored(g.question.type)) return g.item.visited ? "opened" : "new";
        if (g.grade.verdict === "correct") return "right";
        if (g.grade.verdict === "incorrect") return "wrong";
        return "skipped";
      }),
    [graded],
  );

  const filteredIndices = useMemo(
    () => graded.map((_, i) => i).filter((i) => filter === "all" || windowStates[i] === filter),
    [graded, filter, windowStates],
  );

  const currentPos = filteredIndices.indexOf(at);
  const prevIndex = currentPos > 0 ? filteredIndices[currentPos - 1] : undefined;
  const nextIndex =
    currentPos >= 0 && currentPos < filteredIndices.length - 1 ? filteredIndices[currentPos + 1] : undefined;

  useArrowNav(
    prevIndex !== undefined ? () => setAt(prevIndex) : undefined,
    nextIndex !== undefined ? () => setAt(nextIndex) : undefined,
  );

  const backHref = `${MOCKS}?mocks=history`;

  if (!data) {
    return (
      <SkyPage title="Review" section="practice" at={MOCKS} back={{ label: "Mock tests", href: backHref }}>
        <Loading label="Loading your attempt…" />
      </SkyPage>
    );
  }
  if (!data.attempt) {
    return (
      <SkyPage title="Review" section="practice" at={MOCKS} back={{ label: "Mock tests", href: backHref }}>
        <div className="rounded-[12px] bg-sheet p-6 text-ink shadow-[3px_5px_0_rgba(0,0,0,0.18)] dark:bg-hero dark:text-on-hero">
          <EmptyState
            icon={<IconSearch />}
            title="That attempt isn't here"
            action={<Button href={backHref}>Back to Mock tests</Button>}
          >
            It may have been deleted.
          </EmptyState>
        </div>
      </SkyPage>
    );
  }
  if (status === "in_progress") {
    return (
      <SkyPage
        title={data.mock?.name ?? "Mock test"}
        section="practice"
        at={MOCKS}
        back={{ label: "Mock tests", href: backHref }}
      >
        <Loading label="Opening the exam…" />
      </SkyPage>
    );
  }

  const a = data.attempt;
  const totalTime = graded.reduce((n, g) => n + g.item.time_ms, 0);
  const slowestIndex = graded.reduce((best, g, i) => (g.item.time_ms > graded[best].item.time_ms ? i : best), 0);
  const marksLost =
    Math.round(
      graded.reduce((sum, g) => sum + (g.grade.verdict === "incorrect" ? g.question.negative_marks : 0), 0) * 100,
    ) / 100;

  const sections = a.sections
    .map((s, k) => {
      const rows = graded.map((g, i) => ({ g, i })).filter((x) => x.g.item.section === k);
      const sc = rows.filter((x) => isScored(x.g.question.type));
      return {
        name: s.name,
        start: rows[0]?.i ?? 0,
        count: rows.length,
        marks: Math.round(sc.reduce((n, x) => n + (x.g.grade.marks ?? 0), 0) * 100) / 100,
        max: Math.round(sc.reduce((n, x) => n + x.g.question.marks, 0) * 100) / 100,
      };
    })
    .filter((s) => s.count > 0);

  const houseGroups: HouseGroup[] = sections.map((s) => ({
    name: s.name,
    start: s.start,
    count: s.count,
  }));

  const houseStates: HouseQuestionState[] = windowStates.map((st) => ({
    state: st,
    dimmed: filter !== "all" && st !== filter,
  }));

  const counts = {
    all: graded.length,
    right: windowStates.filter((s) => s === "right").length,
    wrong: windowStates.filter((s) => s === "wrong").length,
    skipped: windowStates.filter((s) => s === "skipped").length,
  };

  const index = Math.max(0, Math.min(at, graded.length - 1));
  const cur = graded[index];
  const score = a.status === "submitted" && a.score !== null ? num(a.score) : null;
  const maxScore = a.max_score ? num(a.max_score) : null;
  const headline =
    a.status === "failed"
      ? "This test failed"
      : a.status === "abandoned"
        ? "You quit this test"
        : `${score ?? "0"} of ${maxScore ?? "0"}`;
  const subline =
    a.status === "failed"
      ? (a.failed_reason ?? "A rule of the test was broken, so it isn't scored and doesn't count in your stats.")
      : a.status === "abandoned"
        ? "It isn't scored and doesn't count in your stats."
        : "Look through each question, your answer and how long it took.";

  const jumpTo = (i: number, scroll = false) => {
    setAt(i);
    if (scroll) {
      questionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const applyFilter = (next: ReviewFilter) => {
    setFilter(next);
    const list = graded.map((_, i) => i).filter((i) => next === "all" || windowStates[i] === next);
    if (list.length > 0 && !list.includes(index)) {
      setAt(list[0]);
    }
  };

  return (
    <SkyPage
      title={data.mock?.name ?? "Mock test"}
      sub={`${when(a.started_at)}. ${STATUS_LABEL[a.status]}`}
      section="practice"
      at={MOCKS}
      back={{ label: "Mock tests", href: backHref }}
      actions={
        <ReviewShelf
          getCopyText={() => mockResultToText(data, names ?? {})}
          onDownload={() =>
            downloadText(
              mockResultFileName(data.mock?.name ?? "mock", a.started_at),
              mockResultToText(data, names ?? {}),
              "text/markdown",
            )
          }
          againHref={data.mock ? mockIntroHref(data.mock.id) : undefined}
        />
      }
    >
      <div className="grid gap-6">
        <div className="grid items-end gap-8 border-b-[6px] border-wood pb-5 md:grid-cols-[minmax(0,1fr)_minmax(240px,340px)] dark:border-wood-dark">
          <div className="flex flex-wrap items-center gap-6">
            <KiteSvg
              tail
              rotate={-10}
              label={score}
              cut={a.status !== "submitted"}
              paletteIndex={0}
              className="h-[150px] w-[108px] shrink-0"
            />
            <div className="min-w-0 flex-1 grid gap-1.5 text-on-sky">
              <Heading level={2} className="text-on-sky!">
                {headline}
              </Heading>
              <Text variant="small" className="text-on-sky-2!">
                {subline}
              </Text>
              <ul className="mt-2 grid gap-1.5 font-body text-sm text-on-sky">
                <li className="flex items-center gap-2">
                  <IconClock className="size-4 shrink-0 text-on-sky-2" />
                  <span>
                    <strong>{spent(totalTime)}</strong>
                    {` on questions, of ${duration(a.minutes)}`}
                  </span>
                </li>
                {totalTime > 0 && (
                  <li className="flex items-center gap-2">
                    <IconBars className="size-4 shrink-0 text-on-sky-2" />
                    <span>
                      {"Slowest: "}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="inline! h-auto! min-h-0! px-1! py-0! font-semibold! text-on-sky! underline! underline-offset-2!"
                        onClick={() => {
                          if (filter !== "all" && windowStates[slowestIndex] !== filter) setFilter("all");
                          jumpTo(slowestIndex, true);
                        }}
                      >
                        {`question ${slowestIndex + 1}`}
                      </Button>
                      {`, ${spent(graded[slowestIndex].item.time_ms)}`}
                    </span>
                  </li>
                )}
                {marksLost > 0 && (
                  <li className="flex items-center gap-2">
                    <IconX className="size-4 shrink-0 text-on-sky-2" />
                    <span>
                      <strong>{num(marksLost)}</strong> {marksLost === 1 ? "mark" : "marks"} lost to wrong answers
                    </span>
                  </li>
                )}
              </ul>
            </div>
          </div>

          {sections.length > 1 && (
            <div className="grid gap-2 text-on-sky">
              <Heading level={3} className="text-on-sky!">
                By section
              </Heading>
              <ul className="grid gap-1.5 font-body text-sm">
                {sections.map((s) => (
                  <li key={s.name} className="flex items-baseline justify-between gap-4">
                    <span className="truncate text-on-sky-2">
                      <Rich text={s.name} />
                    </span>
                    <strong className="shrink-0 font-semibold text-on-sky">{`${num(s.marks)} of ${num(s.max)} marks`}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {cur ? (
          <div ref={questionRef} className="grid scroll-mt-6 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="grid gap-4">
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter questions">
                {(
                  [
                    ["all", "All", counts.all],
                    ["right", "Right", counts.right],
                    ["wrong", "Wrong", counts.wrong],
                    ["skipped", "Not answered", counts.skipped],
                  ] as const
                ).map(([key, label, count]) => (
                  <Button
                    key={key}
                    size="sm"
                    variant={filter === key ? "primary" : "soft"}
                    disabled={count === 0 && key !== "all"}
                    onClick={() => applyFilter(key)}
                  >
                    {`${label} (${count})`}
                  </Button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 font-body text-sm text-on-sky-2">
                <span>{cur.item.time_ms > 0 ? `${spent(cur.item.time_ms)} on this one` : "No time recorded"}</span>
                {!cur.item.visited && <span>You didn&apos;t open this question during the test.</span>}
              </div>

              <ExamQuestion
                key={cur.question.id}
                question={cur.question}
                detail={cur.detail}
                number={index + 1}
                response={cur.item}
                review={cur.grade}
              />
            </div>

            <aside className="grid gap-4 lg:sticky lg:top-6">
              <div className="flex items-center justify-between gap-2">
                <Button
                  variant="soft"
                  size="sm"
                  icon={<IconChevronLeft />}
                  disabled={prevIndex === undefined}
                  aria-label="Previous question"
                  onClick={() => prevIndex !== undefined && jumpTo(prevIndex)}
                >
                  Prev
                </Button>
                <div className="text-center text-on-sky">
                  <div className="font-display text-lg font-semibold leading-none">
                    {`${currentPos >= 0 ? currentPos + 1 : 0} of ${filteredIndices.length}`}
                  </div>
                  <div className="font-body text-sm text-on-sky-2">questions</div>
                </div>
                <Button
                  variant="soft"
                  size="sm"
                  iconAfter={<IconChevronRight />}
                  disabled={nextIndex === undefined}
                  aria-label="Next question"
                  onClick={() => nextIndex !== undefined && jumpTo(nextIndex)}
                >
                  Next
                </Button>
              </div>

              <QuestionHouse
                groups={houseGroups}
                states={houseStates}
                current={index}
                onOpen={(i: number) => jumpTo(i)}
                sign={(group: HouseGroup) => {
                  const sec = sections.find((s) => s.start === group.start && s.count === group.count);
                  return sec ? `${num(sec.marks)} of ${num(sec.max)} marks` : `${group.count} questions`;
                }}
              />
            </aside>
          </div>
        ) : (
          <div className="rounded-[12px] bg-sheet p-6 text-ink shadow-[3px_5px_0_rgba(0,0,0,0.18)] dark:bg-hero dark:text-on-hero">
            <EmptyState icon={<IconSearch />} title="Nothing to look through">
              The questions of this test are no longer in your bank.
            </EmptyState>
          </div>
        )}
      </div>
    </SkyPage>
  );
}
