"use client";
// The practice screens: /practice/session?topic=<id>, or ?q=<question id> for a sitting of just that one question
// (Manage pack's Questions table opens a row this way), ?bookmarks=1 for every bookmarked question (the Practice page's
// Bookmarks tab; with &q=<id> it opens on that one), and /practice/day?date=<YYYY-MM-DD> for a plan day's linked
// questions (the main event's "Practise these questions"; past and future days too). When the date has a day routine,
// that page shows its questions in the routine's groups, one per step (titled runs in the palette, the group named
// above the question); &group=<quest id>:<step index> (the Routine view's "Practise these") opens on that group. Only answers given on a day's
// own page tick that day (docs/PLANS.md §2). With &mistakes=1 it is that day's mistakes instead: its questions still
// wrong, unanswered again, and answering them ticks nothing (docs/PLANS.md §2b); &mistakes=due is every mistake whose
// revisit date is today or over (both open from the Planner's Mistake log tab), and &mistakes=back only those that come
// back on this date (the day's mistakes tile, components/plan/DayCatchUp.tsx). With &pending=1 it is the questions left
// undone on earlier days that were put on this date to catch up (docs/PLANS.md §2c): answering one ticks it on its own day. One question at a time with Previous / Next, a
// palette to jump around, and a progress bar. Each answer is stored when you check it (`question.record`), and the
// question's clock stops right then; a right answer moves on to the next question by itself (a wrong one stays, so
// you can read the explanation). Moving on from a question without answering it (or finishing, or leaving the page)
// stores it as skipped right then, with its time (docs/STATS.md). Coming back to a skipped question, in this sitting or
// a later one, is a new attempt: its clock starts from 0, and it is stored again when you answer (or as skipped if you
// leave it unanswered). There is no Try again: an answered question can't be redone straight away (a wrong one comes
// back through the Mistake log). Above the question, QuestionTimer shows this visit's time and the average per visit.
// A question deleted from its Edit dialog leaves the sitting at once: the next one takes its place and the counts drop.
// A suspended one keeps its place and number, dimmed in the palette, and shows its answer and explanation; it is in no
// count and nothing about it is stored.
// A day's own page opens in strict mode while a question on it is unanswered and the day isn't submitted: full screen,
// Pause, and Submit instead of Finish (components/practice/StrictMode.tsx). Once submitted (or all answered) it is for
// looking through: no clock, nothing stored, Show answer on the skipped ones, and a button that answers those in strict
// mode again. The other sittings (topics, mistakes, catch-up, bookmarks) are never strict (docs/PLANS.md §2d).
// Rules: lib/session.ts; the clock: components/utils/useSittingClock.ts.

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { fitToScreen } from "@/components/utils/fitToScreen";
import { AnyQuestion, QuestionPalette, SkippedQuestion } from "@/components/question";
import {
  Button,
  Callout,
  Card,
  EmptyState,
  Heading,
  Loading,
  Pill,
  ProgressBar,
  StatTile,
  Text,
} from "@/components/ui";
import {
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconCompass,
  IconPause,
  IconRefresh,
  IconSearch,
} from "@/components/icons";
import { EditQuestionHost } from "@/components/manage/EditQuestionHost";
import { SuspendedNote } from "@/components/manage/SuspendDialog";
import { useArrowNav } from "@/components/utils/useArrowNav";
import { useSittingClock } from "@/components/utils/useSittingClock";
import { LeftDialog, StrictCover, SubmitDialog, useStrictMode } from "@/components/practice/StrictMode";
import { QuestionTimer } from "@/components/practice/QuestionTimer";
import { useMutation, useQuery } from "@/lib/db/client";
import { isIsoDate, planToday, type IsoDate } from "@/lib/dates";
import type { Verdict } from "@/lib/grade";
import type { TopicQuestions } from "@/lib/questions";
import { groupAt, type SittingGroup } from "@/lib/routineFile";
import { isSkip, liveOutcomes, outcomeOf, paletteState, startIndex, summarize } from "@/lib/session";
import { opensStrict, submitCounts } from "@/lib/strictDay";
import { announce } from "@/components/companion";
import type { AnswerOutcome } from "@/types/tables";
import { usePageDetail } from "@/lib/global";

