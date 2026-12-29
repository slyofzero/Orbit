"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { IconCheck, IconList } from "@/components/icons";
import { SkyButton } from "@/components/today/SkyButton";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { formatMinutesShort, lampCapacity, lampPhoneWire, lampSet, lampWireRow, lampsPerRow } from "@/lib/todayScene";

export type TaskLampItem = {
  id: string;
  name: string;
  minutes?: number;
  done: boolean;
};

/** Today's tasks hanging as lamps from sagging strings across the sky. */
export function TaskLamps({
  tasks,
  onToggle,
  next,
  onSeeAll,
  className,
}: {
  tasks: TaskLampItem[];
  onToggle: (id: string) => void;
  next?: string;
  /** Opens the whole list, offered when the lamps show only a part of it. */
  onSeeAll?: () => void;
  className?: string;
}) {
  const rawId = useId();
  const glowId = `td-lg-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState(1200);
  const [pageStart, setPageStart] = useState(0);

  useEffect(() => {
    const updateWidth = () => {
      const measured = containerRef.current?.clientWidth || window.innerWidth || 1200;
      setViewportWidth(measured < 560 ? measured : window.innerWidth || measured);
    };
    updateWidth();
    window.addEventListener("resize", updateWidth);
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateWidth) : null;
    if (observer && containerRef.current) observer.observe(containerRef.current);
    return () => {
      window.removeEventListener("resize", updateWidth);
      observer?.disconnect();
    };
  }, []);

  const isPhone = viewportWidth < 900;
  const capacity = lampCapacity(viewportWidth);
  const nextIndex = tasks.findIndex((task) => !task.done);
  const perRow = lampsPerRow(viewportWidth);

  useEffect(() => {
    if (tasks.length === 0) {
      setPageStart(0);
      return;
    }
    setPageStart(lampSet(Math.max(0, nextIndex), tasks.length, capacity));
    // only when the list or the window changes: ticking a lamp must not turn the page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasks.length, capacity]);

  const doneCount = useMemo(() => tasks.filter((task) => task.done).length, [tasks]);
  const safeStart = Math.min(pageStart, Math.max(0, tasks.length - 1));
  const nextShown = nextIndex < 0 || (nextIndex >= safeStart && nextIndex < safeStart + capacity);
  const visibleTasks = useMemo(
    () => tasks.slice(safeStart, Math.min(tasks.length, safeStart + capacity)),
    [tasks, safeStart, capacity],
  );

  const rows = useMemo(() => {
    if (isPhone) return [];
    const grouped: TaskLampItem[][] = [];
    const rowCount = Math.ceil(visibleTasks.length / perRow);
    let cursor = 0;
    for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
      const remaining = visibleTasks.length - cursor;
      const count = Math.ceil(remaining / (rowCount - rowIndex));
      grouped.push(visibleTasks.slice(cursor, cursor + count));
      cursor += count;
    }
    return grouped;
  }, [isPhone, visibleTasks, perRow]);

  const showPager = tasks.length > capacity;
  const hasPrev = safeStart > 0;
  const hasNext = safeStart + capacity < tasks.length;
  const rangeEnd = Math.min(tasks.length, safeStart + capacity);

  const renderLampSvg = (isDone: boolean, isNext: boolean) => (
    <svg
      viewBox="-22 0 44 48"
      className="h-[52px] w-[48px] shrink-0 overflow-visible max-[900px]:h-[46px] max-[900px]:w-[42px]"
      aria-hidden="true"
    >
      <circle
        cx={0}
        cy={26}
        r={54}
        fill={`url(#${glowId})`}
        className={cx(
          "transition-opacity duration-250",
          isDone ? "opacity-100" : isNext ? "today-next-halo opacity-35" : "opacity-0",
        )}
      />
      <rect x={-5} y={0} width={10} height={11} rx={2} fill="var(--today-cord)" />
      <path
        d="M-6 11C-17 18-15 42 0 42S17 18 6 11Z"
        fill={isDone ? "var(--glow)" : "var(--today-glass)"}
        fillOpacity={isDone ? 1 : 0.45}
        stroke={isNext ? "var(--accent)" : "var(--today-cord)"}
        strokeWidth={isNext ? 2.5 : 1.5}
        className={cx(
          "transition-[fill,fill-opacity] duration-250",
          !isDone && "group-hover:fill-[var(--glow)] group-focus-visible:fill-[var(--glow)]",
        )}
      />
    </svg>
  );

  return (
    <div ref={containerRef} className={cx("w-full", className)}>
      <svg className="sr-only" aria-hidden="true" width={0} height={0}>
        <defs>
          <radialGradient id={glowId}>
            <stop offset="0" stopColor="#ffc670" stopOpacity="0.55" />
            <stop offset="1" stopColor="#ffc670" stopOpacity="0" />
          </radialGradient>
        </defs>
      </svg>

      {tasks.length === 0 ? (
        <p className="py-6 text-center text-base text-on-sky-2">{txt("No tasks on this day yet.")}</p>
      ) : isPhone ? (
        <div className={cx(showPager && "min-h-[456px]")}>
          <ol className="m-0 list-none p-0">
            {visibleTasks.map((task, idx) => {
              const wire = lampPhoneWire(safeStart + idx, idx < visibleTasks.length - 1);
              const isNext = next !== undefined && task.id === next;
              return (
                <li key={task.id} className="relative pb-2.5">
                  <svg
                    viewBox="0 0 76 100"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 left-0 h-full w-[76px] overflow-visible"
                  >
                    <path
                      d={wire.wirePath}
                      fill="none"
                      stroke="var(--today-cord)"
                      strokeWidth={3}
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                  <button
                    type="button"
                    aria-pressed={task.done}
                    title={task.name}
                    onClick={() => onToggle(task.id)}
                    className="group relative grid min-h-[66px] w-full cursor-pointer grid-cols-[76px_minmax(0,1fr)] items-start justify-items-start gap-2 rounded-[14px] pb-1.5 text-left text-on-sky focus-visible:outline-none"
                  >
                    <span style={{ marginLeft: `${wire.x - 21}px` }}>{renderLampSvg(task.done, isNext)}</span>
                    <span className="min-w-0 pt-2">
                      <span
                        className={cx(
                          "line-clamp-2 text-base leading-[1.25] text-balance break-words",
                          isNext ? "font-semibold" : "font-medium",
                          task.done ? "text-on-sky-2" : "text-on-sky",
                        )}
                      >
                        {txt(task.name)}
                      </span>
                      {(isNext || task.minutes) && (
                        <span className="mt-0.5 block text-sm text-on-sky-2">
                          {isNext && <span className="mr-1 font-semibold text-accent">{txt("Up next")}</span>}
                          {task.minutes ? txt(formatMinutesShort(task.minutes)) : ""}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      ) : (
        <div className={cx("grid gap-4", showPager && "min-h-[304px] content-start")}>
          {rows.map((rowTasks, rowIndex) => {
            const wire = lampWireRow(rowTasks.length, rowIndex);
            return (
              <div key={rowIndex} className="relative">
                <svg
                  viewBox="0 0 100 110"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 h-[110px] w-full overflow-visible"
                >
                  <path
                    d={wire.wirePath}
                    fill="none"
                    stroke="var(--today-cord)"
                    strokeWidth={3}
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
                <ol
                  className="relative m-0 grid list-none p-0"
                  style={{ gridTemplateColumns: `repeat(${Math.max(1, rowTasks.length)}, minmax(0, 1fr))` }}
                >
                  {rowTasks.map((task, slotIndex) => {
                    const isNext = next !== undefined && task.id === next;
                    const dropY = Math.max(0, wire.drops[slotIndex] - 2);
                    return (
                      <li key={task.id} style={{ paddingTop: `${dropY}px` }}>
                        <button
                          type="button"
                          aria-pressed={task.done}
                          title={task.name}
                          onClick={() => onToggle(task.id)}
                          className="group grid min-h-[44px] w-full cursor-pointer content-start justify-items-center gap-1 rounded-[14px] px-2.5 pb-2 text-center text-on-sky focus-visible:outline-none"
                        >
                          {renderLampSvg(task.done, isNext)}
                          <span className="min-w-0 max-w-full">
                            <span
                              className={cx(
                                "line-clamp-2 text-base leading-[1.25] text-balance break-words",
                                isNext ? "font-semibold" : "font-medium",
                                task.done ? "text-on-sky-2" : "text-on-sky",
                              )}
                            >
                              {txt(task.name)}
                            </span>
                            {(isNext || task.minutes) && (
                              <span className="mt-0.5 block text-sm text-on-sky-2">
                                {isNext && <span className="mr-1 font-semibold text-accent">{txt("Up next")}</span>}
                                {task.minutes ? txt(formatMinutesShort(task.minutes)) : ""}
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}
        </div>
      )}

      {showPager && (
        <div className="mt-3 flex items-center justify-center gap-3.5">
          <button
            type="button"
            disabled={!hasPrev}
            onClick={() => setPageStart((current) => Math.max(0, current - capacity))}
            aria-label="Tasks before these"
            className="grid size-[44px] cursor-pointer place-items-center rounded-full text-xl leading-none text-accent hover:bg-accent/15 focus-visible:bg-accent/15 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-25"
          >
            {"\u2039"}
          </button>
          <p className="m-0 min-w-[150px] text-center text-base text-on-sky tabular-nums" aria-live="polite">
            <span className="font-semibold">{txt(`${safeStart + 1} to ${rangeEnd}`)}</span> {txt(`of ${tasks.length}`)}
            <span className="block text-sm text-on-sky-2">{txt(`${doneCount} done`)}</span>
          </p>
          <button
            type="button"
            disabled={!hasNext}
            onClick={() => setPageStart((current) => Math.min(tasks.length - 1, current + capacity))}
            aria-label="Tasks after these"
            className="grid size-[44px] cursor-pointer place-items-center rounded-full text-xl leading-none text-accent hover:bg-accent/15 focus-visible:bg-accent/15 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-25"
          >
            {"\u203a"}
          </button>
        </div>
      )}
      {showPager && (
        <div className="mt-[18px] flex flex-wrap justify-center gap-2 max-[900px]:justify-start">
          {!nextShown && (
            <SkyButton
              icon={<IconCheck className="size-4" />}
              onClick={() => setPageStart(lampSet(nextIndex, tasks.length, capacity))}
            >
              Go to the next task
            </SkyButton>
          )}
          {onSeeAll && (
            <SkyButton icon={<IconList className="size-4" />} onClick={onSeeAll}>
              {`See all ${tasks.length} tasks`}
            </SkyButton>
          )}
        </div>
      )}
    </div>
  );
}
