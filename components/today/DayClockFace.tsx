"use client";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { dayClockGeometry, formatMinutesShort } from "@/lib/todayScene";

const CLOCK_TICKS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

/** Analogue clock face with the remaining hours of the day filled in. */
export function DayClockFace({
  minutesNow,
  minutesLeft,
  className,
}: {
  minutesNow: number;
  minutesLeft: number;
  className?: string;
}) {
  const { hourAngle, minuteAngle, arcSweep } = dayClockGeometry(minutesNow, minutesLeft);
  const leftLabel = formatMinutesShort(minutesLeft);

  return (
    <div
      className={cx("flex shrink-0 items-center gap-3 max-[1150px]:gap-2", className)}
      aria-label={`${leftLabel} left today`}
    >
      <svg
        viewBox="0 0 80 80"
        aria-hidden="true"
        className="size-[82px] shrink-0 overflow-visible max-[1150px]:size-[60px] max-[900px]:size-[58px]"
      >
        <circle cx={40} cy={40} r={37} fill="var(--wood-dark)" />
        <circle cx={40} cy={40} r={30} fill="#fff3d6" />
        <circle
          cx={40}
          cy={40}
          r={14}
          fill="none"
          stroke="#f0a63c"
          strokeWidth={28}
          pathLength={360}
          strokeDasharray={`${arcSweep} 360`}
          transform={`rotate(${hourAngle - 90} 40 40)`}
        />
        <g stroke="#6b4531" strokeWidth={2} strokeLinecap="round">
          {CLOCK_TICKS.map((tick) => (
            <path key={tick} d={`M40 14V${tick % 3 ? 17 : 20}`} transform={`rotate(${tick * 30} 40 40)`} />
          ))}
        </g>
        <path
          d="M40 40V22"
          stroke="#3a1f16"
          strokeWidth={4}
          strokeLinecap="round"
          transform={`rotate(${hourAngle} 40 40)`}
        />
        <path
          d="M40 40V15"
          stroke="#3a1f16"
          strokeWidth={2.5}
          strokeLinecap="round"
          transform={`rotate(${minuteAngle} 40 40)`}
        />
        <circle cx={40} cy={40} r={3} fill="#3a1f16" />
      </svg>
      <p className="m-0 text-sm leading-snug text-on-sky-2">
        <strong className="block font-display text-lg leading-tight font-semibold whitespace-nowrap text-on-sky max-[1150px]:text-base">
          {txt(leftLabel)}
        </strong>
        {txt("left today")}
      </p>
    </div>
  );
}
