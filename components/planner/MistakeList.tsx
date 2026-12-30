"use client";
// Today's "Mistakes" tab: full-width rooftop layout with a glowing MoonSeat counter + wooden-footed summary shelf
// on the right, and warm textbook-styled day cards with urgency accents and a responsive question grid on the left.

import { KIND_LABEL } from "@/components/dashboard/kit";
import { IconArrowRight, IconCheck, IconClock, IconX } from "@/components/icons";
import { MoonSeat, useGround } from "@/components/rooftop";
import { Button, Code, Dropdown, Heading, Loading, Pill, Rich, Text, useToast, type PillTone } from "@/components/ui";
import { cx } from "@/components/utils/cx";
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

function dayCounts(questions: MistakeDay["questions"]) {
  const skipped = questions.filter((q) => q.skipped === 1).length;
  return { skipped, wrong: questions.length - skipped };
}

function dayStatusText(questions: MistakeDay["questions"]): string {
  const { skipped, wrong } = dayCounts(questions);
  if (skipped === 0) return `${wrong} still wrong`;
  if (wrong === 0) return `${skipped} skipped`;
  return `${wrong} wrong · ${skipped} skipped`;
}

function revisitPill(on: IsoDate | null, today: IsoDate): { tone: PillTone; text: string; rail: string } {
  const state = revisitState(on, today);
  if (on === null || state === "off") return { tone: "neutral", text: "Off", rail: "bg-line" };
  if (state === "overdue") return { tone: "red", text: `Overdue since ${formatShort(on)}`, rail: "bg-red" };
  if (state === "today") return { tone: "amber", text: "Due today", rail: "bg-amber" };
  return { tone: "blue", text: `Back on ${formatShort(on)}`, rail: "bg-blue" };
}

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

function SectionHeading({ title, count, muted }: { title: string; count: number; muted?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 pt-2">
      <Heading level={2} className={cx("font-display text-xl!", muted ? "text-on-sky-2!" : "text-on-sky!")}>
        {title}
      </Heading>
      <span className="rounded-full bg-on-sky/15 px-2.5 py-0.5 text-xs font-semibold text-on-sky tabular-nums">
        {count}
      </span>
    </div>
  );
}

function SubtleConstellation() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 180 70"
      className="pointer-events-none absolute top-0 right-0 h-[70px] w-[180px] fill-none stroke-ink/10"
    >
      <circle cx="145" cy="18" r="34" />
      <circle cx="145" cy="18" r="52" strokeDasharray="2 6" />
      <circle cx="111" cy="34" r="2.2" className="fill-ink/18 stroke-none" />
      <circle cx="164" cy="48" r="1.8" className="fill-glow/60 stroke-none" />
      <path d="M98 20l14 14 22-8" strokeWidth="1" strokeDasharray="2 4" />
    </svg>
  );
}

