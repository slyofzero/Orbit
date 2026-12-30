"use client";
// The low panel above the bottom menu on Focus: round length presets + Set rounds, Weather (Clear / Rain using
// the built-in light-rain ambient sound), and Working on (Pick another task).

import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import type { PomoMode } from "@/lib/pomodoro";

const PRESETS = [25, 50, 90] as const;

function Chip({
  active,
  disabled,
  onClick,
  children,
}: {
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        "min-h-[42px] cursor-pointer rounded-[9px] px-[13px] text-[16px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none disabled:cursor-default disabled:opacity-45",
        active
          ? "bg-accent font-semibold text-on-accent"
          : "bg-sheet-2 text-ink hover:bg-line/60 focus-visible:bg-line/60",
      )}
    >
      {txt(children)}
    </button>
  );
}

export function FocusPanel({
  roundHeading,
  currentMinutes,
  raining,
  mode,
  taskCount,
  onPickMinutes,
  onOpenRounds,
  onToggleRain,
  onPickMode,
  onPickTask,
  className,
}: {
  roundHeading: string;
  currentMinutes: number;
  raining: boolean;
  mode: PomoMode;
  taskCount: number;
  onPickMinutes: (minutes: number) => void;
  onOpenRounds: () => void;
  onToggleRain: (rain: boolean) => void;
  onPickMode: (mode: PomoMode) => void;
  onPickTask: () => void;
  className?: string;
}) {
  const taskButtonLabel =
    taskCount === 0 ? "Pick a task" : taskCount === 1 ? "Only one task left" : "Pick another task";

  return (
    <div
      className={cx(
        "flex w-full max-w-[calc(100vw-32px)] flex-col gap-3 rounded-[14px] bg-sheet px-4 py-3 text-ink shadow-[0_6px_0_var(--wood-dark)] min-[900px]:w-fit min-[900px]:min-w-[712px] min-[900px]:flex-row min-[900px]:items-start min-[900px]:justify-between min-[900px]:gap-7 min-[900px]:px-6 min-[900px]:py-4",
        className,
      )}
    >
      <div className="min-w-0">
        <div className="mb-1.5 font-display text-[16px] leading-tight font-semibold text-ink">{txt(roundHeading)}</div>
        <div className="flex flex-wrap gap-1.5 min-[900px]:flex-nowrap">
          {PRESETS.map((minutes) => (
            <Chip key={minutes} active={currentMinutes === minutes} onClick={() => onPickMinutes(minutes)}>
              {`${minutes} min`}
            </Chip>
          ))}
          <Chip onClick={onOpenRounds}>Set rounds</Chip>
        </div>
      </div>

      <div className="min-w-0 shrink-0">
        <div className="mb-1.5 font-display text-[16px] leading-tight font-semibold text-ink">{txt("Weather")}</div>
        <div className="flex flex-wrap gap-1.5 min-[900px]:flex-nowrap">
          <Chip active={!raining} onClick={() => onToggleRain(false)}>
            Clear
          </Chip>
          <Chip active={raining} onClick={() => onToggleRain(true)}>
            Rain
          </Chip>
        </div>
      </div>

      <div className="min-w-0 shrink-0">
        <div className="mb-1.5 font-display text-[16px] leading-tight font-semibold text-ink">{txt("Mode")}</div>
        <div className="flex flex-wrap gap-1.5 min-[900px]:flex-nowrap">
          <Chip active={mode === "orbit"} onClick={() => onPickMode("orbit")}>
            In Orbit
          </Chip>
          <Chip active={mode === "away"} onClick={() => onPickMode("away")}>
            Off-screen
          </Chip>
        </div>
      </div>

      <div className="min-w-0 shrink-0">
        <div className="mb-1.5 font-display text-[16px] leading-tight font-semibold text-ink">{txt("Working on")}</div>
        <div className="flex flex-wrap gap-1.5 min-[900px]:flex-nowrap">
          <Chip disabled={taskCount === 0} onClick={onPickTask}>
            {taskButtonLabel}
          </Chip>
        </div>
      </div>
    </div>
  );
}
