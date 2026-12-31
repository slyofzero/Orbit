"use client";
// The two clouds beside the date: one carries the baskets (Left over, Mistakes), the other the pickle jars counting
// down to the coming dates.

import type { ReactNode } from "react";
import type { DateLanternItem } from "@/components/today/DateLanterns";
import { Button } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

const JARS_SHOWN = 3;
const LABEL =
  "relative z-1 -mt-1 max-w-full rounded-md bg-wood-dark px-2 py-0.5 text-center text-sm leading-[1.3] font-medium text-cream";
const THING =
  "group grid cursor-pointer justify-items-center transition-transform duration-150 hover:-translate-y-1 focus-visible:-translate-y-1 focus-visible:outline-none motion-reduce:transition-none";

function Cloud({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("relative isolate flex w-max max-w-full items-end justify-center gap-4 pb-1", className)}>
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

function Basket({
  label,
  count,
  onPress,
  children,
}: {
  label: string;
  count: number;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" onClick={onPress} aria-label={`${label}, ${count}`} className={THING}>
      <svg viewBox="0 0 96 84" aria-hidden="true" className="block h-[70px] w-auto max-[900px]:h-[60px]">
        {children}
      </svg>
      <span className={cx(LABEL, "whitespace-nowrap")}>
        {txt(label)}
        <span className="ml-1.5 font-semibold text-glow tabular-nums">{count}</span>
      </span>
    </button>
  );
}

/** Left over and Mistakes as two baskets on a cloud. */
export function BasketCloud({
  pending,
  due,
  onLeftOver,
  onMistakes,
  className,
}: {
  pending: number;
  due: number;
  onLeftOver: () => void;
  onMistakes: () => void;
  className?: string;
}) {
  return (
    <Cloud className={className}>
      <Basket label="Left over" count={pending} onPress={onLeftOver}>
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
      </Basket>
      <Basket label="Mistakes" count={due} onPress={onMistakes}>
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
      </Basket>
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
