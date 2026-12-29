"use client";
// Three drawn rooftop indicators for a question's record so far: marigold (visits), blue-pottery clock (average time),
// and diya with flame (success rate). Pressing opens the question's full history dialog.

import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { accuracy, avgPerVisit, formatClock } from "@/lib/stats";

function ringDots(count: number, radius: number, size: number, fill: string) {
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2;
    const cxPos = Math.round((32 + radius * Math.cos(angle)) * 10) / 10;
    const cyPos = Math.round((32 + radius * Math.sin(angle)) * 10) / 10;
    return <circle key={index} cx={cxPos} cy={cyPos} r={size} fill={fill} />;
  });
}

function MarigoldArt() {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="size-[42px] shrink-0 overflow-visible sm:size-[52px]"
    >
      <path d="M9 50Q8 38 22 36Q23 48 9 50ZM55 50Q56 38 42 36Q41 48 55 50Z" fill="#5d9a6b" />
      {ringDots(12, 20, 6.5, "#d9691f")}
      <circle cx="32" cy="32" r="20" fill="#d9691f" />
      {ringDots(10, 14, 5.8, "#ee8f2c")}
      <circle cx="32" cy="32" r="14" fill="#ee8f2c" />
      {ringDots(8, 8, 4.6, "#ffb947")}
      <circle cx="32" cy="32" r="8" fill="#ffb947" />
      <circle cx="32" cy="32" r="4" fill="#d9691f" />
    </svg>
  );
}

function ClockArt({ seconds }: { seconds: number | null }) {
  const angle = ((seconds ?? 0) % 60) * 6;
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="size-[42px] shrink-0 overflow-visible sm:size-[52px]"
    >
      <circle cx="32" cy="32" r="28" fill="#2f6fa8" />
      {ringDots(12, 23, 3.4, "#f7efdc")}
      {ringDots(12, 23, 1.5, "#d9691f")}
      <circle cx="32" cy="32" r="18.5" fill="#fdf3dc" />
      <path d="M32 16V19M32 45V48M16 32H19M45 32H48" stroke="#2f6fa8" strokeWidth="2" strokeLinecap="round" />
      <path d="M32 32L24.5 27" stroke="#38251f" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M32 32V20"
        stroke="#c4532f"
        strokeWidth="2.5"
        strokeLinecap="round"
        transform={`rotate(${angle} 32 32)`}
      />
      <circle cx="32" cy="32" r="2.5" fill="#38251f" />
    </svg>
  );
}

function DiyaArt({ rate }: { rate: number | null }) {
  const flameScale = rate === null ? 0 : Math.round((0.5 + rate * 0.005) * 100) / 100;
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="size-[42px] shrink-0 overflow-visible sm:size-[52px]"
    >
      {rate !== null && (
        <>
          <circle cx="35" cy="24" r={12 + rate * 0.12} fill="#ffc861" opacity="0.2" />
          <g transform={`translate(35 41) scale(${flameScale})`}>
            <path d="M0 0C-12 -9 -5 -20 1 -37C5 -21 13 -10 0 0Z" fill="#ff9c33" />
            <path d="M0 -2C-6 -8 -2 -14 1 -23C3 -14 7 -8 0 -2Z" fill="#fff0b8" />
          </g>
        </>
      )}
      <path d="M35 44V37" stroke="#fdf3dc" strokeWidth="3" strokeLinecap="round" />
      <path d="M4 41Q12 39 18 41H60Q57 60 32 60Q12 60 4 41Z" fill="#b4532f" />
      <path d="M4 41Q12 39 18 41H60Q59.5 45 57 48Q30 50 9 48Q6 45 4 41Z" fill="#cf6d3f" />
      <g fill="#fdf3dc">
        <circle cx="20" cy="53" r="1.6" />
        <circle cx="28" cy="54.5" r="1.6" />
        <circle cx="36" cy="54.5" r="1.6" />
        <circle cx="44" cy="53" r="1.6" />
      </g>
    </svg>
  );
}

export function QuestionPast({
  visits = 0,
  timeMs = 0,
  right = 0,
  wrong = 0,
  onOpenHistory,
  className,
}: {
  visits?: number;
  timeMs?: number;
  right?: number;
  wrong?: number;
  onOpenHistory?: () => void;
  className?: string;
}) {
  const avg = avgPerVisit(timeMs, visits);
  const seconds = avg !== null ? Math.round(avg / 1000) : null;
  const rate = accuracy(right, wrong);
  const rateColor = rate === null ? "text-on-sky" : rate >= 70 ? "text-green" : rate >= 40 ? "text-amber" : "text-red";

  const content = (
    <>
      <span className="inline-grid grid-cols-[auto_auto] items-end gap-x-2 text-left whitespace-nowrap max-[899px]:items-center max-[899px]:gap-x-1.5 max-[899px]:gap-y-0.5">
        <span className="row-span-2 self-center max-[899px]:row-span-1">
          <MarigoldArt />
        </span>
        <span className="font-display text-xl leading-[1.1] font-semibold text-on-sky tabular-nums max-[899px]:text-base">
          {visits}
        </span>
        <span className="self-start text-sm leading-[1.2] text-on-sky-2 max-[899px]:col-span-2 max-[899px]:text-center">
          {txt(visits === 1 ? "visit" : "visits")}
        </span>
      </span>

      <span className="inline-grid grid-cols-[auto_auto] items-end gap-x-2 text-left whitespace-nowrap max-[899px]:items-center max-[899px]:gap-x-1.5 max-[899px]:gap-y-0.5">
        <span className="row-span-2 self-center max-[899px]:row-span-1">
          <ClockArt seconds={seconds} />
        </span>
        <span className="font-display text-xl leading-[1.1] font-semibold text-on-sky tabular-nums max-[899px]:text-base">
          {txt(avg === null ? "NA" : formatClock(avg))}
        </span>
        <span className="self-start text-sm leading-[1.2] text-on-sky-2 max-[899px]:col-span-2 max-[899px]:text-center">
          {txt("average time")}
        </span>
      </span>

      <span className="inline-grid grid-cols-[auto_auto] items-end gap-x-2 text-left whitespace-nowrap max-[899px]:items-center max-[899px]:gap-x-1.5 max-[899px]:gap-y-0.5">
        <span className="row-span-2 self-center max-[899px]:row-span-1">
          <DiyaArt rate={rate} />
        </span>
        <span
          className={cx(
            "font-display text-xl leading-[1.1] font-semibold tabular-nums max-[899px]:text-base",
            rateColor,
          )}
        >
          {txt(rate === null ? "NA" : `${rate}%`)}
        </span>
        <span className="self-start text-sm leading-[1.2] text-on-sky-2 max-[899px]:col-span-2 max-[899px]:text-center">
          {txt("success rate")}
        </span>
      </span>
    </>
  );

  if (onOpenHistory && visits > 0) {
    return (
      <button
        type="button"
        onClick={onOpenHistory}
        title="See every try"
        className={cx(
          "flex cursor-pointer items-center justify-center gap-x-5 gap-y-2 rounded-[14px] px-2.5 py-1.5 max-[520px]:gap-x-1 max-[520px]:px-0 text-on-sky transition-colors hover:bg-on-sky/10 focus-visible:bg-on-sky/10 focus-visible:outline-none",
          className,
        )}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={cx(
        "flex items-center justify-center gap-x-5 gap-y-2 rounded-[14px] px-2.5 py-1.5 max-[520px]:gap-x-1 max-[520px]:px-0 text-on-sky",
        className,
      )}
    >
      {content}
    </div>
  );
}
