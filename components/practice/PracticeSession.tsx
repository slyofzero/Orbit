"use client";
// The practice screens: /practice/session?topic=<id>, ?q=<question id>, ?bookmarks=1, and /practice/day?date=<YYYY-MM-DD>.
// Every practice opens on the start card (StrictCover) in strict mode: full screen, Pause, Submit, and one warning on
// leaving. While running: SessionHeader (title, three drawn stats, MoonSeat timer), the question card (up to 1000px),
// and SessionHouseNav (300px, folded above on phones). Submitting shows SessionResults with right, wrong, skipped, time,
// marks, "See what went wrong", Back, and Practise the wrong ones again.
// Rules: lib/session.ts, lib/strictDay.ts, docs/STATS.md.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useSearchParams } from "next/navigation";
import { AnyQuestion, QuestionSessionProvider, SkippedQuestion } from "@/components/question";
import { Calculator } from "@/components/calculator";
import { Button, ConfirmDialog, EmptyState, Loading } from "@/components/ui";
import { IconCompass, IconSearch } from "@/components/icons";
import { EditQuestionHost } from "@/components/manage/EditQuestionHost";
import { SuspendedNote } from "@/components/manage/SuspendDialog";
import { useArrowNav } from "@/components/utils/useArrowNav";
import { useSittingClock } from "@/components/utils/useSittingClock";
import { LeftDialog, StrictCover, SubmitDialog, useStrictMode } from "@/components/practice/StrictMode";
import { SessionHeader } from "@/components/practice/SessionHeader";
import { SessionHouseNav } from "@/components/practice/SessionHouseNav";
import { SessionResults } from "@/components/practice/SessionResults";
import { QuestionHistoryDialog } from "@/components/practice/QuestionHistoryDialog";
import { useMutation, useQuery } from "@/lib/db/client";
import { formatDayTitle, type PickMode } from "@/lib/practice";
import { questionDye } from "@/lib/books";
import { isIsoDate, planToday, type IsoDate } from "@/lib/dates";
import type { Verdict } from "@/lib/grade";
import type { HouseGroup, HouseQuestionState } from "@/lib/questionHouse";
import type { TopicQuestions } from "@/lib/questions";
import { groupAt, parseStepKey, type SittingGroup } from "@/lib/routineFile";
import { isSkip, liveOutcomes, outcomeOf, startIndex } from "@/lib/session";
import {
  allSeen,
  lockedSkippedIds,
  standingOf,
  opensStrict,
  submitCounts,
  summarizeSessionResults,
} from "@/lib/strictDay";
import { readReviewedIds, toggleReviewed } from "@/lib/reviewedQuestions";
import type { AnswerOutcome } from "@/types/tables";
import { usePageDetail } from "@/lib/global";
import { usePracticeWindow, useReviewWindow } from "@/lib/global/strict";

type Back = { href: string; label: string };
const TOPICS: Back = { href: "/practice", label: "Shelf" };
const TODAY: Back = { href: "/today", label: "Today" };
const MISTAKES: Back = { href: "/today?tab=mistakes", label: "Mistakes" };
const PENDING: Back = { href: "/today?tab=left-over", label: "Left over" };
const BOOKMARKS: Back = { href: "/practice/bookmarks", label: "Bookmarks" };
const ROUTINE: Back = { href: "/routine", label: "Routine" };
const PROGRESS: Back = { href: "/progress", label: "Progress" };
const FROM: Record<string, Back> = { today: TODAY, progress: PROGRESS };

