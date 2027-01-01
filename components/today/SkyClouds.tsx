"use client";
// The two clouds beside the date: one carries the other places of Today (Routine, Left over, Mistakes), the other the
// pickle jars counting down to the coming dates.

import { useEffect, useState, type ReactNode } from "react";
import type { DateLanternItem } from "@/components/today/DateLanterns";
import { Button } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

const JARS_SHOWN = 3;
const LABEL =
  "relative z-1 -mt-1 max-w-full rounded-md bg-wood-dark px-2 py-0.5 text-center text-sm leading-[1.3] font-medium text-cream";
const THING =
  "group grid cursor-pointer justify-items-center transition-transform duration-150 hover:-translate-y-1 focus-visible:-translate-y-1 focus-visible:outline-none motion-reduce:transition-none";

function Cloud({ children, className, move }: { children: ReactNode; className?: string; move?: string }) {
  return (
    <div
      data-move={move}
      className={cx("relative isolate flex w-max max-w-full items-end justify-center gap-4 pb-1", className)}
    >
      <svg
        viewBox="0 0 300 70"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute -right-6 -bottom-4 -left-6 -z-1 h-16 w-[calc(100%+48px)] fill-(--today-cloud)"
      >
        <path d="M30 68C-4 68-6 34 26 32C32 10 74 6 88 22C108-4 164-4 180 20C204 4 246 12 250 34C296 30 306 68 268 68Z" />
      </svg>
      {children}
    </div>
  );
}

/** One of the four places Today is made of; the cloud shows the three you are not in. */
export type TodayPlace = "day" | "routine" | "left-over" | "mistakes";

function Thing({
  place,
  label,
  count,
  onGo,
  children,
}: {
  place: TodayPlace;
  label: string;
  /** null: nothing to count, only the name shows. */
  count: number | null;
  onGo: (place: TodayPlace) => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-place={place}
      onClick={() => onGo(place)}
      aria-label={count === null ? label : `${label}, ${count} left`}
      className={THING}
    >
      <svg
        viewBox="0 0 96 84"
        aria-hidden="true"
        className="block h-[70px] w-auto max-[1150px]:h-[54px] max-[900px]:h-[60px]"
      >
        {children}
      </svg>
      <span className={cx(LABEL, "whitespace-nowrap min-[901px]:max-[1150px]:px-1.5")}>
        {txt(label)}
        {count !== null && (
          <span className="ml-1.5 font-semibold text-glow tabular-nums min-[901px]:max-[1400px]:ml-0 min-[901px]:max-[1400px]:block min-[901px]:max-[1400px]:leading-[1.1]">
            {count}
          </span>
        )}
      </span>
    </button>
  );
}

/** Minutes since midnight in India, like the rest of Orbit. */
const minuteNow = () => Math.floor(Date.now() / 60_000 + 330) % 1440;

/** The routine as an alarm clock showing the time. */
function ClockDrawing() {
  const [minute, setMinute] = useState<number | null>(null);
  useEffect(() => {
    const read = () => setMinute(minuteNow());
    read();
    const timer = setInterval(read, 15_000);
    return () => clearInterval(timer);
  }, []);
  const at = minute ?? 610;
  return (
    <g className="today-clock">
      <path d="M25 72L17 83M71 72L79 83" stroke="var(--wood-dark)" strokeWidth={7} strokeLinecap="round" />
      <path d="M40 10Q48 -1 56 10" fill="none" stroke="var(--wood-light)" strokeWidth={4} strokeLinecap="round" />
      <path d="M12 27A15 15 0 0 1 36 10Z" fill="var(--glow)" />
      <path d="M84 27A15 15 0 0 0 60 10Z" fill="var(--glow)" />
      <circle cx={48} cy={48} r={34} fill="var(--today-cloth-1)" />
      <circle cx={48} cy={48} r={25} fill="var(--cream)" />
      <path
        d="M48 27V31M48 65V69M27 48H31M65 48H69"
        stroke="var(--book-ink)"
        strokeOpacity={0.5}
        strokeWidth={3}
        strokeLinecap="round"
      />
      <path
        d="M48 49V37"
        transform={`rotate(${at / 2} 48 48)`}
        stroke="var(--book-ink)"
        strokeWidth={5}
        strokeLinecap="round"
      />
      <path
        d="M48 49V31"
        transform={`rotate(${(at % 60) * 6} 48 48)`}
        stroke="var(--book-ink)"
        strokeWidth={3}
        strokeLinecap="round"
      />
      <circle cx={48} cy={48} r={3.5} fill="var(--today-cloth-1)" />
    </g>
  );
}