type Back = { href: string; label: string };
const TOPICS: Back = { href: "/practice?tab=topics", label: "Practice" };
const PLANNER: Back = { href: "/planner", label: "Planner" };
const MISTAKES: Back = { href: "/planner?tab=mistakes", label: "Mistake log" };
const PENDING: Back = { href: "/planner?tab=pending", label: "Pending" };
const BOOKMARKS: Back = { href: "/practice?tab=bookmarks", label: "Bookmarks" };
const ROUTINE: Back = { href: "/planner", label: "Routine" };
const DASHBOARD: Back = { href: "/dashboard", label: "Dashboard" };
/** &from= names the page a sitting was opened from, so Back returns there (the day tiles add it); only these two. */
const FROM: Record<string, Back> = { planner: PLANNER, dashboard: DASHBOARD };

/** Reads the topic from the address; "Practise again" starts a fresh sitting by remounting it. */
export function PracticeSessionScreen() {
  const params = useSearchParams();
  const topicId = params.get("topic");
  const questionId = params.get("q");
  const [round, setRound] = useState(0);
  if (params.get("bookmarks"))
    return <BookmarkSitting key={round} openId={questionId} onAgain={() => setRound((r) => r + 1)} />;
  if (!topicId && !questionId)
    return (
      <EmptyState
        icon={<IconCompass />}
        title="No topic chosen"
        action={<Button href={TOPICS.href}>Back to Practice</Button>}
      >
        Pick a topic on the Practice page to start.
      </EmptyState>
    );
  return (
    <TopicSitting
      key={`${topicId}:${questionId}:${round}`}
      topicId={topicId}
      questionId={questionId}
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
      empty={
        p.questionId
          ? "This question isn't a practice question any more (it was deleted, or moved out of this topic or bank)."
          : "This topic has no practice questions (code questions are on the Programming tab)."
      }
    />
  );
}

/** Every bookmarked question. The ids it starts with stay in it even if a bookmark is removed mid-sitting. */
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

/** /practice/day?date=: the day's linked questions, with &mistakes=1 its mistakes, or with &mistakes=due all those due. */
export function DayPracticeScreen() {
  const params = useSearchParams();
  const raw = params.get("date");
  const date = raw && isIsoDate(raw) ? raw : null;
  const [round, setRound] = useState(0);
  if (!date)
    return (
      <EmptyState
        icon={<IconCompass />}
        title="No day chosen"
        action={<Button href={PLANNER.href}>Back to Planner</Button>}
      >
        Open a day on the planner or the dashboard and press **Practise these questions**.
      </EmptyState>
    );
  const mistakes = params.get("mistakes");
  const from = FROM[params.get("from") ?? ""];
  const sitting = { date, from, onAgain: () => setRound((r) => r + 1) };
  const group = params.get("group");
  if (params.get("pending")) return <PendingSitting key={`${date}:pending:${round}`} {...sitting} />;
  if (!mistakes) return <DaySitting key={`${date}:${group}:${round}`} {...sitting} group={group} />;
  return (
    <MistakeSitting
      key={`${date}:${mistakes}:${round}`}
      {...sitting}
      due={mistakes === "due"}
      back={mistakes === "back"}
    />
  );
}

type SittingProps = { date: IsoDate; from?: Back; onAgain: () => void };

function MistakeSitting({ date, due, back, from, onAgain }: SittingProps & { due: boolean; back: boolean }) {
  const [since] = useState(() => Date.now()); // what was wrong when the sitting started
  const { data } = useQuery("mistakes.sitting", { date, since, due, back });
  return (
    <Sitting
      data={data}
      back={from ?? MISTAKES}
      onAgain={onAgain}
      canReset={false}
      empty={
        data?.topic ? "No mistakes left here: your latest answers are all right." : "You don't have a study plan yet."
      }
    />
  );
}

function PendingSitting({ date, from, onAgain }: SittingProps) {
  const { data } = useQuery("catchUp.sitting", { date });
  return (
    <Sitting
      data={data}
      catchUp={date}
      back={from ?? PENDING}
      onAgain={onAgain}
      canReset={false}
      empty={
        data?.topic
          ? "Nothing to catch up on this day. Put pending questions on it with **Edit plan → Change days with JSON**."
          : "This date isn't a day of your plan."
      }
    />
  );
}

