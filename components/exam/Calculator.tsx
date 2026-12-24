"use client";
// The on-screen scientific calculator of the mock exam screen (issue #30), like the one a real computer-based
// exam gives. A floating panel that stays over the question: drag it by its title bar, close it with × or Esc.
// Type in the box or press the keys; Enter or = works it out. The maths is lib/calculator.ts (no eval).

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Button, IconButton, Rich, Segmented, TextField } from "@/components/ui";
import { IconX } from "@/components/icons";
import { cx } from "@/components/utils/cx";
import { calculate } from "@/lib/calculator";

type Key = { label: string; insert?: string; act?: "eq" | "back" | "clear"; tone?: "fn" | "num" | "op" | "eq" };

const KEYS: Key[] = [
  { label: "sin", insert: "sin(", tone: "fn" },
  { label: "cos", insert: "cos(", tone: "fn" },
  { label: "tan", insert: "tan(", tone: "fn" },
  { label: "(", tone: "fn" },
  { label: ")", tone: "fn" },
  { label: "sin⁻¹", insert: "asin(", tone: "fn" },
  { label: "cos⁻¹", insert: "acos(", tone: "fn" },
  { label: "tan⁻¹", insert: "atan(", tone: "fn" },
  { label: "xʸ", insert: "^", tone: "fn" },
  { label: "√", insert: "√(", tone: "fn" },
  { label: "ln", insert: "ln(", tone: "fn" },
  { label: "log", insert: "log(", tone: "fn" },
  { label: "π", tone: "fn" },
  { label: "e", tone: "fn" },
  { label: "n!", insert: "!", tone: "fn" },
  { label: "7", tone: "num" },
  { label: "8", tone: "num" },
  { label: "9", tone: "num" },
  { label: "÷", tone: "op" },
  { label: "⌫", act: "back", tone: "op" },
  { label: "4", tone: "num" },
  { label: "5", tone: "num" },
  { label: "6", tone: "num" },
  { label: "×", tone: "op" },
  { label: "C", act: "clear", tone: "op" },
  { label: "1", tone: "num" },
  { label: "2", tone: "num" },
  { label: "3", tone: "num" },
  { label: "−", tone: "op" },
  { label: "Ans", tone: "op" },
  { label: "0", tone: "num" },
  { label: ".", tone: "num" },
  { label: "%", tone: "op" },
  { label: "+", tone: "op" },
  { label: "=", act: "eq", tone: "eq" },
];

const LABEL: Record<string, string> = { "⌫": "Delete the last character", C: "Clear", "=": "Work it out" };

export function Calculator({ onClose }: { onClose: () => void }) {
  const [expr, setExpr] = useState("");
  const [line, setLine] = useState(""); // the last calculation and its answer, or what went wrong
  const [ans, setAns] = useState(0);
  const [mode, setMode] = useState<"deg" | "rad">("deg");
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null); // null = the starting corner
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && panel.current?.contains(document.activeElement)) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const run = () => {
    const r = calculate(expr, { deg: mode === "deg", ans });
    if (!r.ok) return setLine(r.error);
    setLine(`${expr} =`);
    setAns(r.value);
    setExpr(Number.isFinite(r.value) ? r.text.replace("-", "−") : "");
  };
  const press = (k: Key) => {
    if (k.act === "eq") run();
    else if (k.act === "back") setExpr((s) => s.slice(0, -1));
    else if (k.act === "clear") {
      setExpr("");
      setLine("");
    } else setExpr((s) => s + (k.insert ?? k.label));
    input.current?.focus();
  };

  // drag by the title bar, kept inside the window
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    const r = panel.current!.getBoundingClientRect();
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || !panel.current) return;
    const { width, height } = panel.current.getBoundingClientRect();
    setPos({
      x: Math.min(Math.max(0, e.clientX - drag.current.dx), window.innerWidth - width),
      y: Math.min(Math.max(0, e.clientY - drag.current.dy), window.innerHeight - height),
    });
  };

  return (
    <div
      ref={panel}
      role="region"
      aria-label="Calculator"
      className={cx(
        "fixed z-40 grid w-[min(340px,calc(100vw-24px))] gap-2.5 rounded-lg border border-line bg-sheet p-3 shadow-lg",
        !pos && "right-4 bottom-4",
      )}
      style={pos ? { left: pos.x, top: pos.y } : undefined}
    >
      <div
        className="flex cursor-move touch-none items-center gap-2 select-none"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={() => (drag.current = null)}
      >
        <span className="font-bold">
          <Rich text="Calculator" />
        </span>
        <span className="ml-auto">
          <Segmented
            size="sm"
            label="Angles in"
            value={mode}
            onChange={setMode}
            segments={[
              { value: "deg", label: "Deg" },
              { value: "rad", label: "Rad" },
            ]}
          />
        </span>
        <IconButton size="sm" variant="ghost" label="Close the calculator" onClick={onClose}>
          <IconX />
        </IconButton>
      </div>
      <div className="grid gap-1">
        <div className="min-h-[1.2em] truncate text-right text-[0.8rem] text-gray" aria-live="polite">
          <Rich text={line.replace(/[\\`*_$]/g, (c) => `\\${c}`)} />
        </div>
        <TextField
          ref={input}
          aria-label="Calculation"
          className="text-right font-mono text-[1.1rem]"
          value={expr}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setExpr(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              run();
            }
          }}
        />
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {KEYS.map((k) => (
          <Button
            key={k.label}
            size="sm"
            variant={k.tone === "eq" ? "primary" : k.tone === "num" ? "secondary" : k.tone === "op" ? "soft" : "subtle"}
            className="justify-center px-0"
            aria-label={LABEL[k.label]}
            onClick={() => press(k)}
          >
            {k.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