/** The day itself: its moon (the sun by day) with a little rangoli on it. */
const DAY_DRAWING = (
  <>
    <circle cx={48} cy={44} r={38} fill="var(--today-disc)" />
    <path d="M48 6a38 38 0 0 1 0 76a46 46 0 0 0 0-76" fill="var(--today-disc-2)" />
    {Array.from({ length: 8 }, (_, index) => (
      <path
        key={index}
        d="M48 40C39 31 41 22 48 15C55 22 57 31 48 40Z"
        transform={`rotate(${index * 45} 48 44)`}
        fill={index % 2 ? "var(--today-powder-2)" : "var(--today-powder-1)"}
        stroke="var(--today-line)"
        strokeWidth={2}
      />
    ))}
    <circle cx={48} cy={44} r={5} fill="var(--today-cloth-1)" stroke="var(--today-line)" strokeWidth={2} />
  </>
);

const LETTERS_DRAWING = (
  <>
    <path d="M24 40L30 8L56 13L50 44Z" fill="var(--cream)" />
    <path d="M46 42L52 4L80 10L72 46Z" fill="var(--today-line)" />
    <path
      d="M36 20L49 22.5M34 28L47 30.5M58 17L73 20M56 26L71 29"
      fill="none"
      stroke="var(--today-cloth-1)"
      strokeWidth={3}
      strokeLinecap="round"
    />
    <path d="M8 38H88L82 84H14Z" fill="var(--wood-light)" />
    <path d="M12 53H84M14 68H82" stroke="var(--wood-dark)" strokeOpacity={0.3} strokeWidth={3} />
    <path d="M36 38H60V52L48 60L36 52Z" fill="var(--glow)" />
  </>
);

const PAPERS_DRAWING = (
  <>
    <g transform="translate(6 0)">
      <path d="M16 30L24 13L38 7L49 18L45 34L28 38Z" fill="var(--today-line)" />
      <path d="M42 32L50 14L64 16L70 30L58 40Z" fill="var(--cream)" />
      <path
        d="M26 18L36 24L32 32M54 20L58 28L52 34"
        fill="none"
        stroke="var(--wood-dark)"
        strokeOpacity={0.35}
        strokeWidth={2.5}
      />
      <path d="M8 32H76L67 84H17Z" fill="var(--today-cloth-2)" />
      <path
        d="M24 36L29 80M42 36V80M60 36L55 80M12 50H72M15 66H69"
        stroke="var(--today-line)"
        strokeOpacity={0.3}
        strokeWidth={3}
      />
      <rect x={5} y={28} width={74} height={8} rx={4} fill="var(--today-cloth-2)" />
      <rect x={5} y={28} width={74} height={8} rx={4} fill="var(--wood-dark)" fillOpacity={0.35} />
    </g>
  </>
);

/** The places of Today you are not in, as things on a cloud: the day's moon, the routine's clock, a box of letters (Left
 *  over) and a bin of crumpled paper (Mistakes). */
