"use client";
// Today's "Left over" tab: full-width rooftop layout with a glowing MoonSeat counter + wooden-footed summary shelf
// on the right, and warm textbook-styled past-day cards on the left. Ticking saves with Undo.

import { useState } from "react";
import { KIND_LABEL } from "@/components/dashboard/kit";
import { IconArrowRight, IconCheck } from "@/components/icons";
import { MoonSeat, useGround } from "@/components/rooftop";
import { Button, Checkbox, Code, Heading, Loading, Pill, Rich, Text, useToast } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { useMutation, useQuery } from "@/lib/db/client";
import { formatLong, type IsoDate } from "@/lib/dates";
import { previewText } from "@/lib/manage";
import type { PendingDay } from "@/lib/planner";

const TASKS_SHOWN = 6;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function StatRow({ label, value, dot }: { label: string; value: number; dot: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-[10px] bg-sheet-2/65 px-3 py-2">
      <div className="flex items-center gap-2">
        <span className={cx("size-2.5 shrink-0 rounded-full", dot)} aria-hidden="true" />
        <span className="text-sm font-medium text-ink">{label}</span>
      </div>
      <span className="font-display text-lg leading-none font-semibold text-ink tabular-nums">{value}</span>
    </div>
  );
}

function SubtleNotebookLines() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 180 70"
      className="pointer-events-none absolute top-0 right-0 h-[70px] w-[180px] fill-none stroke-ink/10"
    >
      <circle cx="148" cy="18" r="34" />
      <circle cx="148" cy="18" r="52" strokeDasharray="2 6" />
      <circle cx="118" cy="36" r="2" className="fill-glow/60 stroke-none" />
      <path d="M138 22l5 5 11-11" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PendingList({ today }: { today: IsoDate }) {
  const groundRef = useGround();
  const { data } = useQuery("planner.pending", { today });

  if (data === undefined) return <Loading label="Loading left-over work…" />;

  if (!data || data.days.length === 0) {
    return (
      <>
        <div className="grid gap-6 pt-5 min-[980px]:grid-cols-[minmax(0,1fr)_280px] min-[980px]:items-center">
          <div className="relative overflow-hidden rounded-[20px] bg-sheet/92 px-8 py-9 text-ink shadow-[0_6px_0_var(--wood-dark),inset_0_0_0_1px_color-mix(in_srgb,var(--ink)_12%,transparent)]">
            <SubtleNotebookLines />
            <div className="relative grid justify-items-start gap-3">
              <span className="grid size-12 place-items-center rounded-[14px] bg-green-soft text-green">
                <IconCheck className="size-6" />
              </span>
              <Heading
                level={1}
                className="font-display text-[36px]! leading-[1.15]! text-ink! max-[900px]:text-[26px]!"
              >
                Nothing left over
              </Heading>
              <Text className="max-w-[46ch] text-gray!">Every past day is finished. Nice work keeping up.</Text>
            </div>
          </div>
          <div className="hidden place-items-center min-[980px]:grid">
            <MoonSeat className="grid size-[168px] place-items-center text-center">
              <div className="relative z-10 grid gap-0.5 text-book-ink">
                <span className="font-display text-[44px] leading-none font-semibold tabular-nums">0</span>
                <span className="text-sm font-medium">left over</span>
              </div>
            </MoonSeat>
          </div>
        </div>
        <div ref={groundRef} />
        <div aria-hidden="true" style={{ height: "var(--land)" }} />
      </>
    );
  }

  const totalTasks = data.days.reduce((sum, d) => sum + d.tasks.length, 0);
  const totalQuestions = data.days.reduce((sum, d) => sum + d.questions.length, 0);
  const totalLeft = totalTasks + totalQuestions;

  return (
    <>
      <div className="grid gap-6 pt-3 min-[1020px]:grid-cols-[minmax(0,1fr)_280px] min-[1020px]:items-start min-[1020px]:gap-8">
        <div className="order-2 grid min-w-0 gap-5 min-[1020px]:order-1">
          <div className="grid gap-1">
            <Heading
              level={1}
              className="font-display text-[40px]! leading-[46px]! text-on-sky! max-[900px]:text-[28px]! max-[900px]:leading-[1.15]!"
            >
              Left over from past days
            </Heading>
            <Text className="text-on-sky-2!">
              {"Work stays on its own day. Tick tasks here, or practise that day's items to clear them."}
            </Text>
          </div>

          <div className="grid gap-4">
            {data.days.map((day) => (
              <PendingDaySection key={day.id} day={day} />
            ))}
          </div>
        </div>

        {/* Right rooftop column: glowing moon counter + wooden-footed summary shelf */}
        <aside className="order-1 grid gap-5 min-[1020px]:sticky min-[1020px]:top-8 min-[1020px]:order-2">
          <div className="hidden place-items-center py-2 min-[1020px]:grid">
            <MoonSeat className="grid size-[164px] place-items-center text-center">
              <div className="relative z-10 grid gap-0.5 text-book-ink">
                <span className="font-display text-[48px] leading-none font-semibold tabular-nums">{totalLeft}</span>
                <span className="text-sm font-medium">{totalLeft === 1 ? "item left" : "items left"}</span>
              </div>
            </MoonSeat>
          </div>

          <div className="grid gap-3 rounded-[18px] bg-sheet/92 p-4 text-ink shadow-[0_6px_0_var(--wood-dark),inset_0_0_0_1px_color-mix(in_srgb,var(--ink)_12%,transparent)]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-base font-semibold text-ink">Catch-up</span>
              <Pill tone="accent">{plural(data.days.length, "day")}</Pill>
            </div>
            <div className="grid gap-1.5">
              <StatRow label="Past days" value={data.days.length} dot="bg-accent" />
              <StatRow label="Tasks left" value={totalTasks} dot="bg-amber" />
              <StatRow label="Questions left" value={totalQuestions} dot="bg-blue" />
            </div>
            <Text variant="small" className="text-gray!">
              Ticking a task saves immediately with an Undo toast.
            </Text>
          </div>
        </aside>
      </div>

      <div ref={groundRef} />
      <div aria-hidden="true" style={{ height: "var(--land)" }} />
    </>
  );
}

