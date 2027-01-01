"use client";
// Today's "Left over" tab: past days with unfinished tasks or linked questions, laid straight on the sky
// with thin dividing lines (no cards). Ticking saves with Undo; practising opens that day's questions.

import { useState } from "react";
import { KIND_LABEL } from "@/components/dashboard/kit";
import { useGround } from "@/components/rooftop";
import { Button, Checkbox, Code, Heading, Loading, Text, useToast } from "@/components/ui";
import { useMutation, useQuery } from "@/lib/db/client";
import { formatLong, type IsoDate } from "@/lib/dates";
import { previewText } from "@/lib/manage";
import type { PendingDay } from "@/lib/planner";

const TASKS_SHOWN = 6;

export function PendingList({ today }: { today: IsoDate }) {
  const groundRef = useGround();
  const { data } = useQuery("planner.pending", { today });

  if (data === undefined) return <Loading label="Loading left-over work…" />;

  if (!data || data.days.length === 0) {
    return (
      <div className="grid gap-1">
        <Heading
          level={1}
          className="mt-3.5 text-[40px]! leading-[46px]! text-on-sky! max-[900px]:text-[28px]! max-[900px]:leading-[1.15]!"
        >
          Nothing left over
        </Heading>
        <Text className="text-on-sky-2!">Every past day is done.</Text>
        <div ref={groundRef} />
        <div aria-hidden="true" style={{ height: "var(--land)" }} />
      </div>
    );
  }

  return (
    <div className="grid gap-2">
      <div className="grid gap-1">
        <Heading
          level={1}
          className="mt-3.5 text-[40px]! leading-[46px]! text-on-sky! max-[900px]:text-[28px]! max-[900px]:leading-[1.15]!"
        >
          Left over from past days
        </Heading>
        <Text className="text-on-sky-2!">
          {"Work stays on its own day. Tick it here, or practise that day's items to clear them."}
        </Text>
      </div>

      <div className="grid">
        {data.days.map((day) => (
          <PendingDaySection key={day.id} day={day} />
        ))}
      </div>

      <div ref={groundRef} />
      <div aria-hidden="true" style={{ height: "var(--land)" }} />
    </div>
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
    <section className="grid gap-1.5 border-t border-on-sky/45 pt-3.5 pb-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <Heading level={2} className="text-base! text-on-sky!">
          {formatLong(day.on_date)}
        </Heading>
        {(day.title || day.kind) && (
          <Text as="span" className="text-sm text-on-sky-2!">
            {day.title ? `${day.title} · ${KIND_LABEL[day.kind]}` : KIND_LABEL[day.kind]}
          </Text>
        )}
      </div>

      {day.tasks.length > 0 && (
        <div className="grid">
          {visibleTasks.map((task) => (
            <div key={task.id} className="text-on-sky [&_*]:text-on-sky!">
              <Checkbox variant="task" checked={false} burst={14} onChange={() => void tick(task)} label={task.body} />
            </div>
          ))}
          {hiddenTasks > 0 && (
            <div className="pt-1">
              <Button
                variant="soft"
                size="sm"
                className="bg-on-sky/12! text-on-sky! hover:bg-on-sky/20!"
                onClick={() => setShowAll(true)}
              >
                {`See all ${day.tasks.length} left`}
              </Button>
            </div>
          )}
        </div>
      )}

      {day.questions.length > 0 && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2 pt-1">
          <div className="grid">
            {day.questions.map((question) => (
              <div key={question.id} className="flex min-w-0 items-baseline gap-2.5 border-t border-on-sky/30 py-2">
                <span className="shrink-0">
                  <Code>{question.id}</Code>
                </span>
                <Text as="span" className="min-w-0 text-sm text-on-sky! break-words">
                  {question.stem
                    ? `${question.topic ? `${question.topic}: ` : ""}${previewText(question.stem, 120)}`
                    : "No longer in your question pack"}
                </Text>
              </div>
            ))}
          </div>
          <div className="pt-1">
            <Button variant="primary" size="sm" href={`/practice/day?date=${day.on_date}`}>
              Practise these items
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
