"use client";
// The Planner's Routine view (Days tab, Day | Routine switch in the clock card; docs/PLANS.md §6): the open day as
// a routine pasted from an AI chat. Day is the default view and builds on the plan; a routine is made day by day.
//
// Without a routine: how to make one (RoutineImport: copy the prompt, paste the reply, preview, save).
// With one: the header (a page title on the background, not a card: title, intro, steps done, Edit with JSON (one part of it:
// RoutineEdit; "Edit this step" on the open step opens it on that step; Plan again is in that dialog), Remove
// with Undo), then the quests, the heart of it: flat tabs (each quest has its colour, RoutineParts `questTone`), a
// card for the open quest with its steps as a stepper, and the open step in a panel of its own: how to tackle it, links, key ideas, flip-card
// self-checks, its questions' counts (results from the answers log since the day began; Practise these opens the
// day's practice page on the step's group), a prompt to copy, and Mark done. Beside it, sticky on wide screens, the side
// panel: the day clock and the timeline (RoutineTimeline). The Planner can hide the side panel (`side`), and the
// routine takes the full width. Phones get one column.
// Queries: lib/db/queries/routine.ts (routine.*). File rules: lib/routineFile.ts.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DayClock } from "@/components/planner/DayClock";
import { Pop } from "@/components/planner/Pop";
import { RoutineEditDialog } from "@/components/routine/RoutineEdit";
import { RoutineImport, RoutinePlanAgain } from "@/components/routine/RoutineImport";
import { RoutineTimeline, useNowMinutes } from "@/components/routine/RoutineTimeline";
import { FlipCard, questTone } from "@/components/routine/RoutineParts";
import {
  Button,
  Card,
  CopyButton,
  Disclosure,
  Heading,
  IconButton,
  Link,
  Loading,
  Pill,
  ProgressBar,
  ProgressRing,
  Rich,
  Text,
  useToast,
  VideoClip,
} from "@/components/ui";
import {
  IconArrowRight,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
  IconHelp,
  IconListNumbered,
  IconPause,
  IconPencil,
  IconPlay,
  IconSparkle,
  IconTrash,
} from "@/components/icons";
import { cx } from "@/components/utils/cx";
import { useMutation, useQuery } from "@/lib/db/client";
import type { RoutineData, RoutineQuestionInfo } from "@/lib/db/queries/routine";
import { formatLong, type IsoDate } from "@/lib/dates";
import { cardLabel } from "@/lib/planner";
import {
  clipRange,
  clockTime,
  firstOpenStep,
  hoursMinutes,
  linkAt,
  questMinutes,
  slotAt,
  slotsOf,
  stepKey,
  type Routine,
  type RoutineLink,
  type RoutinePart,
  type RoutineQuest,
  type RoutineSlot,
  type RoutineStep,
} from "@/lib/routineFile";
import type { RoutineEditScope } from "@/lib/routineEdit";
import { videoDefaults, youtubeId } from "@/lib/video";

/** The day's practice page, opened on a step's group of questions (lib/routineFile.ts `routineGroups`). */
export const routineGroupHref = (date: IsoDate, quest: string, step: number) =>
  `/practice/day?date=${date}&group=${encodeURIComponent(stepKey(quest, step))}`;

const scrollToQuest = () =>
  document.getElementById("routine-quest")?.scrollIntoView({ behavior: "smooth", block: "start" });