/** Reads the topic from the address; "Practise again" remounts it for a fresh sitting. */
export function PracticeSessionScreen() {
  const params = useSearchParams();
  const topicId = params.get("topic");
  const questionId = params.get("q");
  const mode = params.get("mode");
  const bookmarks = params.get("bookmarks");
  // Capture the initial `?q=` per sitting so stepping with `jumpTo` (replaceState) never switches
  // PickedSitting -> TopicSitting or remounts TopicSitting back to the Start practice cover.
  const sittingKey = bookmarks ? "bookmarks" : topicId ? `${topicId}:${mode ?? ""}` : `q:${questionId ?? ""}`;
  const initialQRef = useRef<{ sitting: string; q: string | null }>({ sitting: "", q: null });
  if (initialQRef.current.sitting !== sittingKey) {
    initialQRef.current = { sitting: sittingKey, q: questionId };
  }
  const openId = initialQRef.current.q;
  const [round, setRound] = useState(0);
  if (bookmarks) {
    return <BookmarkSitting key={round} openId={openId} onAgain={() => setRound((r) => r + 1)} />;
  }
  if (!topicId && !openId) {
    return (
      <div className="grid min-h-[calc(100dvh-140px)] place-items-center px-4">
        <EmptyState
          icon={<IconCompass />}
          title="No topic chosen"
          action={<Button href="/practice">Back to practice</Button>}
        >
          Pick a topic on the Practice page to start.
        </EmptyState>
      </div>
    );
  }
  if (topicId && !openId && (mode === "new" || mode === "wrong" || mode === "custom")) {
    return (
      <PickedSitting
        key={`${topicId}:${mode}:${round}`}
        topicId={topicId}
        pick={{
          mode,
          count: Number(params.get("count")) || undefined,
          filter: params.get("filter")?.split(",") ?? [],
        }}
        onAgain={() => setRound((r) => r + 1)}
      />
    );
  }
  return (
    <TopicSitting
      key={`${topicId}:${openId}:${round}`}
      topicId={topicId}
      questionId={openId}
      onAgain={() => setRound((r) => r + 1)}
    />
  );
}

function TopicSitting(p: { topicId: string | null; questionId: string | null; onAgain: () => void }) {
  const { data } = useQuery("question.topic", { topicId: p.topicId, questionId: p.questionId });
  usePageDetail(data?.topic?.name);
  return (
    <Sitting
      data={data}
      back={TOPICS}
      onAgain={p.onAgain}
      openId={p.questionId}
      empty={
        p.questionId
          ? "This question isn't a practice question any more (it was deleted, or moved out of this topic or bank)."
          : "This topic has no practice questions (code questions are on the Programming tab)."
      }
    />
  );
}

/** Part of a topic, as picked in the open book. The questions are picked once, so answering a new one keeps it here. */
function PickedSitting(p: {
  topicId: string;
  pick: { mode: PickMode; count?: number; filter: string[] };
  onAgain: () => void;
}) {
  const picked = useQuery("question.pick", { topicId: p.topicId, ...p.pick }).data;
  const [keep, setKeep] = useState<string[] | null>(null);
  const { data } = useQuery("question.topic", { topicId: p.topicId });
  useEffect(() => {
    if (keep === null && picked) setKeep(picked);
  }, [keep, picked]);
  usePageDetail(data?.topic?.name);
  const part = useMemo(
    () => data && keep && { ...data, items: data.items.filter((x) => keep.includes(x.question.id)) },
    [data, keep],
  );
  return (
    <Sitting
      data={part || undefined}
      back={TOPICS}
      onAgain={p.onAgain}
      empty="Nothing in this topic matches what you picked. Go back and pick again."
    />
  );
}

function BookmarkSitting({ openId, onAgain }: { openId: string | null; onAgain: () => void }) {
  const [keep, setKeep] = useState<string[] | null>(null);
  const { data } = useQuery("bookmark.sitting", { keep: keep ?? [] });
  useEffect(() => {
    if (keep === null && data) setKeep(data.items.map((x) => x.question.id));
  }, [keep, data]);
  usePageDetail("Bookmarks");
  return (
    <Sitting
      data={keep === null ? undefined : data}
      back={BOOKMARKS}
      onAgain={onAgain}
      openId={openId}
      empty="No bookmarked questions yet. Press the bookmark at the top right of any question to save it here."
    />
  );
}

