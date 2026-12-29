"use client";
import { useEffect, useId, useMemo, useRef } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { round2, weekWirePoints } from "@/lib/todayScene";

export type WeekLampItem = {
  week: number;
  label: string;
  done: number;
  total: number;
  late: boolean;
};

/** One small lamp per plan week, filled to its share done. Scrolls sideways with the chosen week in view. */
export function WeekLamps({
  weeks,
  selected,
  onSelect,
  wide = false,
  className,
}: {
  weeks: WeekLampItem[];
  selected: number;
  onSelect: (week: number) => void;
  /** On a SkyPage: the string runs from one edge of the window to the other. */
  wide?: boolean;
  className?: string;
}) {
  const rawId = useId();
  const idPrefix = `td-wl-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const glowId = `${idPrefix}-glow`;
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const selectedRef = useRef<HTMLButtonElement | null>(null);
  const wire = useMemo(() => weekWirePoints(weeks.length), [weeks.length]);

  useEffect(() => {
    const button = selectedRef.current;
    if (!button) return;
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    button.scrollIntoView({ behavior: reduced ? "auto" : "smooth", inline: "center", block: "nearest" });
  }, [selected, weeks.length]);

  if (weeks.length === 0) {
    return (
      <p className={cx("py-4 text-center text-base text-on-sky-2", className)}>{txt("No weeks in this plan yet.")}</p>
    );
  }

  return (
    <div
      ref={scrollerRef}
      className={cx(
        wide ? "ml-[calc(50%-50vw)] w-screen" : "w-full",
        "overflow-x-auto pt-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
      role="group"
      aria-label="Plan weeks"
    >
      <div
        className={cx(
          "relative grid overflow-x-clip",
          wide && "min-w-screen px-4 min-[900px]:px-[max(clamp(24px,7vw,120px),calc(50vw-590px))]",
        )}
        style={{
          gridTemplateColumns: `repeat(${weeks.length}, minmax(58px, 1fr))`,
          minWidth: wide ? undefined : `${weeks.length * 58}px`,
          width: wide ? "max-content" : undefined,
        }}
      >
        <svg
          viewBox={`0 0 ${Math.max(1, wire.width)} 60`}
          preserveAspectRatio="none"
          aria-hidden="true"
          className={cx(
            "pointer-events-none absolute top-0 h-[60px] overflow-visible",
            wide
              ? "left-4 w-[calc(100%-32px)] min-[900px]:left-[max(clamp(24px,7vw,120px),calc(50vw-590px))] min-[900px]:w-[calc(100%-2*max(clamp(24px,7vw,120px),calc(50vw-590px)))]"
              : "left-0 w-full",
          )}
        >
          <defs>
            <radialGradient id={glowId}>
              <stop offset="0" stopColor="#ffc670" stopOpacity="0.55" />
              <stop offset="1" stopColor="#ffc670" stopOpacity="0" />
            </radialGradient>
          </defs>
          <path
            d={wire.wirePath}
            fill="none"
            stroke="var(--today-cord)"
            strokeWidth={3}
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {weeks.map((item, index) => {
          const fraction = item.total > 0 ? Math.max(0, Math.min(1, item.done / item.total)) : 0;
          const fillTop = round2(42 - 31 * fraction);
          const isSelected = item.week === selected;
          const clipId = `${idPrefix}-c-${index}`;
          const dropY = wire.drops[index] ?? 6;

          return (
            <button
              key={item.week}
              ref={isSelected ? selectedRef : null}
              type="button"
              aria-pressed={isSelected}
              aria-label={`Week ${item.week}, ${item.label}, ${item.done} of ${item.total} done`}
              onClick={() => onSelect(item.week)}
              style={{ paddingTop: `${dropY}px` }}
              className="group relative grid min-h-[44px] cursor-pointer content-start justify-items-center gap-0.5 rounded-xl pb-2 leading-tight text-on-sky focus-visible:outline-none"
            >
              <svg
                viewBox="-22 0 44 48"
                aria-hidden="true"
                className={cx(
                  "h-[37px] w-[34px] origin-top overflow-visible transition-transform duration-200",
                  isSelected ? "scale-125" : "group-hover:scale-110 group-focus-visible:scale-110",
                )}
              >
                <defs>
                  <clipPath id={clipId}>
                    <rect x={-22} y={fillTop} width={44} height={48} />
                  </clipPath>
                </defs>
                {fraction > 0 && <circle cy={26} r={round2(26 + 14 * fraction)} fill={`url(#${glowId})`} />}
                <rect x={-5} y={0} width={10} height={11} rx={2} fill="var(--today-cord)" />
                <path
                  d="M-6 11C-17 18-15 42 0 42S17 18 6 11Z"
                  fill="var(--today-week-glass)"
                  stroke="var(--today-cord)"
                  strokeWidth={2}
                />
                <path
                  d="M-6 11C-17 18-15 42 0 42S17 18 6 11Z"
                  clipPath={`url(#${clipId})`}
                  fill={item.late ? "var(--brick)" : "var(--glow)"}
                />
              </svg>
              <span
                className={cx(
                  "mt-[3px] font-display text-xl leading-8 font-semibold",
                  isSelected && "mt-2.5! rounded-lg bg-glow px-[11px] text-book-ink",
                )}
              >
                {item.week}
              </span>
              <span
                className={cx(
                  "max-w-[72px] truncate text-sm whitespace-nowrap",
                  isSelected ? "font-semibold text-on-sky" : "text-on-sky-2",
                )}
              >
                {txt(item.label)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
