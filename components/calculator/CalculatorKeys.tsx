"use client";
import type { ReactNode } from "react";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import type { CalcKey } from "@/lib/calcKeys";

type KeyItem =
  | { kind: "unit" }
  | {
      kind: "key";
      key: CalcKey;
      label: ReactNode;
      tone?: string;
      spoken: string;
    };

const LEFT_KEYS: KeyItem[] = [
  { kind: "key", key: "mod", label: "mod", spoken: "remainder" },
  { kind: "unit" },
  { kind: "key", key: "sinh", label: "sinh", tone: "calc-k-s", spoken: "hyperbolic sine" },
  { kind: "key", key: "cosh", label: "cosh", tone: "calc-k-s", spoken: "hyperbolic cosine" },
  { kind: "key", key: "tanh", label: "tanh", tone: "calc-k-s", spoken: "hyperbolic tangent" },
  { kind: "key", key: "Exp", label: "Exp", spoken: "times ten to the power" },
  { kind: "key", key: "(", label: "(", spoken: "open bracket" },
  { kind: "key", key: ")", label: ")", spoken: "close bracket" },
  {
    kind: "key",
    key: "asinh",
    label: (
      <>
        sinh<sup>-1</sup>
      </>
    ),
    tone: "calc-k-s",
    spoken: "inverse sinh",
  },
  {
    kind: "key",
    key: "acosh",
    label: (
      <>
        cosh<sup>-1</sup>
      </>
    ),
    tone: "calc-k-s",
    spoken: "inverse cosh",
  },
  {
    kind: "key",
    key: "atanh",
    label: (
      <>
        tanh<sup>-1</sup>
      </>
    ),
    tone: "calc-k-s",
    spoken: "inverse tanh",
  },
  {
    kind: "key",
    key: "log2",
    label: (
      <>
        log<sub>2</sub>x
      </>
    ),
    spoken: "log base 2",
  },
  { kind: "key", key: "ln", label: "ln", spoken: "natural log" },
  { kind: "key", key: "log", label: "log", spoken: "log base 10" },
  { kind: "key", key: "pi", label: "π", spoken: "pi" },
  { kind: "key", key: "e", label: "e", spoken: "e" },
  { kind: "key", key: "fact", label: "n!", spoken: "factorial" },
  {
    kind: "key",
    key: "logy",
    label: (
      <>
        log<sub>y</sub>x
      </>
    ),
    spoken: "log of x to base y",
  },
  {
    kind: "key",
    key: "exp",
    label: (
      <>
        e<sup>x</sup>
      </>
    ),
    spoken: "e to the power x",
  },
  {
    kind: "key",
    key: "10x",
    label: (
      <>
        10<sup>x</sup>
      </>
    ),
    spoken: "ten to the power x",
  },
  { kind: "key", key: "sin", label: "sin", tone: "calc-k-s", spoken: "sine" },
  { kind: "key", key: "cos", label: "cos", tone: "calc-k-s", spoken: "cosine" },
  { kind: "key", key: "tan", label: "tan", tone: "calc-k-s", spoken: "tangent" },
  {
    kind: "key",
    key: "pow",
    label: (
      <>
        x<sup>y</sup>
      </>
    ),
    spoken: "x to the power y",
  },
  {
    kind: "key",
    key: "cube",
    label: (
      <>
        x<sup>3</sup>
      </>
    ),
    spoken: "cube",
  },
  {
    kind: "key",
    key: "sq",
    label: (
      <>
        x<sup>2</sup>
      </>
    ),
    spoken: "square",
  },
  {
    kind: "key",
    key: "asin",
    label: (
      <>
        sin<sup>-1</sup>
      </>
    ),
    tone: "calc-k-s",
    spoken: "inverse sin",
  },
  {
    kind: "key",
    key: "acos",
    label: (
      <>
        cos<sup>-1</sup>
      </>
    ),
    tone: "calc-k-s",
    spoken: "inverse cos",
  },
  {
    kind: "key",
    key: "atan",
    label: (
      <>
        tan<sup>-1</sup>
      </>
    ),
    tone: "calc-k-s",
    spoken: "inverse tan",
  },
  {
    kind: "key",
    key: "root",
    label: (
      <>
        <sup>y</sup>√x
      </>
    ),
    spoken: "y-th root of x",
  },
  {
    kind: "key",
    key: "cbrt",
    label: (
      <>
        <sup>3</sup>√
      </>
    ),
    spoken: "cube root",
  },
  { kind: "key", key: "abs", label: "|x|", spoken: "absolute value" },
];