function DaySitting({ date, group, from, onAgain }: SittingProps & { group: string | null }) {
  const [today] = useState(planToday);
  const { data } = useQuery("question.day", { date, today });
  const reopen = useMutation("question.dayReopen");
  // Strict or looking through: settled when the page opens, so the last answer doesn't end strict mode by itself.
  const mode = useRef<"strict" | "review" | null>(null);
  if (data?.topic && mode.current === null) mode.current = opensStrict(data.strict, data.items) ? "strict" : "review";
  // &group=: open on that group's first question not answered yet (or its first)
  const g = group ? data?.groups.find((x) => x.key === group) : undefined;
  const run = g && data ? data.items.slice(g.start, g.start + g.size) : [];
  const openId = (run.find((x) => !(x.lastOutcome ?? x.latest)) ?? run[0])?.question.id ?? null;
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
      back={from ?? (group ? ROUTINE : PLANNER)}
      onAgain={onAgain}
      empty={
        data?.topic
          ? "No questions are linked to this day. Link some with Link questions on the Planner."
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
  strict = false,
  warnings = 0,
  review = false,
  onReopen,
}: {
  data: TopicQuestions | undefined;
  /** open on this question rather than the first untried one (the Bookmarks tab's rows) */
  openId?: string | null;
  /** the plan day being practised: answers tick its questions (the Practice tab has none, so it ticks nothing) */
  day?: IsoDate;
  /** a date whose pending list is being caught up: answers tick each question on its own earlier day */
  catchUp?: IsoDate;
  back: Back;
  onAgain: () => void;
  /** what the empty state says */
  empty: string;
  /** titled runs of the questions (a day with a routine: one per step); [] = one plain run */
  groups?: SittingGroup[];
  /** "Reset progress": off for the Mistake log, where it would also undo the days the questions came from */
  canReset?: boolean;
  /** a plan day in strict mode, and the warnings it already had */
  strict?: boolean;
  warnings?: number;
  /** a plan day already submitted: looking through it, no clock and nothing stored */
  review?: boolean;
  /** takes the submission back and opens the day in strict mode again */
  onReopen?: () => Promise<void>;
}) {
  const record = useMutation("question.record");
  const resetPractice = useMutation("question.resetPractice");
  const [at, setAt] = useState<number | null>(null); // null = not moved yet: open on the first untried question
  const [visited, setVisited] = useState<string[]>([]); // opened this sitting, in order (palette + kept mounted)
  const [outcomes, setOutcomes] = useState<Record<string, AnswerOutcome>>({});
  const [ended, setFinished] = useState(false);
  const mode = useStrictMode(strict && day ? day : null);
  const finished = ended || mode.over !== null;
  const [submitting, setSubmitting] = useState(false); // the Submit dialog is open
  const [shownAnswers, setShownAnswers] = useState<string[]>([]); // looking through: skipped ones with Show answer pressed
  const [confirmReset, setConfirmReset] = useState(false);

  const items = data?.items ?? [];
  const opened = openId ? items.findIndex((x) => x.question.id === openId) : -1;
  const index = Math.min(at ?? (opened >= 0 ? opened : startIndex(items)), Math.max(0, items.length - 1));
  const currentId = items[index]?.question.id ?? null;
  // strict: nothing is on screen before Start; Pause only stops the clock, the question isn't left
  const onScreen = finished || review || (strict && !mode.started) ? null : currentId;
  const held = strict && !mode.running;
  const { timeOf, freeze, restart } = useSittingClock(held ? null : onScreen);
  const indexRef = useRef(index);
  indexRef.current = index;
  // ← / → = Previous / Next (→ on the last question doesn't finish the sitting)
  useArrowNav(
    !finished && !held && index > 0 ? () => setAt(index - 1) : undefined,
    !finished && !held && index < items.length - 1 ? () => setAt(index + 1) : undefined,
  );

  // What storing a skip needs, kept in refs so it always sees the latest values.
  const written = useRef(new Set<string>()); // answered (right / wrong) and stored; a skipped one is never in here
  const earlier = useRef(new Set<string>()); // answered (right / wrong) in an earlier sitting: its clock never runs
  const shown = useRef<string | null>(null); // the question on screen, until it is left
  const liveItems = items.filter((x) => x.question.suspended_at === null); // what counts
  const ids = new Set(liveItems.map((x) => x.question.id));
  const idsRef = useRef(ids); // a deleted or suspended question can't be stored as skipped
  idsRef.current = ids;
  const timeRef = useRef(timeOf);
  timeRef.current = timeOf;
  const runRef = useRef(record.run);
  runRef.current = record.run;

  // Once open, stay at this place: if the question here is deleted, the next one takes it (not startIndex's pick).
  useEffect(() => {
    if (at === null && items.length) setAt(index);
  }, [at, index, items.length]);

  // Preload outcomes and visited from existing stored answers
  const preloaded = useRef(false);
  useEffect(() => {
    if (preloaded.current || !data?.items.length) return;
    preloaded.current = true;
    const restoredOutcomes: Record<string, AnswerOutcome> = {};
    const restoredVisited: string[] = [];
    for (const item of data.items) {
      const outcome = item.lastOutcome ?? item.latest;
      if (outcome) {
        restoredOutcomes[item.question.id] = outcome;
        restoredVisited.push(item.question.id);
        if (outcome !== "skipped") {
          // a skipped one can still be answered; an answered one is done, so its clock must not run when opened
          written.current.add(item.question.id);
          earlier.current.add(item.question.id);
          freeze(item.question.id);
        }
      }
    }
    if (restoredVisited.length > 0) {
      setOutcomes((prev) => ({ ...restoredOutcomes, ...prev }));
      setVisited((prev) => Array.from(new Set([...restoredVisited, ...prev])));
    }
  }, [data, freeze]);

  /** The question on screen is being left: if it wasn't answered, stores it as skipped with its time. Coming back
   *  to it is a new attempt, so its clock starts again from 0. */
  const leave = useCallback(() => {
    const id = shown.current;
    shown.current = null;
    if (!id || !isSkip(id, written.current, idsRef.current)) return;
    void runRef.current({ answers: [{ questionId: id, outcome: "skipped", timeMs: timeRef.current(id) }] }); // a skip never ticks
    restart(id);
  }, [restart]);

  // Moving to another question (or finishing) leaves the one that was on screen.
  useEffect(() => {
    if (shown.current !== onScreen) leave();
    shown.current = onScreen;
    if (onScreen) setVisited((v) => (v.includes(onScreen) ? v : [...v, onScreen]));
  }, [onScreen, leave]);

  // Leaving the page ends the sitting. In dev, React mounts, unmounts and remounts a component once: the
  // check after a tick sees the remount and does nothing.
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      setTimeout(() => {
        if (!alive.current) leave();
      }, 0);
    };
  }, [leave]);

  const answer = (id: string, _i: number) => (verdict: Verdict) => {
    if (written.current.has(id)) return; // one stored answer per attempt
    written.current.add(id);
    freeze(id); // the time stops once it is answered
    const outcome = outcomeOf(verdict);
    setOutcomes((o) => ({ ...o, [id]: outcome }));
    void record.run({ answers: [{ questionId: id, outcome, timeMs: timeOf(id) }], day, catchUp });
    announce(outcome === "correct" ? "right" : "wrong");
  };

  const resetAllProgress = async () => {
    if (!liveItems.length) return;
    const questionIds = liveItems.map((x) => x.question.id);
    await resetPractice.run({ questionIds });
    written.current.clear();
    shown.current = null; // nothing to store as skipped: the progress was just cleared
    setOutcomes({});
    setVisited([]);
    setAt(0);
    setConfirmReset(false);
    announce("progress");
    if (onReopen) await onReopen();
    else onAgain();
  };

  if (!data) return <Loading label="Loading questions…" />;
  if (!data.topic || items.length === 0)
    return (
      <div className="grid gap-5">
        <EmptyState
          icon={<IconSearch />}
          title="Nothing to practise here"
          action={<Button href={back.href}>{`Back to ${back.label}`}</Button>}
        >
          {empty}
        </EmptyState>
      </div>
    );

  const total = liveItems.length;
  const live = liveOutcomes(outcomes, ids);
  const done = Object.values(live).filter((o) => o === "correct" || o === "incorrect").length;

  if (finished) {
    const s = summarize(live, total, earlier.current);
    return (
      <div className="mx-auto grid min-h-[calc(100dvh-134px)] max-w-[640px] content-center gap-5 min-[761px]:-mb-[46px] min-[761px]:min-h-[calc(100dvh-68px)]">
        {mode.over === "left" && (
          <Callout tone="warn" title="Submitted because full screen was left again">
            Your answers are saved. You can still answer the questions you missed: go through the questions and press
            **Answer them in strict mode**.
          </Callout>
        )}
        <Card
          title={strict ? "Practice submitted" : "Sitting finished"}
          subtitle={`${data.topic.subject_name}: ${data.topic.name}`}
          special
          glow="low"
        >
          <div className="grid gap-4">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-3">
              <StatTile
                value={s.answered}
                label={s.earlier ? "answered this sitting" : `answered of ${s.total}`}
                tone="accent"
              />
              <StatTile value={s.right} label="right" tone="green" />
              <StatTile value={s.wrong} label="wrong" tone="amber" />
              <StatTile value={s.accuracy === null ? "—" : `${s.accuracy}%`} label="accuracy" />
            </div>
            {s.earlier > 0 && (
              <Text variant="small">
                {`${s.earlier} of ${s.total} questions ${s.earlier === 1 ? "was" : "were"} already answered in earlier sittings, so ${s.earlier === 1 ? "it isn't" : "they aren't"} counted above.`}
              </Text>
            )}
            <Text variant="small">
              {s.unanswered > 0 && strict
                ? `${s.unanswered} question${s.unanswered === 1 ? "" : "s"} left unanswered, still pending on the day. Go through the questions to see the answers.`
                : s.unanswered > 0
                  ? `${s.unanswered} question${s.unanswered === 1 ? "" : "s"} left unanswered. Practise again to pick them up first.`
                  : "Every question answered."}
            </Text>
            <div className="flex flex-wrap gap-2.5">
              <Button variant="primary" href={back.href}>
                {`Back to ${back.label}`}
              </Button>
              <Button variant="soft" icon={strict ? undefined : <IconRefresh />} onClick={onAgain}>
                {strict ? "Go through the questions" : "Practise again"}
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const states = items.map((x) =>
    paletteState(outcomes[x.question.id], visited.includes(x.question.id), x.question.suspended_at !== null),
  );
  const last = index === items.length - 1;
  const here = groupAt(groups, index);
  const current = items[index];
  const finish = () => {
    if (strict) return setSubmitting(true);
    announce("progress");
    setFinished(true);
  };

  const cover = held && (
    <StrictCover mode={mode} title={data.topic.name} done={done} total={total} back={back} warnings={warnings} />
  );
  if (strict && !mode.started) return cover;
  const Host = strict ? Fragment : EditQuestionHost; // Edit shows the answer, so not in strict mode
  const open = total - done; // looking through: the ones without an answer

  return (
    <Host>
      {cover}
      {/* paused: still mounted, so a half-typed answer is kept, but out of sight */}
      <div className="grid gap-5" hidden={held}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {!strict && (
            <Button href={back.href} variant="ghost" size="sm" icon={<IconChevronLeft />}>
              {back.label}
            </Button>
          )}
          <Heading level={1}>{data.topic.name}</Heading>
          <Pill tone="neutral">{data.topic.subject_name}</Pill>
          {strict && <Pill tone="red">Strict mode</Pill>}
          <div className="ml-auto flex items-center gap-2">
            {!canReset || strict ? null : confirmReset ? (
              <div className="flex items-center gap-2 rounded-lg border border-red/40 bg-sheet-2 px-2.5 py-1">
                <Text variant="small" className="text-red">
                  Reset progress?
                </Text>
                <Button variant="danger" size="sm" onClick={resetAllProgress}>
                  Reset
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmReset(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <Button variant="ghost" size="sm" icon={<IconRefresh />} onClick={() => setConfirmReset(true)}>
                Reset progress
              </Button>
            )}
            {strict && (
              <Button variant="soft" icon={<IconPause />} onClick={mode.pause}>
                Pause
              </Button>
            )}
            {!review && (
              <Button variant="secondary" icon={strict ? <IconCheck /> : undefined} onClick={finish}>
                {strict ? "Submit" : "Finish"}
              </Button>
            )}
          </div>
        </div>

        {review && open > 0 && (
          <Callout tone="info" title={`Submitted with ${open} question${open === 1 ? "" : "s"} unanswered`}>
            {`${open === 1 ? "It is" : "They are"} still pending on this day. Look at the answers here with **Show answer**, or answer ${open === 1 ? "it" : "them"} to finish the day.`}
            <div className="mt-2.5">
              <Button variant="soft" onClick={() => void onReopen?.()}>
                {open === 1 ? "Answer it in strict mode" : "Answer them in strict mode"}
              </Button>
            </div>
          </Callout>
        )}

        <div ref={fitToScreen} className="grid items-start gap-5 min-[980px]:grid-cols-[minmax(0,1fr)_280px]">
          <div className="grid gap-4">
            {/* above the question, so Previous / Next stay put whatever the question's height */}
            <div className="flex flex-wrap items-end justify-between gap-x-5 gap-y-3">
              <div className="max-w-[420px] min-w-[200px] flex-1">
                <ProgressBar label={`${done} of ${total} answered`} value={done} max={total} tone="green" />
              </div>
              <div className="flex gap-2.5">
                <Button
                  variant="soft"
                  icon={<IconChevronLeft />}
                  disabled={index === 0}
                  onClick={() => setAt(index - 1)}
                >
                  Previous
                </Button>
                {last && !review ? (
                  <Button variant="primary" onClick={finish}>
                    {strict ? "Submit" : "Finish"}
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    iconAfter={<IconChevronRight />}
                    disabled={last}
                    onClick={() => setAt(index + 1)}
                  >
                    Next
                  </Button>
                )}
              </div>
            </div>
            {here && (
              <Text variant="small">{`**${here.title}** · question ${index - here.start + 1} of ${here.size}`}</Text>
            )}
            {!review && current && current.question.suspended_at === null && (
              <QuestionTimer
                key={current.question.id}
                id={current.question.id}
                timeOf={timeOf}
                answered={earlier.current.has(current.question.id)}
                visits={current.visits}
                timeMs={current.timeMs}
                right={current.right}
                wrong={current.wrong}
              />
            )}
            {/* opened questions stay mounted (hidden), so going back keeps your answer and the verdict */}
            {items.map((x, i) =>
              visited.includes(x.question.id) || i === index ? (
                <div key={x.question.id} hidden={i !== index} className="grid gap-2.5">
                  <SuspendedNote question={x.question} />
                  {review && x.question.suspended_at === null && x.latest === null ? (
                    <SkippedQuestion
                      question={x.question}
                      detail={x.detail}
                      number={i + 1}
                      shown={shownAnswers.includes(x.question.id)}
                      onShow={() => setShownAnswers((s) => [...s, x.question.id])}
                    />
                  ) : (
                    <AnyQuestion
                      question={x.question}
                      detail={x.detail}
                      number={i + 1}
                      initialOutcome={outcomes[x.question.id] ?? x.lastOutcome ?? x.latest}
                      onAnswer={review ? undefined : answer(x.question.id, i)}
                    />
                  )}
                </div>
              ) : null,
            )}
          </div>

          <Card
            title="Questions"
            className="flex max-h-[80dvh] flex-col min-[980px]:sticky min-[980px]:top-6 min-[980px]:max-h-(--fit-h)"
          >
            <QuestionPalette states={states} current={index} onJump={setAt} label="Questions" groups={groups} />
          </Card>
        </div>
      </div>
      {strict && (
        <>
          <LeftDialog mode={mode} />
          <SubmitDialog
            open={submitting}
            onClose={() => setSubmitting(false)}
            mode={mode}
            counts={submitCounts(
              items.map((x) => ({ id: x.question.id, suspended: x.question.suspended_at !== null })),
              outcomes,
              visited,
            )}
            onJump={(i) => {
              setSubmitting(false);
              setAt(i);
            }}
          />
        </>
      )}
    </Host>
  );
}