export function MistakeList({ today }: { today: IsoDate }) {
  const groundRef = useGround();
  const { data } = useQuery("mistakes.log");
  const { data: due } = useQuery("mistakes.due", { today });

  if (data === undefined || due === undefined) return <Loading label="Loading your mistakes…" />;

  if (data.days.length === 0) {
    return (
      <>
        <div className="grid gap-6 pt-5 min-[980px]:grid-cols-[minmax(0,1fr)_280px] min-[980px]:items-center">
          <div className="relative overflow-hidden rounded-[20px] bg-sheet/92 px-8 py-9 text-ink shadow-[0_6px_0_var(--wood-dark),inset_0_0_0_1px_color-mix(in_srgb,var(--ink)_12%,transparent)]">
            <SubtleConstellation />
            <div className="relative grid justify-items-start gap-3">
              <span className="grid size-12 place-items-center rounded-[14px] bg-green-soft text-green">
                <IconCheck className="size-6" />
              </span>
              <Heading
                level={1}
                className="font-display text-[36px]! leading-[1.15]! text-ink! max-[900px]:text-[26px]!"
              >
                Clear skies tonight
              </Heading>
              <Text className="max-w-[46ch] text-gray!">
                No mistakes or skipped items are waiting. Anything you miss or skip lands here until you get it right.
              </Text>
            </div>
          </div>
          <div className="hidden place-items-center min-[980px]:grid">
            <MoonSeat className="grid size-[168px] place-items-center text-center">
              <div className="relative z-10 grid gap-0.5 text-book-ink">
                <span className="font-display text-[44px] leading-none font-semibold tabular-nums">0</span>
                <span className="text-sm font-medium">to revisit</span>
              </div>
            </MoonSeat>
          </div>
        </div>
        <div ref={groundRef} />
        <div aria-hidden="true" style={{ height: "var(--land)" }} />
      </>
    );
  }

  const { due: dueDays, own, rest } = mistakeSections(data.days, today);
  const allQuestions = data.days.flatMap((d) => d.questions);
  const totalSkipped = allQuestions.filter((q) => q.skipped === 1).length;
  const totalWrong = allQuestions.length - totalSkipped;
  const overdueCount = data.days.reduce((sum, d) => {
    const st = revisitState(d.revisits[0]?.on ?? null, today);
    return st === "overdue" ? sum + d.questions.length : sum;
  }, 0);

  return (
    <>
      <div className="grid gap-6 pt-3 min-[1020px]:grid-cols-[minmax(0,1fr)_280px] min-[1020px]:items-start min-[1020px]:gap-8">
        <div className="order-2 grid min-w-0 gap-5 min-[1020px]:order-1">
          <div className="grid gap-1">
            <Heading
              level={1}
              className="font-display text-[40px]! leading-[46px]! text-on-sky! max-[900px]:text-[28px]! max-[900px]:leading-[1.15]!"
            >
              {`${plural(data.total, "item")} to revisit`}
            </Heading>
            <Text className="text-on-sky-2!">
              {`${due > 0 ? `${due} due today.` : "None due yet."} Wrong and skipped items stay on the log until you get them right.`}
            </Text>
          </div>

          <div className="grid gap-6">
            {dueDays.length > 0 && (
              <div className="grid gap-3.5">
                <SectionHeading title="To tackle today" count={dueDays.reduce((n, d) => n + d.questions.length, 0)} />
                {dueDays.map((day) => (
                  <MistakeDaySection key={day.day_id} day={day} today={today} />
                ))}
              </div>
            )}

            {own.length > 0 && (
              <div className="grid gap-3.5">
                <SectionHeading
                  title="Today's mistakes & skipped"
                  count={own.reduce((n, d) => n + d.questions.length, 0)}
                />
                {own.map((day) => (
                  <MistakeDaySection key={day.day_id} day={day} today={today} />
                ))}
              </div>
            )}

            {rest.length > 0 && (
              <div className="grid gap-3.5">
                {dueDays.length + own.length > 0 && (
                  <SectionHeading title="Other days" count={rest.reduce((n, d) => n + d.questions.length, 0)} muted />
                )}
                {rest.map((day) => (
                  <MistakeDaySection key={day.day_id} day={day} today={today} />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right rooftop column: glowing moon counter + wooden-footed summary shelf */}
        <aside className="order-1 grid gap-5 min-[1020px]:sticky min-[1020px]:top-8 min-[1020px]:order-2">
          <div className="hidden place-items-center py-2 min-[1020px]:grid">
            <MoonSeat className="grid size-[164px] place-items-center text-center">
              <div className="relative z-10 grid gap-0.5 text-book-ink">
                <span className="font-display text-[48px] leading-none font-semibold tabular-nums">
                  {due > 0 ? due : data.total}
                </span>
                <span className="text-sm font-medium">{due > 0 ? "due today" : "in log"}</span>
              </div>
            </MoonSeat>
          </div>

          <div className="grid gap-3 rounded-[18px] bg-sheet/92 p-4 text-ink shadow-[0_6px_0_var(--wood-dark),inset_0_0_0_1px_color-mix(in_srgb,var(--ink)_12%,transparent)]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-base font-semibold text-ink">Mistake log</span>
              <Pill tone={overdueCount > 0 ? "red" : due > 0 ? "amber" : "green"}>
                {overdueCount > 0 ? `${overdueCount} overdue` : due > 0 ? `${due} due` : "Caught up"}
              </Pill>
            </div>
            <div className="grid gap-1.5">
              {overdueCount > 0 && <StatRow label="Overdue" value={overdueCount} dot="bg-red" />}
              <StatRow label="Due today" value={due} dot="bg-amber" />
              <StatRow label="Wrong" value={totalWrong} dot="bg-brick" />
              <StatRow label="Skipped" value={totalSkipped} dot="bg-amber" />
            </div>
            {due > 0 && (
              <Button
                variant="primary"
                size="sm"
                iconAfter={<IconArrowRight />}
                className="mt-1 min-h-[42px]! w-full justify-center rounded-[11px]! font-semibold!"
                href={`/practice/day?date=${today}&mistakes=due`}
              >
                Practise them now
              </Button>
            )}
            <Text variant="small" className="text-gray!">
              Revisiting does not change a day&apos;s progress or your streak.
            </Text>
          </div>
        </aside>
      </div>

      <div ref={groundRef} />
      <div aria-hidden="true" style={{ height: "var(--land)" }} />
    </>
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
    <section className="relative overflow-hidden rounded-[18px] bg-sheet/92 text-ink shadow-[0_6px_0_var(--wood-dark),inset_0_0_0_1px_color-mix(in_srgb,var(--ink)_12%,transparent)] focus-within:relative focus-within:z-10">
      <span aria-hidden="true" className={cx("block h-1.5 w-full", pill.rail)} />
      <SubtleConstellation />
      <div className="relative grid gap-3.5 px-5 py-4 max-[640px]:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid min-w-0 gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Heading level={3} className="font-display text-lg! leading-tight! font-semibold text-ink!">
                {formatLong(day.on_date)}
              </Heading>
              <Pill tone={pill.tone}>{pill.text}</Pill>
            </div>
            <Text as="span" className="text-sm text-gray!">
              {`${day.title ?? KIND_LABEL[day.kind]} · ${dayStatusText(day.questions)}`}
            </Text>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-[232px] max-w-full [&>div]:grid-cols-[auto_minmax(0,1fr)] [&>div]:items-center [&>div]:gap-x-2 [&>div>:nth-child(3)]:col-span-2">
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
              iconAfter={<IconArrowRight />}
              className="min-h-9! rounded-[10px]! font-semibold!"
              href={`/practice/day?date=${day.on_date}&mistakes=1`}
            >
              Practise these
            </Button>
          </div>
        </div>

        <div className={cx("grid gap-2", day.questions.length > 1 && "min-[1200px]:grid-cols-2")}>
          {day.questions.map((question) => {
            const isSkipped = question.skipped === 1;
            return (
              <div
                key={question.id}
                className="flex min-w-0 items-start gap-3 rounded-[12px] bg-sheet-2/65 px-3.5 py-2.5 transition-colors hover:bg-sheet-2"
              >
                <span
                  className={cx(
                    "mt-0.5 grid size-6 shrink-0 place-items-center rounded-[7px]",
                    isSkipped ? "bg-amber-soft text-amber" : "bg-red-soft text-red",
                  )}
                  aria-hidden="true"
                >
                  {isSkipped ? <IconClock className="size-3.5" /> : <IconX className="size-3.5" />}
                </span>
                <div className="grid min-w-0 flex-1 gap-1">
                  <div className="text-[14.5px] leading-snug font-medium break-words text-ink">
                    <Rich text={previewText(question.stem, 140)} />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray">
                    {isSkipped && <Pill tone="amber">Skipped</Pill>}
                    {question.topic && <Pill tone="neutral">{question.topic}</Pill>}
                    {!same && (
                      <Pill tone={question.revisit_on ? "blue" : "neutral"}>
                        {question.revisit_on ? `Back ${formatShort(question.revisit_on)}` : "Off"}
                      </Pill>
                    )}
                    <span className="shrink-0 font-mono text-xs text-gray">
                      <Code>{question.id}</Code>
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