const RIGHT_KEYS: KeyItem[] = [
  { kind: "key", key: "MC", label: "MC", tone: "calc-k-m", spoken: "memory clear" },
  { kind: "key", key: "MR", label: "MR", tone: "calc-k-m", spoken: "memory recall" },
  { kind: "key", key: "MS", label: "MS", tone: "calc-k-m", spoken: "memory store" },
  { kind: "key", key: "M+", label: "M+", tone: "calc-k-m", spoken: "add to memory" },
  { kind: "key", key: "M-", label: "M-", tone: "calc-k-m", spoken: "take away from memory" },
  {
    kind: "key",
    key: "back",
    label: (
      <svg className="calc-back-svg" viewBox="0 0 26 12" aria-hidden="true">
        <path d="M25 6H2M7 1L2 6L7 11" />
      </svg>
    ),
    tone: "calc-k-red calc-dbl",
    spoken: "delete last digit",
  },
  { kind: "key", key: "C", label: "C", tone: "calc-k-red", spoken: "clear" },
  { kind: "key", key: "+/-", label: "+/-", tone: "calc-k-red", spoken: "change sign" },
  { kind: "key", key: "sqrt", label: "√", spoken: "square root" },
  { kind: "key", key: "7", label: "7", tone: "calc-k-n", spoken: "7" },
  { kind: "key", key: "8", label: "8", tone: "calc-k-n", spoken: "8" },
  { kind: "key", key: "9", label: "9", tone: "calc-k-n", spoken: "9" },
  { kind: "key", key: "/", label: "/", tone: "calc-k-o", spoken: "divide" },
  { kind: "key", key: "%", label: "%", tone: "calc-k-o", spoken: "percent of" },
  { kind: "key", key: "4", label: "4", tone: "calc-k-n", spoken: "4" },
  { kind: "key", key: "5", label: "5", tone: "calc-k-n", spoken: "5" },
  { kind: "key", key: "6", label: "6", tone: "calc-k-n", spoken: "6" },
  { kind: "key", key: "*", label: "*", tone: "calc-k-o", spoken: "times" },
  { kind: "key", key: "inv", label: "1/x", spoken: "one over x" },
  { kind: "key", key: "1", label: "1", tone: "calc-k-n", spoken: "1" },
  { kind: "key", key: "2", label: "2", tone: "calc-k-n", spoken: "2" },
  { kind: "key", key: "3", label: "3", tone: "calc-k-n", spoken: "3" },
  { kind: "key", key: "-", label: "-", tone: "calc-k-o", spoken: "minus" },
  { kind: "key", key: "=", label: "=", tone: "calc-k-eq calc-eq", spoken: "equals" },
  { kind: "key", key: "0", label: "0", tone: "calc-k-n calc-dbl", spoken: "0" },
  { kind: "key", key: ".", label: ".", tone: "calc-k-n", spoken: "point" },
  { kind: "key", key: "+", label: "+", tone: "calc-k-o", spoken: "plus" },
];

export interface CalculatorKeysProps {
  deg: boolean;
  radioName: string;
  onDegChange: (useDegrees: boolean) => void;
  onPress: (key: CalcKey) => void;
}

/** Two-block key pad in the exact order and grouping of the exam calculator. */
export function CalculatorKeys({ deg, radioName, onDegChange, onPress }: CalculatorKeysProps) {
  const renderItem = (item: KeyItem) => {
    if (item.kind === "unit") {
      return (
        <fieldset key="unit" className="calc-unit">
          <legend className="sr-only">{txt("Angles in")}</legend>
          <label>
            <input type="radio" name={radioName} value="Deg" checked={deg} onChange={() => onDegChange(true)} />
            {txt("Deg")}
          </label>
          <label>
            <input type="radio" name={radioName} value="Rad" checked={!deg} onChange={() => onDegChange(false)} />
            {txt("Rad")}
          </label>
        </fieldset>
      );
    }

    return (
      <button
        key={item.key}
        type="button"
        className={cx(item.tone)}
        aria-label={item.spoken}
        onClick={() => onPress(item.key)}
      >
        <span>{typeof item.label === "string" ? txt(item.label) : item.label}</span>
      </button>
    );
  };

  return (
    <div className="calc-pad">
      <div>{LEFT_KEYS.map(renderItem)}</div>
      <div>{RIGHT_KEYS.map(renderItem)}</div>
    </div>
  );
}
