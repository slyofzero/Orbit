"use client";
// The Programming screen: /practice/code?id=<question id>. Opens on the start card (StrictCover) and runs in strict mode
// with SessionHeader (MoonSeat timer, three drawn stats, Pause, Submit), the split code editor and Calculator.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CodeQuestion, QuestionSessionProvider, SuspendedQuestion } from "@/components/question";
import { Calculator } from "@/components/calculator";
import { Button, EmptyState, Loading, Pill } from "@/components/ui";
import { IconChevronLeft, IconChevronRight, IconCompass, IconSearch } from "@/components/icons";
import { EditQuestionHost } from "@/components/manage/EditQuestionHost";
import { SuspendedNote } from "@/components/manage/SuspendDialog";
import { LeftDialog, StrictCover, useStrictMode } from "@/components/practice/StrictMode";
import { SessionHeader } from "@/components/practice/SessionHeader";
import { SessionResults } from "@/components/practice/SessionResults";
import { QuestionHistoryDialog } from "@/components/practice/QuestionHistoryDialog";
import { useArrowNav } from "@/components/utils/useArrowNav";
import { useSittingClock } from "@/components/utils/useSittingClock";
import { useMutation, useQuery } from "@/lib/db/client";
import { questionDye } from "@/lib/books";
import type { Verdict } from "@/lib/grade";
import type { QuestionCodeRow } from "@/types/tables";
import { outcomeOf } from "@/lib/session";
import { summarizeSessionResults } from "@/lib/strictDay";

const BACK = { href: "/practice/programming", label: "Programming" };
const href = (id: string) => `/practice/code?id=${encodeURIComponent(id)}`;

/** Reads the question from the address; a new question remounts the sitting. */
export function CodeSessionScreen() {
  const id = useSearchParams().get("id");
  if (!id) {
    return (
      <div className="grid min-h-[calc(100dvh-140px)] place-items-center px-4">
        <EmptyState
          icon={<IconCompass />}
          title="No question chosen"
          action={<Button href={BACK.href}>Back to programming</Button>}
        >
          Pick a question on the Programming tab to start.
        </EmptyState>
      </div>
    );
  }
  return <CodeSitting key={id} id={id} />;
}