export function BasketCloud({
  here = "day",
  day = "Today",
  steps,
  pending,
  due,
  onGo,
  className,
}: {
  here?: TodayPlace;
  /** What the day is called: "Today" or its date. */
  day?: string;
  /** Routine steps left that day; null = no routine. */
  steps: number | null;
  pending: number | null;
  due: number | null;
  onGo: (place: TodayPlace) => void;
  className?: string;
}) {
  const things: { place: TodayPlace; label: string; count: number | null; drawing: ReactNode }[] = [
    { place: "day", label: day, count: null, drawing: DAY_DRAWING },
    { place: "routine", label: "Routine", count: steps, drawing: <ClockDrawing /> },
    { place: "left-over", label: "Left over", count: pending, drawing: LETTERS_DRAWING },
    { place: "mistakes", label: "Mistakes", count: due, drawing: PAPERS_DRAWING },
  ];
  return (
    <Cloud move="cloud" className={cx("min-[901px]:max-[1150px]:gap-[5px]! max-[400px]:gap-[7px]!", className)}>
      {things
        .filter((thing) => thing.place !== here)
        .map(({ place, label, count, drawing }) => (
          <Thing key={place} place={place} label={label} count={count} onGo={onGo}>
            {drawing}
          </Thing>
        ))}
    </Cloud>
  );
}

const CLOTHS = ["var(--today-cloth-1)", "var(--today-cloth-4)", "var(--today-cloth-5)"];

/** The nearest coming dates as pickle jars with the days left on them; a press goes to the plan's dates. */
export function JarCloud({
  dates,
  onPress,
  className,
}: {
  dates: DateLanternItem[];
  onPress: () => void;
  className?: string;
}) {
  const more = dates.length - JARS_SHOWN;
  if (dates.length === 0) {
    return (
      <Cloud className={className}>
        <Button
          variant="soft"
          size="sm"
          className="mb-2 bg-wood-dark! text-cream! hover:bg-wood! focus-visible:bg-wood!"
          onClick={onPress}
        >
          Add a date to count down to
        </Button>
      </Cloud>
    );
  }
  return (
    <Cloud className={cx("gap-2.5!", className)}>
      {dates.slice(0, JARS_SHOWN).map((date, index) => {
        const unit = date.days === 1 ? "day" : "days";
        return (
          <button
            key={date.id}
            type="button"
            onClick={onPress}
            title={`${date.name}, ${date.label}`}
            aria-label={`${date.name}, ${date.days === 0 ? "today" : `${date.days} ${unit}`}, ${date.label}. Change dates`}
            className={cx(THING, "w-[92px] max-[1150px]:w-[76px]")}
          >
            <svg viewBox="0 -4 92 108" aria-hidden="true" className="block w-[66px] max-[1150px]:w-[56px]">
              <path
                d="M28 14H64V26Q84 34 84 56V86Q84 104 66 104H26Q8 104 8 86V56Q8 34 28 26Z"
                fill="var(--today-line)"
              />
              <path d="M8 78H84V86Q84 104 66 104H26Q8 104 8 86Z" fill="var(--chai)" />
              <path
                d="M64 26Q84 34 84 56V86Q84 104 66 104H60Q74 84 72 56Q70 36 58 26Z"
                fill="var(--wood-dark)"
                fillOpacity={0.12}
              />
              <path d="M22 4Q46 -6 70 4L74 20Q46 12 18 20Z" fill={CLOTHS[index]} />
              <path
                d="M24 21Q46 15 68 21"
                fill="none"
                stroke="var(--wood-dark)"
                strokeWidth={3}
                strokeLinecap="round"
              />
              <g textAnchor="middle" fill="var(--book-ink)">
                <text
                  x={46}
                  y={date.days === 0 ? 60 : 58}
                  className={cx(
                    "font-display font-semibold",
                    date.days === 0 ? "text-[22px]" : date.days > 999 ? "text-[25px]" : "text-[32px]",
                  )}
                >
                  {date.days === 0 ? "Today" : date.days}
                </text>
                {date.days > 0 && (
                  <text x={46} y={74} className="font-body text-[15px] font-medium">
                    {unit}
                  </text>
                )}
              </g>
            </svg>
            <span className={LABEL}>
              <span className="line-clamp-2 break-words">{txt(date.name)}</span>
            </span>
          </button>
        );
      })}
      {more > 0 && <span className="sr-only">{txt(`${more} more ${more === 1 ? "date" : "dates"}`)}</span>}
    </Cloud>
  );
}
