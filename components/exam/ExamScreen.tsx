"use client";
// The mock exam screen (/exam?attempt=<id>): its own light computer-based test look (white, Arial, blue,
// no rooftop). Keeps all rules: wall-clock timer never pauses, answers saved only by Save and next /
// Mark for review and next, five-state palette, section tabs, full-screen warnings, keyboard arrows,
// draggable exam calculator, and resume after reload.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Calculator } from "@/components/calculator";
import { ExamBar } from "@/components/exam/ExamBar";
import { ExamDialogs, type ExamDialogKind } from "@/components/exam/ExamDialogs";
import { ExamPalette } from "@/components/exam/ExamPalette";
import { ExamFooter, ExamQuestionArea } from "@/components/exam/ExamQuestionArea";
import { ExamSections } from "@/components/exam/ExamSections";
import { EXAM_HEX, EXAM_VARS } from "@/components/exam/examTheme";
import { MOCKS } from "@/components/exam/ExamIntro";
import { enterFullScreen, exitFullScreen, inFullScreen } from "@/components/exam/fullScreen";
import { IconFlag, IconSearch } from "@/components/icons";
import { Button, EmptyState, Loading } from "@/components/ui";
import { useArrowNav } from "@/components/utils/useArrowNav";
import { useSittingClock } from "@/components/utils/useSittingClock";
import { useMutation, useQuery } from "@/lib/db/client";
import {
  NO_RESPONSE,
  countStatuses,
  examStatus,
  type AttemptData,
  type ExamResponse,
  type ExamStatus,
} from "@/lib/exam";
import { usePageDetail } from "@/lib/global";

const reviewHref = (id: string) => `/practice/review?attempt=${encodeURIComponent(id)}`;
/** Attempts already warned for opening outside full screen in this page load (React runs effects twice in dev). */
const warnedOnLoad = new Set<string>();