function CodeSitting({ id }: { id: string }) {
  const { data } = useQuery("question.code", { id });
  const { data: placesData } = useQuery("practice.places");
  const record = useMutation("question.record");
  const mode = useStrictMode(null, true);
  const [verdict, setVerdict] = useState<Verdict | undefined>(undefined);
  const [calcOpen, setCalcOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const placeMap = useMemo(() => new Map((placesData ?? []).map((p) => [p.topic_id, p])), [placesData]);
  const sessionCtx = useMemo(
    () => ({
      calculator: { open: calcOpen, toggle: () => setCalcOpen((open) => !open) },
      place: (topicId: string) => {
        const p = placeMap.get(topicId);
        return p ? { subject: p.subject, topic: p.topic } : null;
      },
    }),
    [calcOpen, placeMap],
  );

  const ready = Boolean(data?.item && data.item.question.suspended_at === null);
  const runningClock = ready && mode.running && !mode.over;
  const { timeOf, freeze } = useSittingClock(runningClock ? id : null);

  const written = useRef(false);
  const timeRef = useRef(timeOf);
  timeRef.current = timeOf;
  const runRef = useRef(record.run);
  runRef.current = record.run;
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const markedBefore = useRef(false);
  markedBefore.current = Boolean(data?.item && data.item.latest !== null);

  const flush = useCallback(() => {
    if (written.current || !readyRef.current || markedBefore.current) return;
    written.current = true;
    void runRef.current({ answers: [{ questionId: id, outcome: "skipped", timeMs: timeRef.current(id) }] });
  }, [id]);

  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      setTimeout(() => {
        if (!alive.current) flush();
      }, 0);
    };
  }, [flush]);

  useEffect(() => {
    if (!mode.running || mode.over) setCalcOpen(false);
  }, [mode.running, mode.over]);

  const answer = (v: Verdict) => {
    setVerdict(v);
    if (written.current) return;
    written.current = true;
    freeze(id);
    const oc = outcomeOf(v);
    void record.run({ answers: [{ questionId: id, outcome: oc, timeMs: timeOf(id) }] });
  };

  const router = useRouter();
  const prev = data?.prev;
  const next = data?.next;
  useArrowNav(
    mode.running && !mode.over && prev ? () => router.push(href(prev)) : undefined,
    mode.running && !mode.over && next ? () => router.push(href(next)) : undefined,
  );

  if (!data) {
    return (
      <div className="grid min-h-[calc(100dvh-140px)] place-items-center px-4">
        <Loading label="Loading the question…" />
      </div>
    );
  }
  if (!data.item) {
    return (
      <div className="grid min-h-[calc(100dvh-140px)] place-items-center px-4">
        <EmptyState
          icon={<IconSearch />}
          title="That question isn't here"
          action={<Button href={BACK.href}>Back to programming</Button>}
        >
          It may have been removed. Pick another one on the Programming tab.
        </EmptyState>
      </div>
    );
  }

  const { question, detail, latest } = data.item;
  const suspended = question.suspended_at !== null;
  const solved = verdict === "correct" || (verdict === undefined && latest === "correct");
  const topicLabel = data.topic ? `${data.topic.subject_name}: ${data.topic.name}` : "Programming";

  if (mode.over) {
    const outcomes = verdict ? { [id]: outcomeOf(verdict) } : {};
    const summary = summarizeSessionResults(
      [
        {
          id,
          number: data.index + 1,
          stem: question.stem,
          marks: question.marks,
          negativeMarks: question.negative_marks,
          suspended,
        },
      ],
      outcomes,
      timeOf,
    );
    return (
      <SessionResults
        title="Practice submitted"
        subtitle={topicLabel}
        summary={summary}
        leftAgain={mode.over === "left"}
        strict
        isDay={false}
        back={BACK}
        onAgain={() => router.replace(href(id))}
        wrongHref={href}
      />
    );
  }

  const held = !mode.running;
  const place = placeMap.get(question.topic_id);
  const dyeStyle: CSSProperties | undefined = place
    ? ({ "--dye": questionDye(place.subject_index) } as CSSProperties)
    : undefined;
  const cover = held && (
    <div style={dyeStyle}>
      <StrictCover
        mode={mode}
        title={data.topic?.name ?? "Programming"}
        subtitle={data.topic?.subject_name ?? "Programming"}
        done={solved ? 1 : 0}
        total={1}
        back={BACK}
        warnings={mode.warnings}
      />
    </div>
  );
  if (!mode.started) return cover;

  return (
    <EditQuestionHost>
      <QuestionSessionProvider value={sessionCtx}>
        {cover}
        <div
          hidden={held}
          className="mx-auto grid w-full max-w-[1180px] gap-6 px-4 pt-5 pb-20 sm:px-6 min-[980px]:pt-8"
        >
          <SessionHeader
            title={data.topic?.name ?? "Programming"}
            subtitlePrefix={data.topic?.subject_name ?? "Programming"}
            subtitleRest={`, ${data.index + 1} of ${data.total}. Strict mode`}
            showBack={false}
            back={BACK}
            visits={data.item.visits ?? 0}
            timeMs={data.item.timeMs ?? 0}
            right={data.item.right ?? 0}
            wrong={data.item.wrong ?? 0}
            onOpenHistory={() => setHistoryOpen(true)}
            questionId={id}
            timeOf={timeOf}
            answered={false}
            showTimer={!suspended}
            canReset={false}
            confirmReset={false}
            onAskReset={() => {}}
            onConfirmReset={() => {}}
            onCancelReset={() => {}}
            strict
            review={false}
            onPause={mode.pause}
            onSubmit={mode.submit}
          />

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              {data.topic && <Pill tone="neutral">{topicLabel}</Pill>}
              {solved && !suspended && <Pill tone="green">Solved</Pill>}
            </div>
            <div className="flex gap-2">
              <Button
                variant="soft"
                size="sm"
                icon={<IconChevronLeft />}
                disabled={!prev}
                href={prev ? href(prev) : undefined}
              >
                Previous
              </Button>
              <Button
                variant="primary"
                size="sm"
                iconAfter={<IconChevronRight />}
                disabled={!next}
                href={next ? href(next) : undefined}
              >
                Next
              </Button>
            </div>
          </div>

          <SuspendedNote question={question} />

          <div style={dyeStyle} className="grid gap-3">
            {suspended ? (
              <SuspendedQuestion question={question} detail={detail} split />
            ) : (
              <CodeQuestion question={question} detail={detail as QuestionCodeRow} onAnswer={answer} split rows={18} />
            )}
          </div>
        </div>

        {calcOpen && (
          <div data-calc-open="true">
            <Calculator look="rooftop" onClose={() => setCalcOpen(false)} />
          </div>
        )}

        <QuestionHistoryDialog questionId={historyOpen ? id : null} onClose={() => setHistoryOpen(false)} />
        <LeftDialog mode={mode} />
      </QuestionSessionProvider>
    </EditQuestionHost>
  );
}
