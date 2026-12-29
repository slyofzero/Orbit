"use client";
// The navy top bar of the mock exam screen: test title, Calculator, Instructions, Quit test,
// a Questions button on phones to open the palette panel, and the live countdown timer.

import { useEffect, useRef, useState } from "react";
import { EXAM_BTN_TOP, EXAM_HEX } from "@/components/exam/examTheme";
import { Button, Heading } from "@/components/ui";
import { cx } from "@/components/utils";
import { clockText, clockTone } from "@/lib/exam";

/** Countdown clock running from wall-clock `endsAt` so leaving or refreshing never pauses it. */
function Clock({ endsAt, onTimeUp }: { endsAt: number; onTimeUp: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(false);
  const upRef = useRef(onTimeUp);
  upRef.current = onTimeUp;

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const left = Math.max(0, endsAt - now);
  useEffect(() => {
    if (left > 0 || fired.current) return;
    fired.current = true;
    upRef.current();
  }, [left]);

  const tone = clockTone(left);
  return (
    <time
      role="timer"
      aria-label="Time left"
      aria-live="off"
      className={cx(
        "min-w-[82px] text-right text-lg font-semibold tracking-tight tabular-nums",
        tone === "critical" && "animate-timer-pulse",
      )}
      style={{
        color: tone === "critical" ? EXAM_HEX.timerCrit : tone === "low" ? EXAM_HEX.timerLow : EXAM_HEX.white,
      }}
    >
      {clockText(left)}
    </time>
  );
}

export function ExamBar({
  title,
  endsAt,
  calcOpen,
  paletteOpen,
  onTimeUp,
  onToggleCalc,
  onInstructions,
  onQuit,
  onTogglePalette,
}: {
  title: string;
  endsAt: number;
  calcOpen: boolean;
  paletteOpen: boolean;
  onTimeUp: () => void;
  onToggleCalc: () => void;
  onInstructions: () => void;
  onQuit: () => void;
  onTogglePalette: () => void;
}) {
  return (
    <header
      className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-2 px-4 py-2.5"
      style={{ backgroundColor: EXAM_HEX.navy, color: EXAM_HEX.white }}
    >
      <Heading level={1} className="mr-auto min-w-0 flex-1 truncate font-sans text-lg font-semibold text-[#ffffff]!">
        {title}
      </Heading>

      <div className="flex flex-wrap items-center gap-2 max-[899px]:contents">
        <div className="flex flex-wrap items-center gap-2 max-[899px]:order-1 max-[899px]:w-full max-[420px]:gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={calcOpen}
            onClick={onToggleCalc}
            className={cx("shadow-none", EXAM_BTN_TOP)}
          >
            Calculator
          </Button>
          <Button variant="ghost" size="sm" onClick={onInstructions} className={cx("shadow-none", EXAM_BTN_TOP)}>
            Instructions
          </Button>
          <Button variant="ghost" size="sm" onClick={onQuit} className={cx("shadow-none", EXAM_BTN_TOP)}>
            Quit test
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={paletteOpen}
            onClick={onTogglePalette}
            className={cx("shadow-none min-[900px]:hidden", EXAM_BTN_TOP)}
          >
            Questions
          </Button>
        </div>
        <Clock endsAt={endsAt} onTimeUp={onTimeUp} />
      </div>
    </header>
  );
}