/** /practice/day?date=: the day's linked questions, with &mistakes=1 its mistakes (due, back or pick&ids= for others), or &pending=1 its catch-up list. */
export function DayPracticeScreen() {
  const params = useSearchParams();
  const raw = params.get("date");
  const date = raw && isIsoDate(raw) ? raw : null;
  const openId = params.get("q");
  const [round, setRound] = useState(0);
  if (!date) {
    return (
      <div className="grid min-h-[calc(100dvh-140px)] place-items-center px-4">
        <EmptyState
          icon={<IconCompass />}
          title="No day chosen"
          action={<Button href={TODAY.href}>Back to today</Button>}
        >
          Open a day on Today and press **Practise these questions**.
        </EmptyState>
      </div>
    );
  }
  const mistakes = params.get("mistakes");
  const from = FROM[params.get("from") ?? ""];
  const sitting = { date, from, openId, onAgain: () => setRound((r) => r + 1) };
  const group = params.get("group");
  const routineKey = params.get("routine");
  const routineStep = routineKey ? parseStepKey(routineKey) : null;
  const only = params.get("only") === "other" ? ("other" as const) : undefined;
  if (params.get("pending")) return <PendingSitting key={`${date}:pending:${round}`} {...sitting} />;
  if (routineStep)
    return (
      <RoutineStepSitting
        key={`${date}:routine:${routineKey}:${only ?? "all"}:${round}`}
        {...sitting}
        quest={routineStep.quest}
        step={routineStep.step}
        only={only}
      />
    );
  if (!mistakes) return <DaySitting key={`${date}:${group}:${round}`} {...sitting} group={group} />;
  return (
    <MistakeSitting
      key={`${date}:${mistakes}:${params.get("ids") ?? ""}:${round}`}
      {...sitting}
      ids={mistakes === "pick" ? (params.get("ids") ?? "") : undefined}
      due={mistakes === "due"}
      back={mistakes === "back"}
    />
  );
}

type SittingProps = { date: IsoDate; from?: Back; openId?: string | null; onAgain: () => void };

function RoutineStepSitting({
  date,
  quest,
  step,
  only,
  from,
  openId,
  onAgain,
}: SittingProps & { quest: string; step: number; only?: "other" }) {
  const { data } = useQuery("routine.sitting", { date, quest, step, only });
  return (
    <Sitting
      data={data}
      back={from ?? ROUTINE}
      onAgain={onAgain}
      openId={openId}
      canReset={false}
      empty={
        data?.topic
          ? "None of this step's questions are available in your bank right now."
          : "This routine step isn't saved on that day."
      }
    />
  );
}

function MistakeSitting({
  date,
  due,
  back,
  ids,
  from,
  openId,
  onAgain,
}: SittingProps & { due: boolean; back: boolean; ids?: string }) {
  const [since] = useState(() => Date.now());
  const { data } = useQuery("mistakes.sitting", {
    date,
    since,
    due,
    back,
    ...(ids === undefined ? {} : { ids: ids.split(",").filter(Boolean) }),
  });
  return (
    <Sitting
      data={data}
      back={from ?? MISTAKES}
      onAgain={onAgain}
      openId={openId}
      canReset={false}
      empty={
        data?.topic ? "No mistakes left here: your latest answers are all right." : "You don't have a study plan yet."
      }
    />
  );
}

function PendingSitting({ date, from, openId, onAgain }: SittingProps) {
  const { data } = useQuery("catchUp.sitting", { date });
  return (
    <Sitting
      data={data}
      catchUp={date}
      back={from ?? PENDING}
      onAgain={onAgain}
      openId={openId}
      canReset={false}
      empty={
        data?.topic
          ? "Nothing to catch up on this day. Put pending questions on it with **Edit plan → Change days with JSON**."
          : "This date isn't a day of your plan."
      }
    />
  );
}

function DaySitting({ date, group, from, openId: paramOpenId, onAgain }: SittingProps & { group: string | null }) {
  const [today] = useState(planToday);
  const { data } = useQuery("question.day", { date, today });
  const reopen = useMutation("question.dayReopen");
  const mode = useRef<"strict" | "review" | null>(null);
  if (data?.topic && mode.current === null) mode.current = opensStrict(data.strict, data.items) ? "strict" : "review";
  const g = group ? data?.groups.find((x) => x.key === group) : undefined;
  const run = g && data ? data.items.slice(g.start, g.start + g.size) : [];
  const openId = paramOpenId ?? (run.find((x) => !(x.lastOutcome ?? x.latest)) ?? run[0])?.question.id ?? null;
  return (
    <Sitting
      data={data}
      groups={data?.groups}
      openId={openId}
      day={date}
      strict={mode.current === "strict"}
      warnings={data?.strict.warnings}
      review={mode.current === "review"}
      onReopen={async () => {
        if (await reopen.run({ date })) onAgain();
      }}
      back={from ?? (group ? ROUTINE : TODAY)}
      onAgain={onAgain}
      empty={
        data?.topic
          ? "No questions are linked to this day. Link some with Link questions on Plan."
          : "This date isn't a day of your plan."
      }
    />
  );
}

