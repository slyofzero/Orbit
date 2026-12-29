"use client";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";

export type DateLanternItem = {
  id: string;
  name: string;
  days: number;
  label: string;
};

const LANTERN_COLOURS: ReadonlyArray<readonly [string, string]> = [
  ["#e2683c", "#b8452a"],
  ["#a45f96", "#77496c"],
  ["#3f87a6", "#2c6480"],
];

/** Up to three coming dates hanging as paper lanterns; the nearest one is lit. */
export function DateLanterns({
  dates,
  onPress,
  className,
}: {
  dates: DateLanternItem[];
  onPress?: (id: string) => void;
  className?: string;
}) {
  const shown = dates.slice(0, 3);
  const extra = Math.max(0, dates.length - shown.length);

  if (shown.length === 0) {
    return (
      <p className={cx("py-4 text-base text-on-sky-2", className)}>
        {txt("Add an exam or a deadline and the countdown starts.")}
      </p>
    );
  }

  return (
    <div className={cx("grid", className)}>
      <ul className="relative m-0 grid list-none grid-cols-3 items-start gap-1 p-0">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[-9px] right-[-60vw] left-[-72px] h-[22px] [border-radius:0_0_50%_50%/0_0_100%_100%] border-b-[2.5px] border-wood-dark max-[900px]:left-[-60vw]"
        />
        {shown.map((item, index) => {
          const isNearest = index === 0;
          const [frontColour, sideColour] = LANTERN_COLOURS[index % LANTERN_COLOURS.length];
          const isToday = item.days <= 0;
          const dayCountText = isToday ? "today" : `in ${item.days} ${item.days === 1 ? "day" : "days"}`;
          const accessibleLabel = `${item.name}, ${dayCountText}, ${item.label}`;

          const content = (
            <>
              <svg
                viewBox="0 0 100 128"
                className="mb-1 h-[118px] w-[92px] origin-top overflow-visible"
                aria-hidden="true"
              >
                {isNearest && <circle cx={50} cy={52} r={49} fill="#ffc670" opacity={0.28} />}
                <path d="M50 0V14" stroke="var(--wood-dark)" strokeWidth={2.5} />
                <path d="M34 14H66L86 36V68L66 90H34L14 68V36Z" fill={frontColour} />
                <path d="M34 14L14 36V68L34 90ZM66 14L86 36V68L66 90Z" fill={sideColour} />
                <path d="M34 14H66M34 90H66" stroke="#ffc95e" strokeWidth={4} strokeLinecap="round" />
                <path d="M36 92l-3 26 5-3 4 4 1-27ZM46 92v32l4-3 4 3V92ZM57 92l1 27 4-4 5 3-3-26Z" fill={sideColour} />
                <path d="M46 92v32l4-3 4 3V92Z" fill={frontColour} />
                <text
                  x={50}
                  y={isToday ? 60 : 57}
                  textAnchor="middle"
                  fill="#fff8ea"
                  fontFamily="var(--ff-display)"
                  fontWeight={600}
                  fontSize={isToday ? 20 : 28}
                >
                  {isToday ? "Today" : item.days}
                </text>
                {!isToday && (
                  <text
                    x={50}
                    y={75}
                    textAnchor="middle"
                    fill="#fff8eae6"
                    fontFamily="var(--ff-body)"
                    fontWeight={500}
                    fontSize={14}
                  >
                    {item.days === 1 ? "day" : "days"}
                  </text>
                )}
              </svg>
              <span className="max-w-full text-center text-base leading-[1.25] font-semibold break-words text-on-sky">
                {txt(item.name)}
              </span>
              <span className="text-center text-sm leading-tight text-on-sky-2">{txt(item.label)}</span>
            </>
          );

          return (
            <li key={item.id} className="relative flex justify-center">
              {onPress ? (
                <button
                  type="button"
                  aria-label={accessibleLabel}
                  onClick={() => onPress(item.id)}
                  className="grid min-h-[44px] w-full cursor-pointer justify-items-center rounded-[12px] px-1 pt-2 pb-1.5 transition-transform duration-150 hover:bg-on-sky/8 focus-visible:bg-on-sky/8 focus-visible:outline-none"
                >
                  {content}
                </button>
              ) : (
                <div className="grid w-full justify-items-center px-1 pt-2 pb-1.5">{content}</div>
              )}
            </li>
          );
        })}
      </ul>
      {extra > 0 && (
        <p className="m-0 text-sm text-on-sky-2">{txt(`${extra} more after ${extra === 1 ? "this" : "these"}`)}</p>
      )}
    </div>
  );
}