function PendingDaySection({ day }: { day: PendingDay }) {
  const toast = useToast();
  const { run: tickTask } = useMutation("plan.tickTask");
  const [showAll, setShowAll] = useState(false);

  const visibleTasks = showAll ? day.tasks : day.tasks.slice(0, TASKS_SHOWN);
  const hiddenTasks = day.tasks.length - visibleTasks.length;

  const tick = async (task: { id: string; body: string }) => {
    const result = await tickTask({ taskId: task.id, done: true });
    if (result === undefined) return;
    toast(`Ticked **${task.body}**.`, "success", {
      label: "Undo",
      onClick: () => void tickTask({ taskId: task.id, done: false }),
    });
  };

  return (
    <section className="relative overflow-hidden rounded-[18px] bg-sheet/92 text-ink shadow-[0_6px_0_var(--wood-dark),inset_0_0_0_1px_color-mix(in_srgb,var(--ink)_12%,transparent)]">
      <span aria-hidden="true" className="block h-1.5 w-full bg-accent" />
      <SubtleNotebookLines />
      <div className="relative grid gap-3.5 px-5 py-4 max-[640px]:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid min-w-0 gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Heading level={2} className="font-display text-lg! leading-tight! font-semibold text-ink!">
                {formatLong(day.on_date)}
              </Heading>
              <Pill tone="neutral">{KIND_LABEL[day.kind]}</Pill>
              {day.tasks.length > 0 && <Pill tone="amber">{plural(day.tasks.length, "task")}</Pill>}
              {day.questions.length > 0 && <Pill tone="blue">{plural(day.questions.length, "question")}</Pill>}
            </div>
            {day.title && (
              <Text as="span" className="text-sm text-gray!">
                {day.title}
              </Text>
            )}
          </div>

          {day.questions.length > 0 && (
            <Button
              variant="primary"
              size="sm"
              iconAfter={<IconArrowRight />}
              className="min-h-9! rounded-[10px]! font-semibold!"
              href={`/practice/day?date=${day.on_date}`}
            >
              Practise these items
            </Button>
          )}
        </div>

        {day.tasks.length > 0 && (
          <div className="grid gap-1 rounded-[12px] bg-sheet-2/60 px-3.5 py-2">
            {visibleTasks.map((task) => (
              <div key={task.id} className="text-ink">
                <Checkbox
                  variant="task"
                  checked={false}
                  burst={14}
                  onChange={() => void tick(task)}
                  label={task.body}
                />
              </div>
            ))}
            {hiddenTasks > 0 && (
              <div className="pt-1 pb-0.5">
                <Button variant="soft" size="sm" onClick={() => setShowAll(true)}>
                  {`See all ${day.tasks.length} left`}
                </Button>
              </div>
            )}
          </div>
        )}

        {day.questions.length > 0 && (
          <div className={cx("grid gap-2", day.questions.length > 1 && "min-[1200px]:grid-cols-2")}>
            {day.questions.map((question) => (
              <div
                key={question.id}
                className="flex min-w-0 flex-col gap-1 rounded-[12px] bg-sheet-2/55 px-3.5 py-2.5 transition-colors hover:bg-sheet-2"
              >
                <div className="text-[14.5px] leading-snug break-words text-ink">
                  {question.stem ? (
                    <Rich text={previewText(question.stem, 140)} />
                  ) : (
                    <span className="text-gray">No longer in your question pack</span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray">
                  {question.topic && <Pill tone="neutral">{question.topic}</Pill>}
                  <span className="shrink-0 font-mono text-xs text-gray">
                    <Code>{question.id}</Code>
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
