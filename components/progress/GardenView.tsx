"use client";
// The rooftop Progress screen (/progress): a single window matching the mockup. Weakest subject heading and actions on
// the left (x=86, first line y≈182), the moon seat centred (x=835, y=225), hours studied this week as rising sky
// lanterns on the right (x=1054, y=140, 300px wide), and 7 potted plants across the board below.

import { useEffect, useState } from "react";
import { GardenShelf } from "@/components/progress/GardenShelf";
import { WeekLanterns, type WeekLanternDay } from "@/components/progress/WeekLanterns";
import { MoonSeat } from "@/components/rooftop";
import { Button, Heading, Loading, Text } from "@/components/ui";
import { WEEKDAYS_SHORT, planClock, weekday, type IsoDate } from "@/lib/dates";
import { useQuery } from "@/lib/db/client";
import { accuracy, type StatsSubject } from "@/lib/stats";

const MIN_ANSWERS_FOR_DRY = 5;

function roundHours(ms: number): number {
  const hours = ms / 3_600_000;
  if (hours <= 0) return 0;
  const rounded = Math.round(hours * 10) / 10;
  return rounded === 0 ? 0.1 : rounded;
}

function drySubject(subjects: StatsSubject[]): {
  subject: StatsSubject | null;
  acc: number | null;
  lowCount: number;
  allOk: boolean;
} {
  const eligible = subjects
    .map((subject) => {
      const answered = subject.correct + subject.incorrect;
      const acc = answered >= MIN_ANSWERS_FOR_DRY ? accuracy(subject.correct, subject.incorrect) : null;
      return { subject, acc, answered };
    })
    .filter((item): item is { subject: StatsSubject; acc: number; answered: number } => item.acc !== null)
    .sort((a, b) => a.acc - b.acc || b.answered - a.answered);

  const lowCount = eligible.filter((item) => item.acc < 60).length;
  const first = eligible[0] ?? null;
  if (!first) return { subject: null, acc: null, lowCount: 0, allOk: true };
  return { subject: first.subject, acc: first.acc, lowCount, allOk: first.acc >= 60 };
}

export function GardenView() {
  const [today, setToday] = useState<IsoDate | null>(null);
  useEffect(() => setToday(planClock().today), []);
  if (!today) return <Loading label="Loading your garden…" />;
  return <GardenBody today={today} />;
}

function GardenBody({ today }: { today: IsoDate }) {
  const { data } = useQuery("stats.summary", { today });

  if (!data) return <Loading label="Loading your garden…" />;

  const dry = drySubject(data.subjects);
  const title = !dry.subject
    ? "Nothing planted yet"
    : dry.allOk
      ? "Everything is growing"
      : `${dry.subject.name}\nneeds water`;
  const sub = !dry.subject
    ? "Answer a few questions and your subjects start to grow."
    : dry.allOk
      ? `Your lowest subject is ${dry.subject.name}, at ${dry.acc}% right.`
      : `You got ${dry.acc}% of your answers right there so far.\n${
          dry.lowCount > 1
            ? `${dry.lowCount - 1} other ${dry.lowCount - 1 === 1 ? "subject is" : "subjects are"} below 60% too.`
            : "Everything else is above 60%."
        }`;

  const waterHref = dry.subject ? `/practice?subject=${encodeURIComponent(dry.subject.id)}` : "/practice";

  const lanternDays: WeekLanternDay[] = data.days.slice(-7).map((day, index) => ({
    label: WEEKDAYS_SHORT[weekday(day.day)],
    hours: roundHours(day.time_ms),
    today: index === 6,
  }));

  return (
    <section className="overflow-x-clip max-[899px]:px-4 max-[899px]:pt-10 max-[899px]:pb-8">
      <div className="pointer-events-none fixed inset-0 overflow-hidden max-[899px]:hidden" aria-hidden="true">
        <div className="absolute top-[225px] left-[58%] -translate-x-1/2 -translate-y-1/2">
          <MoonSeat className="size-[126px]" />
        </div>
      </div>

      <div className="relative z-10 min-[900px]:fixed min-[900px]:top-[174px] min-[900px]:left-[86px] min-[900px]:max-w-[520px]">
        <Heading
          level={1}
          className="text-[40px]! leading-[1.12]! whitespace-pre-line text-on-sky! max-[899px]:max-w-[14ch] max-[899px]:text-[28px]!"
        >
          {title}
        </Heading>
        <Text className="mt-2.5 max-w-[44ch] text-[16px]! leading-[1.5]! whitespace-pre-line text-on-sky-2!">
          {sub}
        </Text>
        <div className="mt-[18px] flex flex-wrap gap-[5px] max-[899px]:flex-col max-[899px]:items-start max-[899px]:gap-2.5">
          <Button variant="primary" href={waterHref} className="min-h-[46px]! rounded-[11px]! px-5!">
            {dry.subject ? "Water it with questions" : "Go to Practice"}
          </Button>
          <Button
            variant="soft"
            href="/progress/numbers"
            className="min-h-[46px]! rounded-[11px]! bg-wood-dark! px-5! text-cream! shadow-[0_4px_0_color-mix(in_srgb,var(--wood-dark)_65%,black)]! hover:bg-wood! focus-visible:bg-wood!"
          >
            See your numbers
          </Button>
        </div>
      </div>

      <div className="relative z-10 max-[899px]:mt-8 min-[900px]:fixed min-[900px]:top-[140px] min-[900px]:left-[calc(100%-386px)] min-[900px]:w-[300px]">
        <Heading level={2} className="text-[20px]! leading-[1.15]! text-on-sky!">
          Hours this week
        </Heading>
        <Text variant="small" className="mt-0.5 text-[14px]! text-on-sky-2!">
          The longer you studied, the higher the lantern.
        </Text>
        <WeekLanterns days={lanternDays} className="mt-1.5 block w-[300px] max-[899px]:mx-auto max-[899px]:w-full" />
      </div>

      <div className="relative z-10 max-[899px]:mt-6 min-[900px]:fixed min-[900px]:right-0 min-[900px]:bottom-[84px] min-[900px]:left-0">
        <GardenShelf subjects={data.subjects} />
      </div>
    </section>
  );
}