export function ExamScreen({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const { data } = useQuery("mock.attempt", { attemptId });
  usePageDetail(data?.mock?.name);
  const status = data?.attempt?.status;

  // Opening a test that had already ended goes to its review. A test that ends on this screen (submit, quit,
  // fail) navigates by itself, so only the status seen when the page opened counts.
  const firstStatus = useRef<string | null>(null);
  if (status && firstStatus.current === null) firstStatus.current = status;
  useEffect(() => {
    if (firstStatus.current && firstStatus.current !== "in_progress") router.replace(reviewHref(attemptId));
  }, [status, router, attemptId]);
  useEffect(() => {
    if (status && status !== "in_progress") exitFullScreen();
  }, [status]);

  if (!data)
    return (
      <div
        className="fixed inset-0 z-30 grid place-items-center"
        style={{ ...EXAM_VARS, backgroundColor: EXAM_HEX.bg }}
      >
        <Loading label="Loading the exam…" />
      </div>
    );
  if (!data.attempt || !data.mock)
    return (
      <div
        className="fixed inset-0 z-30 grid place-items-center p-6"
        style={{ ...EXAM_VARS, backgroundColor: EXAM_HEX.bg }}
      >
        <EmptyState
          icon={<IconSearch />}
          title="That test isn't here"
          action={<Button href={MOCKS}>Back to Mock tests</Button>}
        >
          It may have been deleted. Start another one under Practice → Mock tests.
        </EmptyState>
      </div>
    );
  if (status !== "in_progress")
    return (
      <div
        className="fixed inset-0 z-30 grid place-items-center p-6"
        style={{ ...EXAM_VARS, backgroundColor: EXAM_HEX.bg }}
      >
        <EmptyState
          icon={<IconFlag />}
          title="This test has ended"
          action={
            <div className="flex flex-wrap justify-center gap-2.5">
              <Button variant="primary" href={reviewHref(attemptId)}>
                See the review
              </Button>
              <Button variant="soft" href={MOCKS}>
                Back to Mock tests
              </Button>
            </div>
          }
        >
          {status === "abandoned"
            ? "You quit it, so it isn't scored."
            : status === "failed"
              ? "It failed, so it isn't scored."
              : "It has been submitted."}
        </EmptyState>
      </div>
    );
  return <Running data={data as Loaded} />;
}

type Loaded = { attempt: NonNullable<AttemptData["attempt"]>; mock: NonNullable<AttemptData["mock"]> } & AttemptData;

function Running({ data }: { data: Loaded }) {
  const router = useRouter();
  const { attempt, mock, items } = data;
  const id = attempt.id;
  const save = useMutation("mock.save");
  const submitM = useMutation("mock.submit");
  const endM = useMutation("mock.end");
  const warnM = useMutation("mock.warn");

  const [at, setAt] = useState<number | null>(null);
  const cur = Math.min(at ?? attempt.current, items.length - 1);
  const curItem = items[cur];
  const curId = curItem.question.id;
  const [draft, setDraft] = useState<{ id: string; r: ExamResponse } | null>(null);
  const response: ExamResponse =
    draft?.id === curId ? draft.r : { choice: curItem.item.choice, typed: curItem.item.typed };
  const [dialog, setDialog] = useState<ExamDialogKind>(null);
  const [calc, setCalc] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [away, setAway] = useState<{ warnings: number } | null>(null);
  const [fsProblem, setFsProblem] = useState<string | null>(null);
  const ending = useRef(false);

  // Clocks: what was saved before this page load, plus this load's time.
  const { timeOf } = useSittingClock(curId);
  const base = useRef<Map<string, number> | null>(null);
  if (!base.current) base.current = new Map(items.map((item) => [item.question.id, item.item.time_ms]));
  const timeMs = useCallback((qid: string) => (base.current!.get(qid) ?? 0) + timeOf(qid), [timeOf]);
  const allTimes = useCallback(
    () => Object.fromEntries(items.map((item) => [item.question.id, timeMs(item.question.id)])),
    [items, timeMs],
  );
  const timesRef = useRef(allTimes);
  timesRef.current = allTimes;

  const statuses: ExamStatus[] = items.map((item) => examStatus(item.item));
  const sectionOf = (index: number) => items[index]?.item.section ?? 0;
  const section = sectionOf(cur);
  const inSection = items.map((_, index) => index).filter((index) => sectionOf(index) === section);
  const firstOf = (sec: number) => items.findIndex((item) => item.item.section === sec);

  /** Opens question `index`: stores time on the one left and marks `index` visited. Saves no answer. */
  const go = (index: number, extra?: { response?: ExamResponse; marked?: boolean }) => {
    if (index < 0 || index >= items.length) return;
    const next = items[index].question.id;
    const leaving = { questionId: curId, timeMs: timeMs(curId), ...extra };
    void save.run({
      attemptId: id,
      current: index,
      items: next === curId ? [{ ...leaving, visited: true }] : [leaving, { questionId: next, visited: true }],
    });
    setAt(index);
    setDraft(null);
  };
  const saveNext = () => go(Math.min(cur + 1, items.length - 1), { response, marked: false });
  const markNext = () => go(Math.min(cur + 1, items.length - 1), { response, marked: true });
  useArrowNav(cur > 0 ? () => go(cur - 1) : undefined, cur < items.length - 1 ? () => go(cur + 1) : undefined);

  const clear = () => {
    setDraft({ id: curId, r: NO_RESPONSE });
    void save.run({ attemptId: id, items: [{ questionId: curId, response: NO_RESPONSE }] });
  };

  const submit = useCallback(async () => {
    if (ending.current) return;
    ending.current = true;
    await submitM.run({ attemptId: id, times: timesRef.current() });
    exitFullScreen();
    router.replace(reviewHref(id));
  }, [submitM, id, router]);

  const quit = async () => {
    ending.current = true;
    await endM.run({ attemptId: id, status: "abandoned", times: timesRef.current() });
    exitFullScreen();
    router.replace(MOCKS);
  };

  // Leaving the page (not ending the test) keeps the clocks.
  const saveRef = useRef(save.run);
  saveRef.current = save.run;
  useEffect(() => {
    const store = () => {
      if (ending.current) return;
      const times = timesRef.current();
      void saveRef.current({
        attemptId: id,
        items: Object.entries(times).map(([questionId, ms]) => ({ questionId, timeMs: ms })),
      });
    };
    const onHide = () => document.visibilityState === "hidden" && store();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      store();
    };
  }, [id]);

  // Full screen: leaving it warns, then fails. Opening outside full screen (a refresh) counts as leaving.
  const awayRef = useRef(false);
  const warnRef = useRef(warnM.run);
  warnRef.current = warnM.run;
  const left = useCallback(async () => {
    if (awayRef.current || ending.current) return;
    awayRef.current = true;
    const res = await warnRef.current({ attemptId: id, times: timesRef.current() });
    if (!res) return;
    if (res.failed) {
      ending.current = true;
      exitFullScreen();
      router.replace(reviewHref(id));
    } else setAway({ warnings: res.warnings });
  }, [id, router]);
  useEffect(() => {
    if (!mock.full_screen) return;
    if (!inFullScreen() && !warnedOnLoad.has(id)) {
      warnedOnLoad.add(id);
      void left();
    }
    const onChange = () => {
      if (inFullScreen()) {
        awayRef.current = false;
        setAway(null);
      } else void left();
    };
    const onVisibility = () => document.visibilityState === "hidden" && void left();
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [mock.full_screen, id, left]);

  const goBack = async () => {
    setFsProblem(await enterFullScreen());
    if (inFullScreen()) {
      awayRef.current = false;
      setAway(null);
    }
  };

  const sections = attempt.sections;
  const summary = useMemo(
    () =>
      sections.map((sec, index) => {
        const list = statuses.filter((_, i) => sectionOf(i) === index);
        return { name: sec.name, total: list.length, ...countStatuses(list) };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sections, statuses.join()],
  );

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col"
      style={{ ...EXAM_VARS, backgroundColor: EXAM_HEX.bg, color: EXAM_HEX.ink }}
    >
      {calc && <Calculator look="exam" onClose={() => setCalc(false)} />}

      <ExamBar
        title={mock.name}
        endsAt={attempt.started_at + attempt.minutes * 60_000}
        calcOpen={calc}
        paletteOpen={paletteOpen}
        onTimeUp={submit}
        onToggleCalc={() => setCalc((open) => !open)}
        onInstructions={() => setDialog("help")}
        onQuit={() => setDialog("quit")}
        onTogglePalette={() => setPaletteOpen((open) => !open)}
      />

      <ExamSections sections={sections} current={section} onSelect={(index) => go(firstOf(index))} />

      <div className="flex min-h-0 flex-1">
        <ExamQuestionArea
          key={curId}
          question={curItem.question}
          detail={curItem.detail}
          number={cur + 1}
          response={response}
          onChange={(next) => setDraft({ id: curId, r: next })}
        />

        <ExamPalette
          allStatuses={statuses}
          sectionName={sections[section]?.name ?? "Questions"}
          indices={inSection}
          current={cur}
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          onJump={(index) => go(index)}
          onSubmit={() => setDialog("submit")}
        />
      </div>

      <ExamFooter
        canBack={cur > 0}
        canNext={cur < items.length - 1}
        onMarkNext={markNext}
        onClear={clear}
        onBack={() => go(cur - 1)}
        onNext={() => go(cur + 1)}
        onSaveNext={saveNext}
      />

      <ExamDialogs
        dialog={dialog}
        summary={summary}
        note={mock.instructions}
        submitting={submitM.pending}
        quitting={endM.pending}
        away={away}
        fsProblem={fsProblem}
        onClose={() => setDialog(null)}
        onSubmit={submit}
        onQuit={quit}
        onReturnFullScreen={goBack}
      />
    </div>
  );
}