export function RoutineView({
  date,
  today,
  onDayOver,
  side = true,
  start = null,
}: {
  date: IsoDate;
  today: IsoDate;
  onDayOver: () => void;
  side?: boolean; // the side panel (clock and timeline); off = the routine alone, full width
  start?: { quest: string; step: number } | null; // the step to open and scroll to (a routine reminder's)
}) {
  const { data } = useQuery("routine.get", { date });
  const [open, setOpen] = useState<{ quest: string; step: number } | null>(start);
  const [optimistic, setOptimistic] = useState<Record<string, boolean>>({});
  useEffect(() => setOptimistic({}), [data]);
  const done = useMemo(() => {
    const s = new Set(data?.done ?? []);
    for (const [k, v] of Object.entries(optimistic)) {
      if (v) s.add(k);
      else s.delete(k);
    }
    return s;
  }, [data, optimistic]);

  // open the first quest that still has work, once the routine is there
  const routine = data?.routine;
  const at = useMemo(() => {
    if (!routine) return null;
    const q = (open && routine.quests.find((x) => x.id === open.quest)) || null;
    if (q) return { quest: q, step: Math.min(open!.step, q.steps.length - 1) };
    const first = routine.quests.find((x) => x.steps.some((_, i) => !done.has(stepKey(x.id, i)))) ?? routine.quests[0];
    return { quest: first, step: firstOpenStep(first, done) };
  }, [routine, open, done]);

  const goTo = (quest: string, step: number) => {
    setOpen({ quest, step });
    scrollToQuest();
  };
  // opened on a step: scroll to it once the routine is there (after the router's own scroll to the top)
  const toStart = useRef(start !== null);
  const ready = !!routine;
  useEffect(() => {
    if (!ready || !toStart.current) return;
    const t = setTimeout(() => {
      toStart.current = false;
      scrollToQuest();
    }, 150);
    return () => clearTimeout(t);
  }, [ready]);

  return (
    <div className={cx("grid items-start gap-5", side && "min-[1100px]:grid-cols-[minmax(0,1fr)_380px]")}>
      {side && (
        <aside className="grid gap-5 min-[1100px]:sticky min-[1100px]:top-6 min-[1100px]:col-start-2 min-[1100px]:row-start-1">
          <Pop i={0}>
            <DayClock key={today} today={today} onDayOver={onDayOver} />
          </Pop>
          {routine && routine.schedule.length > 0 && at && (
            <Pop i={3}>
              <RoutineTimeline
                routine={routine}
                done={done}
                open={{ quest: at.quest.id, step: at.step }}
                live={date === today ? today : null}
                onOpen={goTo}
              />
            </Pop>
          )}
        </aside>
      )}

      {/* one column that is never wider than its place (minmax(0,1fr)): the quest row scrolls inside it instead of
          pushing it under the timeline */}
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 min-[1100px]:col-start-1 min-[1100px]:row-start-1">
        {data === undefined ? (
          <Loading label="Loading the routine…" />
        ) : data === null ? (
          <Pop i={1}>
            <Card className="rounded-[22px] shadow-card">
              <Text as="span" variant="caption" className="text-accent">
                {`Routine · ${cardLabel(date, today)} · ${formatLong(date)}`}
              </Text>
              <Heading level={2} className="mt-1 text-[1.6rem] leading-tight">
                {`Plan ${cardLabel(date, today) === "Today" ? "today" : "this day"} as a routine`}
              </Heading>
              <Text variant="muted" className="mt-1.5 mb-5 max-w-[70ch]">
                An AI chat turns the day's plan into **quests**, each split into steps: what to watch, the key ideas,
                quick self-checks and the questions to practise, plus a timeline of the day.
              </Text>
              <RoutineImport date={date} today={today} replacing={false} onSaved={() => setOpen(null)} />
            </Card>
          </Pop>
        ) : (
          at && (
            <Loaded
              data={data}
              date={date}
              today={today}
              done={done}
              at={at}
              onOpen={(quest, step) => setOpen({ quest, step })}
              onTick={(k, v) => setOptimistic((o) => ({ ...o, [k]: v }))}
            />
          )
        )}
      </div>
    </div>
  );
}

