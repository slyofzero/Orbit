"use client";
// The Planner's "Pending" tab (docs/PLANS.md §5): what is still undone on each past day. Unfinished work stays on
// its own day (nothing is carried over), so this is where it is caught up. Each day is a card with its undone tasks
// (ticking one saves it and takes it off the list, with Undo) and its undone linked questions ("Practise these
// questions" opens that day's practice page; answering ticks them on that day). Exam days never count.
// First comes one card with the mistakes whose Revisit date is over and that are still wrong (docs/PLANS.md §2b).

import { KIND_LABEL, KIND_PILL } from "@/components/dashboard/kit";
import { Pop } from "@/components/planner/Pop";
import { Button, Card, Checkbox, Code, DateTile, Loading, Pill, Text, useToast } from "@/components/ui";
import { useMutation, useQuery } from "@/lib/db/client";
import { WEEKDAYS_SHORT, formatLong, formatShort, parseIso, weekday, type IsoDate } from "@/lib/dates";
import { previewText } from "@/lib/manage";
import type { OverdueMistakes } from "@/lib/mistakes";
import type { PendingDay } from "@/lib/planner";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function PendingList({ today }: { today: IsoDate }) {
  const { data } = useQuery("planner.pending", { today });
  const { data: mistakes } = useQuery("mistakes.overdue", { today });
  if (data === undefined || mistakes === undefined) return <Loading label="Loading pending work…" />;
  if (!data || data.days.length + mistakes.length === 0)
    return (
      <Pop i={0}>
        <Card>
          <Text variant="muted">Nothing pending. Every past day is done, and no mistakes are waiting.</Text>
        </Card>
      </Pop>
    );
  return (
    <div className="grid gap-3">
      {mistakes.length > 0 && (
        <Pop i={0}>
          <MistakesCard groups={mistakes} today={today} />
        </Pop>
      )}
      {data.days.length > 0 && (
        <Pop i={1}>
          <Text variant="small">
            {`${plural(data.tasks, "task")} and ${plural(data.questions, "question")} left on ${plural(data.days.length, "past day")}. They stay on their own day: tick them here, or practise a day's questions to clear them.`}
          </Text>
        </Pop>
      )}
      {data.days.map((d, i) => (
        <Pop key={d.id} i={i + 2}>
          <PendingCard day={d} />
        </Pop>
      ))}
    </div>
  );
}

/** Mistakes whose Revisit date is over, one line per day they are from, practised together in one sitting. */
function MistakesCard({ groups, today }: { groups: OverdueMistakes[]; today: IsoDate }) {
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Text as="span" className="font-bold">
          Mistakes to revisit
        </Text>
        <Pill tone="red">{`${groups.reduce((n, g) => n + g.wrong, 0)} pending`}</Pill>
      </div>
      <div className="mt-2 grid gap-1">
        {groups.map((g) => (
          <Text key={g.day_id} variant="small">
            {`**${g.wrong}** from ${formatLong(g.on_date)}, due ${formatShort(g.revisit_on)}`}
          </Text>
        ))}
      </div>
      <Text variant="hint" className="mt-2">
        A question leaves this list once you get it right. To do them later, pick a new Revisit date in that day's
        Mistake log.
      </Text>
      <Button variant="special" size="sm" className="mt-3" href={`/practice/day?date=${today}&mistakes=overdue`}>
        Practise mistakes
      </Button>
    </Card>
  );
}

function PendingCard({ day }: { day: PendingDay }) {
  const toast = useToast();
  const { run: tickTask } = useMutation("plan.tickTask");
  const left = day.tasks.length + day.questions.length;

  const tick = async (t: { id: number; body: string }) => {
    const r = await tickTask({ taskId: t.id, done: true });
    if (r === undefined) return; // the hook already showed the error
    toast(`Ticked **${t.body}**.`, "success", {
      label: "Undo",
      onClick: () => void tickTask({ taskId: t.id, done: false }),
    });
  };

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3">
        <DateTile big={String(parseIso(day.on_date).d)} small={WEEKDAYS_SHORT[weekday(day.on_date)]} size="sm" />
        <div className="grid min-w-0 flex-1 gap-0.5">
          <Text as="span" className="font-bold">
            {day.title ?? KIND_LABEL[day.kind]}
          </Text>
          <Text as="span" variant="hint">
            {formatLong(day.on_date)}
          </Text>
        </div>
        <Pill tone={KIND_PILL[day.kind]}>{KIND_LABEL[day.kind]}</Pill>
        <Pill tone="red">{`${left} pending`}</Pill>
      </div>

      {day.tasks.length > 0 && (
        <div className="mt-3">
          {day.tasks.map((t) => (
            <Checkbox
              key={t.id}
              variant="task"
              checked={false}
              burst={14}
              onChange={() => void tick(t)}
              label={t.body}
            />
          ))}
        </div>
      )}

      {day.questions.length > 0 && (
        <div className="mt-3 grid gap-2">
          <Text className="font-bold">{plural(day.questions.length, "question") + " not answered"}</Text>
          <div className="grid gap-1.5">
            {day.questions.slice(0, 5).map((q) => (
              <div key={q.id} className="flex min-w-0 items-baseline gap-2">
                <Code>{q.id}</Code>
                <Text as="span" variant="small" className="min-w-0 truncate">
                  {q.stem
                    ? `${q.topic ? `${q.topic}: ` : ""}${previewText(q.stem, 110)}`
                    : "No longer in your question bank"}
                </Text>
              </div>
            ))}
            {day.questions.length > 5 && <Text variant="hint">{`and ${day.questions.length - 5} more`}</Text>}
          </div>
          <div>
            <Button variant="special" size="sm" href={`/practice/day?date=${day.on_date}`}>
              Practise these questions
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
