"use client";
// Today's "Mistakes" tab: each plan day's questions still wrong and when they come back,
// laid straight on the sky with thin dividing lines (no cards).

import { KIND_LABEL } from "@/components/dashboard/kit";
import { useGround } from "@/components/rooftop";
import { Button, Code, Dropdown, Heading, Loading, Pill, Text, useToast, type PillTone } from "@/components/ui";
import { useMutation, useQuery } from "@/lib/db/client";
import { formatLong, formatShort, type IsoDate } from "@/lib/dates";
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

function dayStatusText(questions: MistakeDay["questions"]): string {
  const skipped = questions.filter((q) => q.skipped === 1).length;
  const wrong = questions.length - skipped;
  if (skipped === 0) return `${wrong} still wrong`;
  if (wrong === 0) return `${skipped} skipped`;
  return `${wrong} wrong, ${skipped} skipped`;
}

function revisitPill(on: IsoDate | null, today: IsoDate): { tone: PillTone; text: string } {
  const state = revisitState(on, today);
  if (on === null || state === "off") return { tone: "neutral", text: "Off" };
  if (state === "overdue") return { tone: "red", text: `Overdue since ${formatShort(on)}` };
  if (state === "today") return { tone: "amber", text: "Due today" };
  return { tone: "blue", text: `Back on ${formatShort(on)}` };
}

export function MistakeList({ today }: { today: IsoDate }) {
  const groundRef = useGround();
  const { data } = useQuery("mistakes.log");
  const { data: due } = useQuery("mistakes.due", { today });

  if (data === undefined || due === undefined) return <Loading label="Loading your mistakes…" />;

  if (data.days.length === 0) {
    return (
      <div className="grid gap-1">
        <Heading
          level={1}
          className="mt-3.5 text-[40px]! leading-[46px]! text-on-sky! max-[900px]:text-[28px]! max-[900px]:leading-[1.15]!"
        >
          No mistakes or skipped items
        </Heading>
        <Text className="text-on-sky-2!">An item you get wrong or skip shows up here until you get it right.</Text>
        <div ref={groundRef} />
        <div aria-hidden="true" style={{ height: "var(--land)" }} />
      </div>
    );
  }

  const { due: dueDays, own, rest } = mistakeSections(data.days, today);

  return (
    <div className="grid gap-3">
      <div className="grid gap-1">
        <Heading
          level={1}
          className="mt-3.5 text-[40px]! leading-[46px]! text-on-sky! max-[900px]:text-[28px]! max-[900px]:leading-[1.15]!"
        >
          {`${plural(data.total, "item")} to revisit`}
        </Heading>
        <Text className="text-on-sky-2!">
          {`${due > 0 ? `${due} due today.` : "None due yet."} Wrong and skipped items stay here until you get them right.`}
        </Text>
      </div>

      {due > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            size="sm"
            className="min-h-[44px]!"
            href={`/practice/day?date=${today}&mistakes=due`}
          >
            Practise them now
          </Button>
        </div>
      )}

      <div className="grid">
        {dueDays.length > 0 && (
          <div className="grid">
            <Heading level={2} className="pt-2 pb-1 text-lg text-on-sky!">
              To tackle today
            </Heading>
            {dueDays.map((day) => (
              <MistakeDaySection key={day.day_id} day={day} today={today} />
            ))}
          </div>
        )}

        {own.length > 0 && (
          <div className="grid pt-2">
            <Heading level={2} className="pt-2 pb-1 text-lg text-on-sky!">
              Today&apos;s mistakes &amp; skipped
            </Heading>
            {own.map((day) => (
              <MistakeDaySection key={day.day_id} day={day} today={today} />
            ))}
          </div>
        )}

        {rest.length > 0 && (
          <div className="grid pt-2">
            {dueDays.length + own.length > 0 && (
              <Heading level={2} className="pt-2 pb-1 text-lg text-on-sky-2!">
                Other days
              </Heading>
            )}
            {rest.map((day) => (
              <MistakeDaySection key={day.day_id} day={day} today={today} />
            ))}
          </div>
        )}
      </div>

      <div ref={groundRef} />
      <div aria-hidden="true" style={{ height: "var(--land)" }} />
    </div>
  );
}

function MistakeDaySection({ day, today }: { day: MistakeDay; today: IsoDate }) {
  const toast = useToast();
  const { run: setRevisit } = useMutation("mistakes.revisit");
  const same = day.revisits.length === 1 ? day.revisits[0] : null;
  const pill = revisitPill(day.revisits[0].on, today);

  const choose = async (value: string) => {
    const on = value === REVISIT_OFF ? null : value;
    if (!(await setRevisit({ dayId: day.day_id, on }))) return;
    const from = `Mistakes from **${formatShort(day.on_date)}**`;
    toast(on ? `${from} come back on **${formatShort(on)}**.` : `${from} won't come back.`, "success");
  };

  return (
    <section className="grid gap-3 border-t border-on-sky/45 py-3.5 focus-within:relative focus-within:z-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid min-w-0 gap-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <Heading level={3} className="text-base! text-on-sky!">
              {formatLong(day.on_date)}
            </Heading>
            <Pill tone={pill.tone}>{pill.text}</Pill>
          </div>
          <Text as="span" className="text-sm text-on-sky-2!">
            {`${day.title ?? KIND_LABEL[day.kind]} · ${dayStatusText(day.questions)}`}
          </Text>
        </div>

        <div className="flex flex-wrap items-start gap-3">
          <div className="w-[250px] max-w-full [&>div]:grid-cols-[auto_minmax(0,1fr)] [&>div]:items-center [&>div]:gap-x-2.5 [&>div>:nth-child(3)]:col-span-2">
            <Dropdown
              label="Come back"
              help={HELP}
              size="sm"
              options={revisitOptions(day.on_date, today, same?.on ?? null)}
              value={same ? (same.on ?? REVISIT_OFF) : null}
              placeholder="Different dates"
              hint={same ? undefined : revisitSplit(day.revisits)}
              onChange={(value) => void choose(value)}
            />
          </div>
          <Button
            variant="soft"
            size="sm"
            className="bg-on-sky/12! text-on-sky! hover:bg-on-sky/20!"
            href={`/practice/day?date=${day.on_date}&mistakes=1`}
          >
            Practise these
          </Button>
        </div>
      </div>

      <div className="grid">
        {day.questions.map((question) => (
          <div key={question.id} className="flex min-w-0 items-start gap-3 border-t border-on-sky/30 py-2.5">
            <span
              className={`mt-1.5 size-2.5 shrink-0 rounded-full ${question.skipped === 1 ? "bg-amber" : "bg-brick"}`}
              aria-hidden="true"
            />
            <div className="grid min-w-0 flex-1 gap-0.5">
              <Text as="div" className="text-base leading-snug font-semibold text-on-sky! break-words">
                {previewText(question.stem, 140)}
              </Text>
              <div className="flex flex-wrap items-center gap-2 text-sm text-on-sky-2">
                <span className="shrink-0 font-mono text-sm text-on-sky">
                  <Code>{question.id}</Code>
                </span>
                {question.skipped === 1 && <Pill tone="amber">Skipped</Pill>}
                {question.topic && <span>{question.topic}</span>}
                {!same && <span>{question.revisit_on ? `Back ${formatShort(question.revisit_on)}` : "Off"}</span>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
