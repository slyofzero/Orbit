"use client";
// The Planner's "Mistake log" tab (docs/PLANS.md §2b): one card per plan day whose questions are still wrong. First the
// highlighted "To tackle today" panel (days with mistakes due today or earlier, and one sitting for all of those), then
// today's own mistakes, then a separator and the other days, the soonest revisit first (days that are Off come last).
// A card shows when its mistakes come back, changes that date, practises them and opens to list them. A question on
// several days is on each of their cards, with the one date it has.

import { KIND_LABEL } from "@/components/dashboard/kit";
import { Pop } from "@/components/planner/Pop";
import {
  Button,
  Card,
  Code,
  DateTile,
  Disclosure,
  Divider,
  Dropdown,
  Heading,
  Loading,
  Pill,
  Text,
  useToast,
  type PillTone,
} from "@/components/ui";
import { useMutation, useQuery } from "@/lib/db/client";
import { WEEKDAYS_SHORT, formatLong, formatShort, parseIso, weekday, type IsoDate } from "@/lib/dates";
import { previewText } from "@/lib/manage";
import {
  REVISIT_OFF,
  mistakeSections,
  revisitOptions,
  revisitSplit,
  revisitState,
  type MistakeDay,
} from "@/lib/mistakes";

const HELP =
  "The date these questions are due again. A question leaves the log once you get it right. If a question is on several days, its date changes on all of them. Revisiting doesn't change a day's progress or your streak.";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "Overdue since 27 Nov" · "Due today" · "Back on 10 Dec" · "Off" */
function revisitPill(on: IsoDate | null, today: IsoDate): { tone: PillTone; text: string } {
  const state = revisitState(on, today);
  if (on === null || state === "off") return { tone: "neutral", text: "Off" };
  if (state === "overdue") return { tone: "red", text: `Overdue since ${formatShort(on)}` };
  if (state === "today") return { tone: "amber", text: "Due today" };
  return { tone: "blue", text: `Back on ${formatShort(on)}` };
}

export function MistakeList({ today }: { today: IsoDate }) {
  const { data } = useQuery("mistakes.log");
  const { data: due } = useQuery("mistakes.due", { today });
  if (data === undefined || due === undefined) return <Loading label="Loading your mistakes…" />;
  if (data.days.length === 0)
    return (
      <Pop i={0}>
        <Card>
          <Text variant="muted">
            No mistakes to fix. A question you get wrong on a day's practice page shows up here until you get it right.
          </Text>
        </Card>
      </Pop>
    );
  const { due: dueDays, own, rest } = mistakeSections(data.days, today);
  // the card in use sits above the next ones, so its open Revisit list isn't covered by them
  const cards = (days: MistakeDay[], from: number) =>
    days.map((d, i) => (
      <Pop key={d.day_id} i={from + i} className="relative focus-within:z-10">
        <MistakeCard day={d} today={today} />
      </Pop>
    ));
  return (
    <div className="grid gap-3">
      <Pop i={0}>
        <Text variant="small">
          {`${plural(data.total, "question")} still wrong, from ${plural(data.days.length, "day")}. ${due ? `**${due}** due now.` : "None due yet."}`}
        </Text>
      </Pop>
      {dueDays.length > 0 && (
        <Pop i={1} className="relative focus-within:z-10">
          <Card
            special
            title="To tackle today"
            subtitle="Mistakes from earlier days whose Revisit date is today or already over."
            actions={
              due > 0 && (
                <Button variant="special" size="sm" href={`/practice/day?date=${today}&mistakes=due`}>
                  {`Practise ${due} due now`}
                </Button>
              )
            }
          >
            <div className="grid gap-3">{cards(dueDays, 2)}</div>
          </Card>
        </Pop>
      )}
      {own.length > 0 && (
        <>
          <Pop i={dueDays.length + 2} className="mt-3">
            <Heading level={2}>Today's mistakes</Heading>
          </Pop>
          {cards(own, dueDays.length + 2)}
        </>
      )}
      {dueDays.length + own.length > 0 && rest.length > 0 && <Divider label="Other days" />}
      {cards(rest, dueDays.length + own.length + 2)}
    </div>
  );
}

function MistakeCard({ day, today }: { day: MistakeDay; today: IsoDate }) {
  const toast = useToast();
  const { run: setRevisit } = useMutation("mistakes.revisit");
  const wrong = day.questions.length;
  const same = day.revisits.length === 1 ? day.revisits[0] : null; // null: they come back on different dates
  const pill = revisitPill(day.revisits[0].on, today);

  const choose = async (v: string) => {
    const on = v === REVISIT_OFF ? null : v;
    if (!(await setRevisit({ dayId: day.day_id, on }))) return; // the hook already showed the error
    // the card moves to its new place in the list, so say where it went
    const from = `Mistakes from **${formatShort(day.on_date)}**`;
    toast(on ? `${from} come back on **${formatShort(on)}**.` : `${from} won't come back.`, "success");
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
            {`${formatLong(day.on_date)} · ${wrong} still wrong`}
          </Text>
        </div>
        <Pill tone={pill.tone}>{pill.text}</Pill>
      </div>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div className="w-[260px] max-w-full">
          <Dropdown
            label="Revisit"
            help={HELP}
            size="sm"
            options={revisitOptions(day.on_date, today, same?.on ?? null)}
            value={same ? (same.on ?? REVISIT_OFF) : null}
            placeholder="Different dates"
            hint={same ? undefined : revisitSplit(day.revisits)}
            onChange={(v) => void choose(v)}
          />
        </div>
        <Button variant="soft" size="sm" href={`/practice/day?date=${day.on_date}&mistakes=1`}>
          Practise mistakes
        </Button>
      </div>

      <Disclosure
        className="mt-3"
        title={`Show ${plural(wrong, "question")}`}
        bodyClassName="grid gap-1.5 px-3.5 pt-1 pb-3.5"
      >
        {day.questions.map((q) => (
          <div key={q.id} className="flex min-w-0 items-baseline gap-2">
            <Code>{q.id}</Code>
            <Text as="span" variant="small" className="min-w-0 flex-1 truncate">
              {`${q.topic ? `${q.topic}: ` : ""}${previewText(q.stem, 110)}`}
            </Text>
            {!same && (
              <Text as="span" variant="hint" className="whitespace-nowrap">
                {q.revisit_on ? formatShort(q.revisit_on) : "Off"}
              </Text>
            )}
          </div>
        ))}
      </Disclosure>
    </Card>
  );
}