function Loaded({
  data,
  date,
  today,
  done,
  at,
  onOpen,
  onTick,
}: {
  data: RoutineData;
  date: IsoDate;
  today: IsoDate;
  done: ReadonlySet<string>;
  at: { quest: RoutineQuest; step: number };
  onOpen: (quest: string, step: number) => void;
  onTick: (key: string, done: boolean) => void;
}) {
  const toast = useToast();
  const tick = useMutation("routine.tick");
  const remove = useMutation("routine.remove");
  const restore = useMutation("routine.restore");
  const [again, setAgain] = useState(false); // Plan again is open (from the Edit with JSON dialog)
  const [editing, setEditing] = useState<RoutineEditScope | null>(null); // Edit with JSON is open, on this part
  const r = data.routine;
  const now = useNowMinutes(date === today ? today : null);
  const running = now === null ? null : slotAt(r.schedule, now); // the timeline's slot right now, if any

  const totalSteps = r.quests.reduce((s, q) => s + q.steps.length, 0);
  const doneSteps = r.quests.reduce((s, q) => s + q.steps.filter((_, i) => done.has(stepKey(q.id, i))).length, 0);
  const main = r.quests.filter((q) => !q.extra).reduce((s, q) => s + questMinutes(q), 0);
  const extra = r.quests.filter((q) => q.extra).reduce((s, q) => s + questMinutes(q), 0);

  const toggle = async (q: RoutineQuest, i: number) => {
    const k = stepKey(q.id, i);
    const now = !done.has(k);
    onTick(k, now);
    const res = await tick.run({ date, step: k, done: now });
    if (!res?.ok) return onTick(k, !now);
    if (!now) return;
    const next = new Set(done).add(k);
    const left = q.steps.findIndex((_, j) => !next.has(stepKey(q.id, j)));
    if (left >= 0) return onOpen(q.id, left);
    toast(`Quest done: **${q.title}**`, "success");
    const nextQuest = r.quests.find((x) => x.steps.some((_, j) => !next.has(stepKey(x.id, j))));
    if (nextQuest) onOpen(nextQuest.id, firstOpenStep(nextQuest, next));
  };

  const drop = async () => {
    const gone = await remove.run({ date });
    if (!gone) return;
    toast("Routine removed.", "neutral", { label: "Undo", onClick: () => void restore.run(gone) });
  };

  return (
    <>
      {/* the routine itself: a page title on the background, not another card */}
      <Pop i={1}>
        <header className="px-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Text as="span" variant="caption" className="text-accent">
              {`Routine · ${cardLabel(date, today)} · ${formatLong(date)}`}
            </Text>
            {/* soft, not ghost: they sit on the page background, so they need a surface of their own (#199) */}
            <span className="flex flex-wrap gap-1.5">
              <Button variant="soft" size="sm" icon={<IconPencil />} onClick={() => setEditing({ kind: "all" })}>
                Edit with JSON
              </Button>
              <Button variant="soft" size="sm" icon={<IconTrash />} loading={remove.pending} onClick={drop}>
                Remove
              </Button>
            </span>
          </div>
          <Heading level={2} className="mt-1 text-[2rem] leading-tight">
            {r.title}
          </Heading>
          {r.intro && (
            <Text variant="muted" className="mt-1.5 max-w-[70ch]">
              {r.intro}
            </Text>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <div className="min-w-[180px] flex-1">
              <ProgressBar
                value={doneSteps}
                max={totalSteps}
                label="Steps done"
                showLabel={false}
                showValue={false}
                tone="green"
              />
            </div>
            <Text as="span" variant="hint" className="tabular-nums">
              {[
                `**${doneSteps} of ${totalSteps}** steps done`,
                main > 0 && `plan work ${hoursMinutes(main)}`,
                extra > 0 && `extra ${hoursMinutes(extra)}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </div>
        </header>
      </Pop>
      <RoutinePlanAgain open={again} onClose={() => setAgain(false)} date={date} today={today} />
      {editing && (
        <RoutineEditDialog
          date={date}
          today={today}
          routine={r}
          savedAt={data.savedAt}
          initial={editing}
          onClose={() => setEditing(null)}
          onPlanAgain={() => setAgain(true)}
        />
      )}

      {/* the quests: flat tabs, each with its colour, in one row that scrolls sideways (QuestCarousel); the open one
          is lifted and joins its card below */}
      {r.quests.length > 1 && (
        <Pop i={2}>
          <div>
            <Text variant="caption" className="mb-2 px-1">
              {`${r.quests.length} quest${r.quests.length === 1 ? "" : "s"}`}
            </Text>
            <QuestCarousel selected={at.quest.id}>
              {r.quests.map((q) => {
                const n = q.steps.filter((_, i) => done.has(stepKey(q.id, i))).length;
                const all = n === q.steps.length;
                const sel = q.id === at.quest.id;
                const tone = questTone(r.quests, q.id);
                return (
                  <div key={q.id} data-quest={q.id} className="flex w-[240px] flex-none snap-start [&>*]:flex-1">
                    <Card
                      onClick={() => onOpen(q.id, firstOpenStep(q, done))}
                      label={sel ? `${q.title} (open now)` : `Open ${q.title}`}
                      className={cx(
                        "overflow-hidden rounded-[14px] py-2.5 pr-3 pl-4",
                        // the open quest: its own colour round it and washed over it, a wider bar; the rest stay quiet
                        sel
                          ? cx("bg-sheet! shadow-card", tone.open)
                          : "border-transparent! bg-sheet-2/55! opacity-75 hover:opacity-100",
                      )}
                    >
                      {sel && (
                        <span aria-hidden="true" className={cx("pointer-events-none absolute inset-0", tone.tint)} />
                      )}
                      <span
                        aria-hidden="true"
                        className={cx("absolute inset-y-0 left-0", sel ? "w-1.5" : "w-1", tone.bar)}
                      />
                      <div className="relative flex items-center gap-2.5">
                        <ProgressRing
                          value={n}
                          max={q.steps.length}
                          label={`${q.title}: steps done`}
                          tone={all ? "green" : "accent"}
                          className="size-9 flex-none text-[0.72rem]"
                        >
                          {all ? <IconCheck className="size-3.5" /> : `${n}/${q.steps.length}`}
                        </ProgressRing>
                        <div className="min-w-0">
                          <Text
                            as="div"
                            className={cx(
                              "text-[0.95rem] leading-snug",
                              sel ? "font-bold" : "font-semibold text-ink-2",
                            )}
                          >
                            {q.title}
                          </Text>
                          <Text as="div" className="text-[0.78rem] text-gray">
                            {`${q.steps.length} step${q.steps.length === 1 ? "" : "s"}${questMinutes(q) ? ` · ${hoursMinutes(questMinutes(q))}` : ""}${q.extra ? " · extra" : ""}`}
                          </Text>
                        </div>
                      </div>
                    </Card>
                  </div>
                );
              })}
            </QuestCarousel>
          </div>
        </Pop>
      )}

      <Pop i={3}>
        <div id="routine-quest" className="scroll-mt-6">
          <QuestCard
            key={at.quest.id}
            date={date}
            routine={r}
            quest={at.quest}
            step={at.step}
            done={done}
            questions={data.questions}
            nowStep={running?.quest === at.quest.id ? running.step : null}
            nowElsewhere={running?.quest && running.quest !== at.quest.id ? running : null}
            onNow={() => running?.quest && onOpen(running.quest, running.step!)}
            onStep={(i) => onOpen(at.quest.id, i)}
            onToggle={(i) => void toggle(at.quest, i)}
            onEdit={(i) => setEditing({ kind: "step", quest: at.quest.id, step: i })}
          />
        </div>
      </Pop>

      {r.notes.length > 0 && (
        <Pop i={4}>
          <Disclosure className="rounded-[18px]" title="Choices the AI made, and things to check">
            <div className="grid gap-2 pb-1">
              {r.notes.map((n, i) => (
                <Text key={i}>{`**${n.title}:** ${n.body}`}</Text>
              ))}
            </div>
          </Disclosure>
        </Pop>
      )}
    </>
  );
}

function QuestCard({
  date,
  routine,
  quest,
  step,
  done,
  questions,
  nowStep,
  nowElsewhere,
  onNow,
  onStep,
  onToggle,
  onEdit,
}: {
  date: IsoDate;
  routine: Routine;
  quest: RoutineQuest;
  step: number;
  done: ReadonlySet<string>;
  questions: Record<string, RoutineQuestionInfo>;
  /** the step of this quest the timeline has at the time now (null = none) */
  nowStep: number | null;
  /** the timeline's slot now when it is another quest's step, for "Go to now" */
  nowElsewhere: RoutineSlot | null;
  onNow: () => void;
  onStep: (i: number) => void;
  onToggle: (i: number) => void;
  onEdit: (i: number) => void; // Edit with JSON, on this step
}) {
  const st = quest.steps[step];
  const nowQuest = nowElsewhere ? routine.quests.find((q) => q.id === nowElsewhere.quest) : undefined;
  const isDone = done.has(stepKey(quest.id, step));
  const times = slotsOf(routine, quest.id, step)
    .map((s) => `${clockTime(s.start)}–${clockTime(s.end)}`)
    .join(", ");
  const tone = questTone(routine.quests, quest.id);
  const qi = routine.quests.findIndex((q) => q.id === quest.id);
  return (
    <Card className="overflow-hidden rounded-[22px] shadow-card">
      {/* the quest's colour along the top, the same as its tab and its slots on the timeline */}
      <span aria-hidden="true" className={cx("absolute inset-x-0 top-0 h-1.5", tone.bar)} />
      <Text as="span" variant="caption" className={cx("mt-1", tone.text)}>
        {`${routine.quests.length > 1 ? `Quest ${qi + 1} of ${routine.quests.length}` : "Quest"}${quest.extra ? " · extra, outside the plan" : ""}`}
      </Text>
      <Heading level={2} className="mt-0.5 text-[1.6rem] leading-tight">
        {quest.title}
      </Heading>
      {quest.about && (
        <Text variant="muted" className="mt-1">
          {quest.about}
        </Text>
      )}

      {/* the steps as a stepper: numbers joined by a line; the open one is filled */}
      {quest.steps.length > 1 && (
        <div className="mt-4 flex flex-wrap items-center gap-y-1.5" role="group" aria-label="Steps">
          {quest.steps.map((s, i) => {
            const ok = done.has(stepKey(quest.id, i));
            const sel = i === step;
            return (
              <span key={i} className="flex min-w-0 items-center">
                {i > 0 && <span aria-hidden="true" className="mx-1 h-0.5 w-4 flex-none rounded bg-line" />}
                <Button
                  size="sm"
                  variant="ghost"
                  aria-current={sel ? "step" : undefined}
                  onClick={() => onStep(i)}
                  className={cx(
                    "max-w-full rounded-full! pl-1! whitespace-normal!",
                    sel ? "bg-sheet-2! font-bold! text-ink!" : "font-normal! text-gray!",
                  )}
                  iconAfter={
                    i === nowStep ? (
                      <span aria-label="now" className="size-2 flex-none animate-pulse rounded-full bg-hi" />
                    ) : undefined
                  }
                  icon={
                    <span
                      className={cx(
                        "grid size-6 flex-none place-items-center rounded-full text-[0.74rem] font-extrabold",
                        ok
                          ? "bg-green text-white"
                          : sel
                            ? "bg-accent text-on-accent"
                            : "border-2 border-line text-gray",
                      )}
                    >
                      {ok ? <IconCheck className="size-3" /> : i + 1}
                    </span>
                  }
                >
                  {s.title}
                </Button>
              </span>
            );
          })}
        </div>
      )}

      {/* the open step: a panel of its own inside the quest; keyed by the step, so a new step slides in */}
      <div key={step} className="mt-4 animate-card-in rounded-[18px] border border-line-2 bg-sheet-2/45 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Text as="span" variant="caption">
            {`Step ${step + 1} of ${quest.steps.length}${st.minutes !== null ? ` · ${st.minutes} min` : ""}`}
          </Text>
          {times && (
            <Text
              as="span"
              className="inline-flex items-center gap-1 text-[0.78rem] font-semibold text-gray tabular-nums"
            >
              <IconClock className="size-3.5" />
              {times}
            </Text>
          )}
          {isDone && <Pill tone="green">Done</Pill>}
          {nowStep === step && <Pill tone="hi">Now</Pill>}
          <span className="ml-auto flex flex-wrap gap-1">
            {nowStep !== null && nowStep !== step && (
              <Button variant="ghost" size="sm" iconAfter={<IconArrowRight />} onClick={() => onStep(nowStep)}>
                {`Now: ${quest.steps[nowStep].title}`}
              </Button>
            )}
            {nowQuest && nowElsewhere && nowElsewhere.step !== null && (
              <Button variant="ghost" size="sm" iconAfter={<IconArrowRight />} onClick={onNow}>
                {`Now: ${nowQuest.title} · ${nowQuest.steps[nowElsewhere.step]?.title ?? ""}`}
              </Button>
            )}
          </span>
        </div>
        <Heading level={3} className="mt-1 text-[1.2rem] leading-snug">
          {st.title}
        </Heading>

        <StepBody
          key={stepKey(quest.id, step)}
          st={st}
          date={date}
          quest={quest.id}
          step={step}
          questions={questions}
        />

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <Button
            variant={isDone ? "soft" : "primary"}
            icon={isDone ? <IconCheck /> : undefined}
            onClick={() => onToggle(step)}
          >
            {isDone ? "Done" : "Mark done"}
          </Button>
          {step < quest.steps.length - 1 && (
            <Button variant="ghost" iconAfter={<IconArrowRight />} onClick={() => onStep(step + 1)}>
              {`Next: ${quest.steps[step + 1].title}`}
            </Button>
          )}
          <Button variant="ghost" icon={<IconPencil />} className="ml-auto" onClick={() => onEdit(step)}>
            Edit this step
          </Button>
        </div>
      </div>
    </Card>
  );
}

/** A part of a step: a small labelled heading with an icon, so every part reads the same way. */
function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="mt-6">
      <div className="mb-2 flex items-center gap-1.5 text-gray [&>svg]:size-3.5">
        {icon}
        <Text as="span" variant="caption">
          {title}
        </Text>
      </div>
      {children}
    </div>
  );
}

/** One link of a step: one video (or page). A YouTube video plays inside the page in one player with all its parts
 *  marked (VideoClip): main parts yellow, optional ones pink; the parts are listed under it, and a click on one opens
 *  the player there. Anything else opens in a new tab (at its first part, for a YouTube link Orbit can't embed). */
function WatchLink({ link: l, open, onOpen }: { link: RoutineLink; open: boolean; onOpen: (show: boolean) => void }) {
  const video = youtubeId(l.url);
  const settings = useQuery("settings.all").data;
  const [goTo, setGoTo] = useState<{ part: number; key: number } | null>(null);
  const main = l.parts.filter((p) => !p.optional);
  const optional = l.parts.length - main.length;
  const mins = (ps: RoutinePart[]) => ps.reduce((s, p) => s + (p.to != null ? p.to - p.from : 0), 0) / 60;
  const summary = l.parts.length
    ? [
        l.parts.length === 1
          ? clipRange(l.parts[0].from, l.parts[0].to)
          : `${main.length} part${main.length === 1 ? "" : "s"}${mins(main) >= 1 ? ` · ${hoursMinutes(Math.round(mins(main)))}` : ""}`,
        optional > 0 &&
          `${optional} optional${mins(l.parts.filter((p) => p.optional)) >= 1 ? ` (${hoursMinutes(Math.round(mins(l.parts.filter((p) => p.optional))))})` : ""}`,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  const face = (
    <>
      <span className="mt-0.5 grid size-8 flex-none place-items-center rounded-full bg-accent text-on-accent">
        {open ? <IconPause className="size-3.5" /> : <IconPlay className="size-3.5" />}
      </span>
      <span className="min-w-0 text-left whitespace-normal">
        <span className="block font-bold text-ink">
          <Rich text={l.title} />
        </span>
        {summary && (
          <span className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-accent tabular-nums">
            <IconClock className="size-3.5" />
            <Rich text={summary} />
          </span>
        )}
        {l.note && (
          <span className="block text-sm font-normal text-gray">
            <Rich text={l.note} />
          </span>
        )}
      </span>
    </>
  );
  const frame = "rounded-[14px] border border-line bg-sheet";
  if (!video)
    return (
      <Link
        href={linkAt(l.url, l.parts[0]?.from)}
        variant="subtle"
        className={cx(frame, "flex items-start gap-3 px-3.5 py-2.5 no-underline! hover:border-accent")}
      >
        {face}
      </Link>
    );
  return (
    <div className={cx(frame, open ? "border-accent" : "hover:border-accent")}>
      <Button
        variant="ghost"
        onClick={() => {
          setGoTo(null);
          onOpen(!open);
        }}
        aria-expanded={open}
        className="w-full items-start! justify-start! gap-3! rounded-[14px]! px-3.5! py-2.5! font-normal! leading-normal!"
      >
        {face}
      </Button>
      {open && (
        <div className="px-3 pb-3">
          <VideoClip
            videoId={video}
            url={l.url}
            title={l.title}
            parts={l.parts}
            goTo={goTo}
            defaults={videoDefaults(settings)}
          />
        </div>
      )}
      {l.parts.length > 1 || l.parts.some((p) => p.note || p.optional) ? (
        <div className="grid gap-0.5 px-2 pb-2">
          {l.parts.map((p, i) => (
            <Button
              key={i}
              variant="ghost"
              size="sm"
              onClick={() => {
                setGoTo({ part: i, key: Date.now() });
                onOpen(true);
              }}
              className="h-auto! w-full items-start! justify-start! gap-2.5! rounded-[10px]! px-2! py-1.5! text-left! font-normal! leading-snug! whitespace-normal!"
              icon={
                <span
                  aria-hidden="true"
                  className={cx("mt-1.5 size-2 flex-none rounded-full", p.optional ? "bg-pink" : "bg-hi")}
                />
              }
            >
              <span className="min-w-0">
                <span className={cx("text-[0.85rem] font-bold tabular-nums", p.optional ? "text-pink" : "text-ink")}>
                  <Rich text={`${p.optional ? "Optional · " : ""}${clipRange(p.from, p.to)}`} />
                </span>
                {p.note && (
                  <span className="block text-[0.85rem] text-gray">
                    <Rich text={p.note} />
                  </span>
                )}
              </span>
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function StepBody({
  st,
  date,
  quest,
  step,
  questions,
}: {
  st: RoutineStep;
  date: IsoDate;
  quest: string;
  step: number;
  questions: Record<string, RoutineQuestionInfo>;
}) {
  const [playing, setPlaying] = useState<number | null>(null); // the video open in the page, one at a time
  return (
    <>
      <div className="mt-3 rounded-[14px] border-l-4 border-accent bg-sheet px-4 py-3">
        <Text variant="caption" className="mb-1 text-accent">
          How to tackle it
        </Text>
        <Rich block text={st.how} />
      </div>

      {st.links.length > 0 && (
        <Section icon={<IconPlay />} title="Watch or read">
          <div className="grid gap-2">
            {st.links.map((l, i) => (
              <WatchLink key={i} link={l} open={playing === i} onOpen={(show) => setPlaying(show ? i : null)} />
            ))}
          </div>
        </Section>
      )}

      {st.points.length > 0 && (
        <Section icon={<IconListNumbered />} title={st.prompt ? "Talking points" : "Key ideas"}>
          <ol className="grid gap-1.5">
            {st.points.map((p, i) => (
              <li key={i} className="flex gap-3 px-1 py-1">
                <span className="grid size-6 flex-none place-items-center rounded-full bg-hi text-[0.78rem] font-extrabold text-black">
                  {i + 1}
                </span>
                <span className="min-w-0 pt-0.5">
                  <Rich text={p} />
                </span>
              </li>
            ))}
          </ol>
        </Section>
      )}

      {st.checks.length > 0 && (
        <Section icon={<IconHelp />} title="Self-check: think, then flip">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2.5">
            {st.checks.map((c, i) => (
              <FlipCard key={i} q={c.q} a={c.a} />
            ))}
          </div>
        </Section>
      )}

      {st.questions.length > 0 && (
        <Questions ids={st.questions} questions={questions} date={date} quest={quest} step={step} />
      )}

      {st.prompt && (
        <Section icon={<IconSparkle />} title="Prompt for an AI chat">
          <div className="flex flex-wrap items-center gap-3">
            <CopyButton text={st.prompt} label="Copy the prompt" variant="primary" />
            <Text variant="hint">Paste it into any AI chat.</Text>
          </div>
        </Section>
      )}
    </>
  );
}

function Questions({
  ids,
  questions,
  date,
  quest,
  step,
}: {
  ids: string[];
  questions: Record<string, RoutineQuestionInfo>;
  date: IsoDate;
  quest: string;
  step: number;
}) {
  const qs = ids.map((id) => questions[id]).filter((q): q is RoutineQuestionInfo => !!q);
  const count = (r: string) => qs.filter((q) => !q.suspended && q.result === r).length;
  const left = qs.filter((q) => !q.suspended && !q.result).length;
  const own = qs.filter((q) => q.linked).length; // the day's own: a group on the day's practice page
  const other = qs.length - own; // mistakes due or extras: not on that page
  if (!qs.length) return null;
  return (
    <Section icon={<IconPencil />} title={`${qs.length} question${qs.length === 1 ? "" : "s"}`}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[14px] border border-line bg-sheet px-3.5 py-3">
        {/* plain numbers, not four more pills */}
        <span className="flex flex-wrap gap-x-4 gap-y-1">
          <Stat n={count("correct")} label="right" tone="text-green" />
          <Stat n={count("incorrect")} label="wrong" tone="text-red" />
          <Stat n={count("skipped")} label="skipped" tone="text-amber" />
          <Stat n={left} label="to go" tone="text-ink" />
        </span>
        <span className="ml-auto flex flex-wrap gap-2">
          {other > 0 && (
            <Button
              variant={own ? "soft" : "primary"}
              size="sm"
              iconAfter={<IconArrowRight />}
              href={`/practice/day?date=${date}&mistakes=due`}
            >
              Mistakes due
            </Button>
          )}
          {own > 0 && (
            <Button
              variant="primary"
              size="sm"
              iconAfter={<IconArrowRight />}
              href={routineGroupHref(date, quest, step)}
            >
              Practise these
            </Button>
          )}
        </span>
      </div>
      <Text variant="hint" className="mt-2">
        {other > 0
          ? `${other === qs.length ? "These are" : `${other} of these are`} mistakes due: practise ${other === 1 ? "it" : "them"} from **Mistakes due**. Counts are your answers since the day began.`
          : "Counts are your answers since the day began."}
      </Text>
    </Section>
  );
}

function Stat({ n, label, tone }: { n: number; label: string; tone: string }) {
  return (
    <span className="flex items-baseline gap-1">
      <span
        className={cx("font-display text-[1.25rem] leading-none font-bold tabular-nums", n === 0 ? "text-gray" : tone)}
      >
        {n}
      </span>
      <Text as="span" className="text-[0.85rem] text-gray">
        {label}
      </Text>
    </span>
  );
}

/** The quest tabs in one row that never wraps: it scrolls sideways (trackpad, touch, Shift+wheel), with ‹ › buttons
 *  while there is more on that side. The open quest (`selected`, a child's `data-quest`) is scrolled into view. */
function QuestCarousel({ selected, children }: { selected: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const update = () =>
      setEdge({ start: el.scrollLeft <= 1, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 });
    update();
    const watch = new ResizeObserver(update);
    watch.observe(el);
    el.addEventListener("scroll", update, { passive: true });
    return () => {
      watch.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, []);

  // bring the open quest into view (only sideways: the page itself doesn't move)
  useEffect(() => {
    const el = row.current;
    const card = el?.querySelector<HTMLElement>(`[data-quest="${CSS.escape(selected)}"]`);
    if (!el || !card) return;
    const left = card.offsetLeft; // the row is `relative`, so this is from its own left edge
    if (left < el.scrollLeft) el.scrollTo({ left: left - 4, behavior: "smooth" });
    else if (left + card.offsetWidth > el.scrollLeft + el.clientWidth)
      el.scrollTo({ left: left + card.offsetWidth - el.clientWidth + 4, behavior: "smooth" });
  }, [selected]);

  const page = (dir: 1 | -1) =>
    row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.8, behavior: "smooth" });
  const overflows = !(edge.start && edge.end);

  return (
    <div className="flex items-center gap-1.5">
      {overflows && (
        <IconButton label="Earlier quests" size="sm" disabled={edge.start} onClick={() => page(-1)}>
          <IconChevronLeft />
        </IconButton>
      )}
      <div
        ref={row}
        className="relative flex min-w-0 flex-1 snap-x snap-proximity gap-2 overflow-x-auto px-1 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
      {overflows && (
        <IconButton label="Later quests" size="sm" disabled={edge.end} onClick={() => page(1)}>
          <IconChevronRight />
        </IconButton>
      )}
    </div>
  );
}