function Sitting({
  data,
  day,
  catchUp,
  back,
  onAgain,
  empty,
  canReset = true,
  openId = null,
  groups = [],
  strict = true,
  warnings = 0,
  review: opensReview = false,
  onReopen,
}: {
  data: TopicQuestions | undefined;
  openId?: string | null;
  day?: IsoDate;
  catchUp?: IsoDate;
  back: Back;
  onAgain: () => void;
  empty: string;
  groups?: SittingGroup[];
  canReset?: boolean;
  strict?: boolean;
  warnings?: number;
  review?: boolean;
  onReopen?: () => Promise<void>;
}) {
  const record = useMutation("question.record");
  const resetPractice = useMutation("question.resetPractice");
  const submitDay = useMutation("question.daySubmit");
  const { data: placesData } = useQuery("practice.places");
  const [wrongOnly, setWrongOnly] = useState<string[] | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const [visited, setVisited] = useState<string[]>([]);
  const [outcomes, setOutcomes] = useState<Record<string, AnswerOutcome>>({});
  const [lockedSkipped, setLockedSkipped] = useState<ReadonlySet<string>>(() => new Set());
  const [ended, setFinished] = useState(false);
  const [looking, setLooking] = useState(false); // "Go through the questions" after submitting
  const review = opensReview || looking;
  const [submitting, setSubmitting] = useState(false);
  const [shownAnswers, setShownAnswers] = useState<string[]>([]);
  const [confirmReset, setConfirmReset] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [reviewedIds, setReviewedIds] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    if (!review || !day) {
      setReviewedIds(new Set());
      return;
    }
    setReviewedIds(readReviewedIds(day));
  }, [review, day]);

  const placeMap = useMemo(() => new Map((placesData ?? []).map((p) => [p.topic_id, p])), [placesData]);
  const allItems = data?.items ?? [];
  const items = useMemo(
    () => (wrongOnly ? allItems.filter((x) => wrongOnly.includes(x.question.id)) : allItems),
    [allItems, wrongOnly],
  );
  const reviewableIds = useMemo(() => {
    const out = new Set<string>();
    if (!review || !day) return out;
    for (const x of items) {
      if (x.question.suspended_at !== null) continue;
      const outcome = outcomes[x.question.id] ?? x.lastOutcome ?? x.latest;
      if (outcome === "incorrect" || lockedSkipped.has(x.question.id) || outcome === "skipped" || x.latest === null) {
        out.add(x.question.id);
      }
    }
    return out;
  }, [review, day, items, outcomes, lockedSkipped]);
  const reviewedCount = useMemo(() => {
    let count = 0;
    for (const id of reviewableIds) {
      if (reviewedIds.has(id)) count++;
    }
    return count;
  }, [reviewableIds, reviewedIds]);

  const toggleReview = useCallback(
    (questionId: string) => {
      if (!day) return;
      setReviewedIds(toggleReviewed(day, questionId));
    },
    [day],
  );

  const sessionCtx = useMemo(
    () => ({
      calculator: { open: calcOpen, toggle: () => setCalcOpen((open) => !open) },
      reviewed:
        review && day
          ? (questionId: string) =>
              reviewableIds.has(questionId)
                ? { done: reviewedIds.has(questionId), toggle: () => toggleReview(questionId) }
                : null
          : null,
      place: (topicId: string) => {
        const p = placeMap.get(topicId);
        return p ? { subject: p.subject, topic: p.topic } : null;
      },
    }),
    [calcOpen, review, day, reviewableIds, reviewedIds, toggleReview, placeMap],
  );

  const isStrict = !review && strict;
  useReviewWindow(review);
  usePracticeWindow(!data?.topic || items.length === 0 ? "none" : review ? "review" : "practice");
  // The day was submitted before its wrong ones are practised again: that round is strict too, but not saved with the day.
  const strictDay = isStrict && !wrongOnly ? day : undefined;
  const mode = useStrictMode(strictDay ?? null, isStrict);
  const finished = !looking && (ended || mode.over !== null);
  const opened = openId ? items.findIndex((x) => x.question.id === openId) : -1;
  const index = Math.min(at ?? (opened >= 0 ? opened : startIndex(items)), Math.max(0, items.length - 1));
  const currentId = items[index]?.question.id ?? null;
  const onScreen = finished || review || (isStrict && !mode.started) ? null : currentId;
  const currentLocked = currentId !== null && lockedSkipped.has(currentId);
  const held = isStrict && !mode.running;
  const { timeOf, freeze, restart } = useSittingClock(held || currentLocked ? null : onScreen);

  const jumpTo = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(items.length - 1, nextIndex));
      setAt(clamped);
      const qid = items[clamped]?.question.id;
      if (qid && typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.set("q", qid);
        window.history.replaceState(null, "", url.toString());
      }
    },
    [items],
  );

  useArrowNav(
    !finished && !held && index > 0 ? () => jumpTo(index - 1) : undefined,
    !finished && !held && index < items.length - 1 ? () => jumpTo(index + 1) : undefined,
  );

  const written = useRef(new Set<string>());
  const earlier = useRef(new Set<string>());
  const shown = useRef<string | null>(null);
  const liveItems = items.filter((x) => x.question.suspended_at === null);
  const ids = new Set(liveItems.map((x) => x.question.id));
  const idsRef = useRef(ids);
  idsRef.current = ids;
  const timeRef = useRef(timeOf);
  timeRef.current = timeOf;
  const runRef = useRef(record.run);
  runRef.current = record.run;

  useEffect(() => {
    if (at === null && items.length) setAt(index);
  }, [at, index, items.length]);

  const preloaded = useRef(false);
  useEffect(() => {
    if (preloaded.current || !data?.items.length) return;
    preloaded.current = true;
    const restoredOutcomes: Record<string, AnswerOutcome> = {};
    const restoredVisited: string[] = [];
    const locked = lockedSkippedIds(data.items);
    for (const item of data.items) {
      const outcome = item.lastOutcome ?? item.latest;
      if (outcome) {
        restoredOutcomes[item.question.id] = outcome;
        restoredVisited.push(item.question.id);
        if (outcome !== "skipped" || locked.has(item.question.id)) {
          written.current.add(item.question.id);
          if (outcome !== "skipped") earlier.current.add(item.question.id);
          freeze(item.question.id);
        }
      }
    }
    if (locked.size > 0) setLockedSkipped(locked);
    if (restoredVisited.length > 0) {
      setOutcomes((prev) => ({ ...restoredOutcomes, ...prev }));
      setVisited((prev) => Array.from(new Set([...restoredVisited, ...prev])));
    }
  }, [data, freeze]);

  const leave = useCallback(() => {
    const id = shown.current;
    shown.current = null;
    if (!id || !isSkip(id, written.current, idsRef.current)) return;
    void runRef.current({
      answers: [{ questionId: id, outcome: "skipped", timeMs: Math.max(1, timeRef.current(id)) }],
    });
    restart(id);
  }, [restart]);

  const strictLeaveRef = useRef({
    isStrict: false,
    day: undefined as IsoDate | undefined,
    items: [] as typeof items,
    outcomes: {} as Record<string, AnswerOutcome>,
    visited: [] as string[],
    submit: submitDay.run,
  });
  strictLeaveRef.current = { isStrict, day: strictDay, items, outcomes, visited, submit: submitDay.run };

  const quit = useCallback(() => {
    leave();
    const cur = strictLeaveRef.current;
    if (cur.isStrict && cur.day && cur.items.length > 0 && allSeen(cur.items, cur.outcomes, cur.visited)) {
      void cur.submit({ date: cur.day });
    }
  }, [leave]);

  useEffect(() => {
    if (shown.current !== onScreen) leave();
    shown.current = onScreen;
    if (onScreen) setVisited((v) => (v.includes(onScreen) ? v : [...v, onScreen]));
  }, [onScreen, leave]);

  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      setTimeout(() => {
        if (!alive.current) quit();
      }, 0);
    };
  }, [quit]);

  // Close the calculator when leaving the running state.
  useEffect(() => {
    if (held || finished) setCalcOpen(false);
  }, [held, finished]);

  // Submitting, also by leaving full screen again, stores the questions never opened as skipped. No time: that tells them
  // from a skip after a look (docs/STATS.md §2).
  const storeUnseen = useRef(() => {});
  storeUnseen.current = () => {
    const unseen = submitCounts(
      items.map((x) => ({ id: x.question.id, suspended: x.question.suspended_at !== null })),
      outcomes,
      visited,
    ).unopened.map((i) => items[i].question.id);
    if (unseen.length === 0) return;
    void record.run({ answers: unseen.map((questionId) => ({ questionId, outcome: "skipped", timeMs: 0 })) });
  };
  useEffect(() => {
    if (mode.over !== null) storeUnseen.current();
  }, [mode.over]);

  /** A submitted practice only opens for looking through, whatever was left unseen. */
  const lookThrough = (i: number) => {
    setWrongOnly(null);
    setSubmitting(false);
    setLooking(true);
    jumpTo(i);
  };

  const answer = (id: string) => (verdict: Verdict) => {
    if (written.current.has(id)) return;
    written.current.add(id);
    freeze(id);
    const outcome = outcomeOf(verdict);
    setOutcomes((prev) => ({ ...prev, [id]: outcome }));
    void record.run({ answers: [{ questionId: id, outcome, timeMs: timeOf(id) }], day, catchUp });
  };

  const resetAllProgress = async (): Promise<boolean> => {
    if (!liveItems.length) return false;
    await resetPractice.run({ questionIds: liveItems.map((x) => x.question.id) });
    written.current.clear();
    shown.current = null;
    setOutcomes({});
    setLockedSkipped(new Set());
    setVisited([]);
    setAt(0);
    setConfirmReset(false);
    if (onReopen) await onReopen();
    else onAgain();
    return true;
  };

  const retryWrong = (wrongIds: string[]) => {
    for (const id of wrongIds) {
      written.current.delete(id);
      earlier.current.delete(id);
      restart(id);
    }
    setOutcomes((prev) => {
      const next = { ...prev };
      for (const id of wrongIds) delete next[id];
      return next;
    });
    setWrongOnly(wrongIds);
    setVisited([]);
    setFinished(false);
    setSubmitting(false); // the Submit box of the round that just ended
    setAt(0);
    if (isStrict) void mode.again();
  };
  const standing = (x: (typeof items)[number]) => standingOf(outcomes, x, wrongOnly !== null);

  if (!data) {
    return (
      <div className="grid min-h-[calc(100dvh-140px)] place-items-center px-4">
        <Loading label="Loading questions…" />
      </div>
    );
  }

  if (!data.topic || items.length === 0) {
    return (
      <div className="grid min-h-[calc(100dvh-140px)] place-items-center px-4">
        <EmptyState
          icon={<IconSearch />}
          title="Nothing to practise here"
          action={<Button href={back.href}>{`Back to ${back.label.toLowerCase()}`}</Button>}
        >
          {empty}
        </EmptyState>
      </div>
    );
  }

  const total = liveItems.length;
  const live = liveOutcomes(outcomes, ids);
  const done = Object.values(live).filter((o) => o === "correct" || o === "incorrect").length;
  const sessionTitle = day ? formatDayTitle(day) : data.topic.name;
  const firstPlace = placeMap.get(items[0]?.question.topic_id ?? "");
  const coverStyle: CSSProperties | undefined =
    !day && firstPlace ? ({ "--dye": questionDye(firstPlace.subject_index) } as CSSProperties) : undefined;

  if (finished) {
    const summary = summarizeSessionResults(
      items.map((x, i) => ({
        id: x.question.id,
        number: i + 1,
        stem: x.question.stem,
        marks: x.question.marks,
        negativeMarks: x.question.negative_marks,
        suspended: x.question.suspended_at !== null,
      })),
      live,
      timeOf,
      earlier.current,
    );
    return (
      <SessionResults
        title={isStrict ? "Practice submitted" : "Sitting finished"}
        subtitle={day ? sessionTitle : `${data.topic.subject_name}, ${sessionTitle}`}
        summary={summary}
        leftAgain={mode.over === "left"}
        strict={isStrict}
        isDay={Boolean(day)}
        back={back}
        onReview={() => lookThrough(0)}
        onAgain={onAgain}
        onRetryWrong={
          summary.wrongItems.length > 0 ? () => retryWrong(summary.wrongItems.map((item) => item.id)) : undefined
        }
        onOpen={(id) => lookThrough(allItems.findIndex((x) => x.question.id === id))}
      />
    );
  }

  const cover = held && (
    <div style={coverStyle}>
      <StrictCover
        mode={mode}
        title={sessionTitle}
        subtitle={day ? "for today" : data.topic.subject_name}
        done={done}
        total={items.filter((x) => x.question.suspended_at === null).length}
        back={back}
        warnings={warnings}
        onLeave={quit}
      />
    </div>
  );
  if (isStrict && !mode.started) return cover;

  const activeGroups = wrongOnly ? [] : groups;
  const houseGroups: HouseGroup[] = activeGroups.map((group) => ({
    name: group.title,
    start: group.start,
    count: group.size,
  }));
  const houseStates: HouseQuestionState[] = items.map((x) => {
    const reviewed = review && day ? reviewedIds.has(x.question.id) && reviewableIds.has(x.question.id) : false;
    if (x.question.suspended_at !== null) return { state: "skipped", dimmed: true };
    const outcome = standing(x);
    if (outcome === "correct") return { state: "right" };
    if (outcome === "incorrect") return { state: "wrong", reviewed };
    if (review || lockedSkipped.has(x.question.id)) return { state: "skipped", reviewed };
    if (visited.includes(x.question.id) || outcome === "skipped") return { state: "opened", reviewed };
    return { state: "new", reviewed };
  });

  const current = items[index];
  const here = groupAt(activeGroups, index);
  const subtitlePrefix = here ? here.title : data.topic.subject_name;
  const openCount = total - done;
  const subtitleRest = here
    ? `, ${index - here.start + 1} of ${here.size}${isStrict ? ". Strict mode" : ""}`
    : isStrict
      ? ". Strict mode"
      : review
        ? openCount > 0 && day
          ? `. Review only — ${openCount} skipped (cannot be re-attempted)`
          : ". Looking through, nothing is recorded"
        : "";
  const many = items.length > 1;
  const finish = () => {
    if (isStrict) return setSubmitting(true);
    setFinished(true);
  };

  return (
    <EditQuestionHost>
      <QuestionSessionProvider value={sessionCtx}>
        {cover}
        <div
          hidden={held}
          className={
            review
              ? "mx-auto flex w-full max-w-[1440px] flex-col gap-4 px-4 pb-20 sm:px-6 min-[1280px]:px-8"
              : isStrict
                ? "mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-4 pb-20 sm:px-6 min-[980px]:h-dvh min-[980px]:overflow-hidden min-[980px]:pb-0 min-[1280px]:px-8"
                : "mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-4 pb-20 sm:px-6 min-[980px]:h-[calc(100dvh-124px)] min-[980px]:overflow-hidden min-[980px]:pb-0 min-[1280px]:px-8"
          }
        >
          <div className="shrink-0 pt-5 min-[980px]:pt-6">
            <SessionHeader
              title={sessionTitle}
              subtitlePrefix={subtitlePrefix}
              subtitleRest={subtitleRest}
              showBack={!isStrict}
              back={back}
              visits={current?.visits ?? 0}
              timeMs={current?.timeMs ?? 0}
              right={current?.right ?? 0}
              wrong={current?.wrong ?? 0}
              onOpenHistory={current ? () => setHistoryId(current.question.id) : undefined}
              questionId={current?.question.id ?? null}
              timeOf={timeOf}
              answered={current ? earlier.current.has(current.question.id) : false}
              showTimer={!review && Boolean(current && current.question.suspended_at === null && !currentLocked)}
              canReset={canReset}
              onAskReset={() => setConfirmReset(true)}
              strict={isStrict}
              review={review}
              onPause={mode.pause}
              onSubmit={finish}
            />
          </div>

          <div
            className={
              many
                ? review
                  ? "grid items-start gap-6 min-[980px]:grid-cols-[minmax(0,1fr)_300px] min-[980px]:gap-8"
                  : "grid items-start gap-6 min-[980px]:min-h-0 min-[980px]:flex-1 min-[980px]:grid-cols-[minmax(0,1fr)_300px] min-[980px]:items-stretch min-[980px]:gap-8 min-[980px]:overflow-hidden"
                : review
                  ? "mx-auto w-full max-w-[1100px]"
                  : "mx-auto w-full max-w-[1100px] min-[980px]:min-h-0 min-[980px]:flex-1 min-[980px]:overflow-y-auto min-[980px]:pb-10"
            }
          >
            <div
              className={
                review
                  ? "order-2 grid min-w-0 content-start gap-4 min-[980px]:order-1"
                  : "order-2 grid min-w-0 content-start gap-4 min-[980px]:order-1 min-[980px]:h-full min-[980px]:overflow-y-auto min-[980px]:pr-1 min-[980px]:pb-10"
              }
            >
              {items.map((x, i) => {
                if (!visited.includes(x.question.id) && i !== index) return null;
                const p = placeMap.get(x.question.topic_id);
                const dyeStyle: CSSProperties | undefined = p
                  ? ({ "--dye": questionDye(p.subject_index) } as CSSProperties)
                  : undefined;
                const itemOutcome = standing(x);
                const wrongInReview = review && x.question.suspended_at === null && itemOutcome === "incorrect";
                const skippedInReview =
                  lockedSkipped.has(x.question.id) ||
                  (review && x.question.suspended_at === null && (itemOutcome === null || itemOutcome === "skipped"));
                return (
                  <div key={x.question.id} hidden={i !== index} style={dyeStyle} className="grid gap-3">
                    <SuspendedNote question={x.question} />
                    {wrongInReview || skippedInReview ? (
                      <SkippedQuestion
                        question={x.question}
                        detail={x.detail}
                        number={i + 1}
                        wrongEarlier={wrongInReview}
                        shown={shownAnswers.includes(x.question.id)}
                        onShow={() => setShownAnswers((prev) => [...prev, x.question.id])}
                      />
                    ) : (
                      <AnyQuestion
                        question={x.question}
                        detail={x.detail}
                        number={i + 1}
                        initialOutcome={itemOutcome}
                        onAnswer={review ? undefined : answer(x.question.id)}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {many && (
              <div
                className={
                  review
                    ? "order-1 w-full min-[980px]:order-2 min-[980px]:sticky min-[980px]:top-4 min-[980px]:max-w-[300px] min-[980px]:justify-self-end"
                    : "order-1 w-full min-[980px]:order-2 min-[980px]:h-full min-[980px]:max-w-[300px] min-[980px]:justify-self-end min-[980px]:overflow-y-auto min-[980px]:pb-10"
                }
              >
                <SessionHouseNav
                  index={index}
                  total={items.length}
                  answeredCount={done}
                  hasGroups={houseGroups.length > 1}
                  reviewedNote={
                    review && day && reviewableIds.size > 0
                      ? `${reviewedCount} of ${reviewableIds.size} reviewed`
                      : undefined
                  }
                  groups={houseGroups}
                  states={houseStates}
                  onJump={jumpTo}
                />
              </div>
            )}
          </div>
        </div>

        {calcOpen && (
          <div data-calc-open="true">
            <Calculator look="rooftop" onClose={() => setCalcOpen(false)} />
          </div>
        )}

        <QuestionHistoryDialog questionId={historyId} onClose={() => setHistoryId(null)} />

        {canReset && !isStrict && (
          <ConfirmDialog
            open={confirmReset}
            onClose={() => setConfirmReset(false)}
            title="Reset progress"
            phrase="reset"
            confirmLabel="Reset progress"
            warning={`Clears your answers for **${liveItems.length}** ${liveItems.length === 1 ? "question" : "questions"} in this session. Mock test answers stay untouched.`}
            onConfirm={resetAllProgress}
          />
        )}

        {isStrict && (
          <>
            <LeftDialog mode={mode} />
            <SubmitDialog
              open={submitting}
              onClose={() => setSubmitting(false)}
              mode={mode}
              isDay={Boolean(day)}
              onSubmit={() => void mode.submit()}
              counts={submitCounts(
                items.map((x) => ({ id: x.question.id, suspended: x.question.suspended_at !== null })),
                outcomes,
                visited,
              )}
              onJump={(i) => {
                setSubmitting(false);
                jumpTo(i);
              }}
            />
          </>
        )}
      </QuestionSessionProvider>
    </EditQuestionHost>
  );
}
