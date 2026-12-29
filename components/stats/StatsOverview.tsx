"use client";
// Stats → Overview: six summary tiles, the last 14 days drawn as lit buildings, weakest and strongest subjects
// side by side, and every subject's right / wrong / not tried bar below, matching the mockup.

import type { ReactNode } from "react";
import { SkyHeading } from "@/components/app/SkyHeading";
import { IconBack, IconCheck, IconClock, IconMedal, IconQuestions, IconSpeed } from "@/components/icons";
import { DayHouses } from "@/components/progress/DayHouses";
import { Heading, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import {
  MASTERED_STREAK,
  accuracy,
  avgTime,
  formatDurationSpaced,
  formatPct,
  type StatsSubject,
  type StatsSummary,
} from "@/lib/stats";

function SummaryTile({
  icon,
  value,
  label,
  tone = "neutral",
}: {
  icon: ReactNode;
  value: ReactNode;
  label: ReactNode;
  tone?: "neutral" | "good" | "bad";
}) {
  return (
    <div className="min-w-0 rounded-[13px] bg-sheet-2 px-[14px] py-[12px] text-[14px] leading-[1.3] text-gray shadow-[0_4px_0_var(--line)]">
      <span
        className={cx(
          "mb-2 grid size-9 place-items-center rounded-[10px] text-[#fff8ea] [&_svg]:size-5",
          tone === "bad" ? "bg-[#a5432d]" : "bg-leaf-dark",
        )}
        aria-hidden="true"
      >
        {icon}
      </span>
      <span
        className={cx(
          "block font-display text-[28px]! leading-[1.2]! font-semibold tabular-nums",
          tone === "good" ? "text-leaf" : tone === "bad" ? "text-brick" : "text-ink",
        )}
      >
        {txt(value)}
      </span>
      <span className="text-[14px] leading-[1.3] text-gray">{txt(label)}</span>
    </div>
  );
}

function RankCard({
  title,
  items,
  empty,
  onPick,
}: {
  title: string;
  items: { subject: StatsSubject; acc: number }[];
  empty: string;
  onPick: (id: string) => void;
}) {
  return (
    <div className="rounded-[13px] bg-sheet-2 px-[18px] pt-1 pb-[14px]">
      <Heading level={3} className="mt-4 mb-2 text-[20px]!">
        {title}
      </Heading>
      {items.length === 0 ? (
        <Text variant="small">{empty}</Text>
      ) : (
        <ul className="grid">
          {items.map(({ subject, acc }) => {
            const low = acc < 60;
            return (
              <li key={subject.id}>
                <button
                  type="button"
                  onClick={() => onPick(subject.id)}
                  className="grid min-h-[38px] w-full cursor-pointer grid-cols-[1fr_1fr_40px] items-center gap-3 rounded-[7px] px-1 text-left font-body text-[16px] text-ink hover:bg-line/50 focus-visible:bg-line/50 focus-visible:outline-none"
                >
                  <span className="truncate">{txt(subject.name)}</span>
                  <span className="h-[10px] w-full overflow-hidden rounded-full bg-line" aria-hidden="true">
                    <span
                      className={cx("block h-full rounded-full", low ? "bg-brick" : "bg-leaf")}
                      style={{ width: `${Math.max(0, Math.min(100, acc))}%` }}
                    />
                  </span>
                  <span className="text-right font-semibold tabular-nums">{`${acc}%`}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function StatsOverview({
  data,
  onSubject,
}: {
  data: StatsSummary;
  onSubject: (id: string) => void;
  onMistakes?: () => void;
}) {
  const t = data.totals;
  const week = data.days.slice(-7).reduce((sum, day) => sum + day.answered, 0);
  const ranked = data.subjects
    .map((subject) => ({ subject, acc: accuracy(subject.correct, subject.incorrect) }))
    .filter((item): item is { subject: StatsSubject; acc: number } => item.acc !== null)
    .sort((a, b) => a.acc - b.acc);
  const weakest = ranked.slice(0, 4);
  const strongest = [...ranked].reverse().slice(0, 4);

  return (
    <div className="grid">
      <div className="my-4 grid grid-cols-6 gap-[10px] max-[1100px]:grid-cols-3 max-[699px]:grid-cols-2">
        <SummaryTile icon={<IconQuestions />} value={`${t.tried} of ${t.total}`} label="questions answered" />
        <SummaryTile
          icon={<IconCheck />}
          value={formatPct(accuracy(t.correct, t.incorrect))}
          label="right"
          tone="good"
        />
        <SummaryTile icon={<IconClock />} value={formatDurationSpaced(t.time_ms)} label="on questions" />
        <SummaryTile icon={<IconSpeed />} value={formatDurationSpaced(avgTime(t))} label="average" />
        <SummaryTile icon={<IconMedal />} value={t.mastered} label={`mastered, ${MASTERED_STREAK} right in a row`} />
        <SummaryTile icon={<IconBack />} value={t.mistakes} label="in the mistake log" tone="bad" />
      </div>

      <section aria-label="Last 14 days">
        <SkyHeading>Last 14 days</SkyHeading>
        <Text className="text-[14px]! text-on-sky-2!">{`Questions answered each day, ${week} in the last 7.`}</Text>
        <DayHouses days={data.days} />
      </section>

      <div className="mt-5">
        <div className="grid grid-cols-2 gap-[22px] max-[899px]:grid-cols-1">
          <RankCard
            title="Weakest"
            items={weakest}
            empty="Answer a few questions to see where you are weak."
            onPick={onSubject}
          />
          <RankCard
            title="Strongest"
            items={strongest}
            empty="Answer a few questions to see your strongest subjects."
            onPick={onSubject}
          />
        </div>
        <Text variant="small" className="mt-2 text-on-sky-2!">
          How often you were right, out of every answer you gave.
        </Text>
      </div>

      <section aria-label="Subjects" className="mt-1">
        <SkyHeading>Subjects</SkyHeading>
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-on-sky-2">
          <li className="flex items-center gap-1.5">
            <span className="size-3 rounded-[3px] bg-leaf" aria-hidden="true" />
            Right
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-3 rounded-[3px] bg-brick" aria-hidden="true" />
            Wrong
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-3 rounded-[3px] bg-line" aria-hidden="true" />
            Not tried
          </li>
        </ul>
        <div className="mt-2.5 grid grid-cols-2 gap-x-[30px] max-[899px]:grid-cols-1">
          {data.subjects.map((subject) => {
            const total = subject.total || 1;
            const rightPct = (subject.q_right / total) * 100;
            const wrongPct = (subject.q_wrong / total) * 100;
            return (
              <button
                key={subject.id}
                type="button"
                onClick={() => onSubject(subject.id)}
                className="grid min-h-[42px] cursor-pointer grid-cols-[1fr_1.1fr_84px] items-center gap-3 rounded-[7px] px-1 text-left font-body text-[16px] text-on-sky hover:bg-on-sky/10 focus-visible:bg-on-sky/10 focus-visible:outline-none"
              >
                <span className="truncate">{txt(subject.name)}</span>
                <span className="flex h-[11px] overflow-hidden rounded-[5px] bg-line" aria-hidden="true">
                  <span className="bg-leaf" style={{ width: `${rightPct}%` }} />
                  <span className="bg-brick" style={{ width: `${wrongPct}%` }} />
                </span>
                <span className="text-[14px] text-on-sky-2 tabular-nums">
                  {subject.total ? `${subject.tried} of ${subject.total}` : "Empty"}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
