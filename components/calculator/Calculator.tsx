"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { CalculatorHelp } from "@/components/calculator/CalculatorHelp";
import { CalculatorKeys } from "@/components/calculator/CalculatorKeys";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { createCalculator, type CalcKey, type KeyCalculator } from "@/lib/calcKeys";

export type CalcLook = "exam" | "rooftop";

export interface CalculatorProps {
  look: CalcLook;
  onClose: () => void;
  calculator?: KeyCalculator;
  position?: { x: number; y: number } | null;
  onMove?: (position: { x: number; y: number }) => void;
  docked?: boolean;
  className?: string;
}

const TYPED_KEYS: Record<string, CalcKey> = {
  "0": "0",
  "1": "1",
  "2": "2",
  "3": "3",
  "4": "4",
  "5": "5",
  "6": "6",
  "7": "7",
  "8": "8",
  "9": "9",
  ".": ".",
  "+": "+",
  "-": "-",
  "*": "*",
  "/": "/",
  "(": "(",
  ")": ")",
  "=": "=",
  Backspace: "back",
};

/** Scientific calculator in two looks: exam (grey/blue, fixed light) and rooftop (dark wood, night sky). */
export function Calculator({
  look,
  onClose,
  calculator,
  position,
  onMove,
  docked = false,
  className,
}: CalculatorProps) {
  const [fallbackCalc] = useState<KeyCalculator>(() => createCalculator());
  const calc = calculator ?? fallbackCalc;
  const [, setTick] = useState(0);
  const [showHelp, setShowHelp] = useState(false);
  const [minimised, setMinimised] = useState(false);
  const [showFunctions, setShowFunctions] = useState(false);
  const [localPos, setLocalPos] = useState<{ x: number; y: number } | null>(null);

  const panelRef = useRef<HTMLElement>(null);
  const topLineRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);
  const radioName = useId();

  const currentPos = position !== undefined ? position : localPos;
  const topText = calc.top;
  const lowText = calc.low;
  const hasMemory = calc.mem;
  const deg = calc.deg;

  useEffect(() => {
    if (topLineRef.current) topLineRef.current.scrollLeft = topLineRef.current.scrollWidth;
  }, [topText]);

  const press = (key: CalcKey) => {
    calc.press(key);
    setTick((n) => n + 1);
  };

  const setDeg = (useDegrees: boolean) => {
    calc.deg = useDegrees;
    setTick((n) => n + 1);
  };

  const toggleHelp = () => {
    setMinimised(false);
    setShowHelp((open) => !open);
  };

  const toggleMinimise = () => {
    setMinimised((open) => !open);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === "Enter") {
      const target = event.target as HTMLElement;
      if (target.closest("button") || target.closest("input")) return;
      event.preventDefault();
      press("=");
      return;
    }

    const mapped = TYPED_KEYS[event.key];
    if (!mapped) return;
    if (event.key === "Backspace") event.preventDefault();
    press(mapped);
  };

  const handlePointerDown = (event: PointerEvent<HTMLElement>) => {
    if (docked) return;
    if ((event.target as HTMLElement).closest("button")) return;
    if (!panelRef.current) return;
    const rect = panelRef.current.getBoundingClientRect();
    dragRef.current = { dx: event.clientX - rect.left, dy: event.clientY - rect.top };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    if (docked || !dragRef.current || !panelRef.current) return;
    const rect = panelRef.current.getBoundingClientRect();
    const next = {
      x: Math.max(0, Math.min(window.innerWidth - rect.width, event.clientX - dragRef.current.dx)),
      y: Math.max(0, Math.min(window.innerHeight - 44, event.clientY - dragRef.current.dy)),
    };
    if (onMove) onMove(next);
    else setLocalPos(next);
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  return (
    <section
      ref={panelRef}
      aria-label="Calculator"
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className={cx(
        "calc-root focus-visible:outline-none",
        look === "exam" ? "calc-exam" : "calc-rooftop",
        docked && "calc-docked",
        minimised && "calc-min",
        showFunctions && "calc-fns",
        className,
      )}
      style={
        !docked && currentPos ? { left: currentPos.x, top: currentPos.y, right: "auto", bottom: "auto" } : undefined
      }
    >
      <header
        className="calc-header"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <b className="calc-header-title">{txt(look === "exam" ? "Scientific Calculator" : "Calculator")}</b>
        <button
          type="button"
          className="calc-help-btn"
          aria-pressed={showHelp}
          aria-label={showHelp ? "Back to keys" : "Help"}
          onClick={toggleHelp}
        >
          {txt(showHelp ? "Back" : "Help")}
        </button>
        <button
          type="button"
          className="calc-win-btn"
          aria-label={minimised ? "Open again" : "Minimise"}
          onClick={toggleMinimise}
        >
          <svg className="calc-icon-svg" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M2 17H18" />
          </svg>
        </button>
        <button type="button" className="calc-win-btn" aria-label="Close calculator" onClick={onClose}>
          <svg className="calc-icon-svg" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M3 3L17 17M17 3L3 17" />
          </svg>
        </button>
      </header>

      <div className="calc-body" hidden={showHelp}>
        <div className="calc-screen">
          {look === "rooftop" && (
            <svg className="calc-view" viewBox="0 0 440 90" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
              <circle cx="46" cy="30" r="13" fill="#ffe2a8" opacity="0.55" />
              <g fill="#ffffff" opacity="0.6">
                <circle cx="110" cy="16" r="1.4" />
                <circle cx="168" cy="40" r="1" />
                <circle cx="232" cy="13" r="1.2" />
                <circle cx="300" cy="33" r="1" />
                <circle cx="386" cy="15" r="1.4" />
              </g>
              <path d="M0 74Q70 48 140 70T290 66T440 60V90H0Z" fill="#171c3c" opacity="0.55" />
              <path d="M0 84Q90 66 190 82T440 76V90H0Z" fill="#171c3c" opacity="0.55" />
            </svg>
          )}
          <div ref={topLineRef} className="calc-top" aria-label="Sum">
            {topText}
          </div>
          <output className="calc-low" aria-live="polite">
            {lowText}
          </output>
        </div>

        <span className="calc-mem" aria-label="Memory">
          {hasMemory ? txt("M") : ""}
        </span>

        <div className="calc-swap">
          <button
            type="button"
            aria-label={showFunctions ? "Show numbers" : "Show functions"}
            onClick={() => setShowFunctions((on) => !on)}
          >
            {showFunctions ? (
              txt("Numbers")
            ) : (
              <>
                {txt("Functions: sin, log, x")}
                <sup>y</sup>
              </>
            )}
          </button>
          <button type="button" aria-label="open bracket" onClick={() => press("(")}>
            {txt("(")}
          </button>
          <button type="button" aria-label="close bracket" onClick={() => press(")")}>
            {txt(")")}
          </button>
        </div>

        <CalculatorKeys deg={deg} radioName={radioName} onDegChange={setDeg} onPress={press} />
      </div>

      {showHelp && <CalculatorHelp />}
    </section>
  );
}
