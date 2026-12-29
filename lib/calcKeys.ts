// Key-by-key scientific calculator engine, matching the calculator in computer-based exams.
// Odd results and quirks are deliberate (e.g. left-to-right powers, "2." staying "2." on =,
// sinh showing "sinhd", 2 * 8 logy 2 taking the log of 16): never "fix" the maths here.
// Pure state machine with no DOM code; screens render `top`, `low`, `mem` and toggle `deg`.

type DigitKey = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | ".";
type ConstantKey = "pi" | "e";
type MemoryKey = "MC" | "MR" | "MS" | "M+" | "M-";
type EditKey = "C" | "back" | "+/-";
type BracketKey = "(" | ")";
type OperatorKey = "+" | "-" | "*" | "/" | "mod" | "%" | "pow" | "Exp" | "logy" | "root";
type FunctionKey =
  | "sin"
  | "cos"
  | "tan"
  | "asin"
  | "acos"
  | "atan"
  | "sinh"
  | "cosh"
  | "tanh"
  | "asinh"
  | "acosh"
  | "atanh"
  | "log2"
  | "ln"
  | "log"
  | "fact"
  | "exp"
  | "10x"
  | "inv"
  | "cube"
  | "sq"
  | "cbrt"
  | "sqrt"
  | "abs";

/** Every key accepted by the key-by-key calculator. */
export type CalcKey = DigitKey | ConstantKey | MemoryKey | EditKey | BracketKey | OperatorKey | FunctionKey | "=";

export interface KeyCalculator {
  press(key: CalcKey): void;
  reset(): void;
  readonly top: string;
  readonly low: string;
  readonly mem: boolean;
  deg: boolean;
}

type MathOutcome = number | "bad";
type InputMode = "val" | "num" | "op" | "fn" | "par" | "res";
interface OpenBracket {
  openAt: number;
}
type StackItem = number | OperatorKey | OpenBracket;

const PRECEDENCE: Record<OperatorKey, number> = {
  "+": 1,
  "-": 1,
  "*": 2,
  "/": 2,
  mod: 2,
  "%": 3,
  pow: 3,
  Exp: 3,
  logy: 3,
  root: 3,
};

const OPERATOR_TEXT: Partial<Record<OperatorKey, string>> = {
  pow: "^",
  mod: "mod",
  Exp: "e+0",
  logy: "logxBasey",
  root: "yroot",
};

const operatorText = (operator: OperatorKey): string => OPERATOR_TEXT[operator] ?? operator;

const isOpenBracket = (item: StackItem | undefined): item is OpenBracket => typeof item === "object" && item !== null;
const isOperator = (item: StackItem | undefined): item is OperatorKey => typeof item === "string" && item in PRECEDENCE;
const isNumber = (item: StackItem | undefined): item is number => typeof item === "number";
const isDigitKey = (key: CalcKey): key is DigitKey => key.length === 1 && ((key >= "0" && key <= "9") || key === ".");
const isFunctionKey = (key: CalcKey): key is FunctionKey => key in FUNCTION_KEYS;
const isOperatorKey = (key: CalcKey): key is OperatorKey => key in PRECEDENCE;

// Powers of 10 produced by `10^x` (|x| > 22) or `10x` print as "1.000000e+..." like the exam calculator.
const bigPowersOfTen = new Set<number>();

const isLeadingOneScientific = (value: number): boolean => /^-?1(\.0{8,}\d*)?e/.test(value.toString());

function cleanNumber(value: number): number {
  if (!isFinite(value) || !value) return value || (value === 0 ? 0 : value);
  if (/e/.test(String(value))) return value;
  const rounded = +value.toPrecision(14);
  return String(rounded).replace(/[-.]/g, "").replace(/^0+/, "").length <= 12 ? rounded : value;
}

function formatDisplay(value: number): string {
  const cleaned = cleanNumber(value);
  if (bigPowersOfTen.has(cleaned) && isLeadingOneScientific(cleaned)) return cleaned.toExponential(6);
  const text = String(cleaned === 0 ? 0 : cleaned);
  return /^-?\de-7$/.test(text) ? cleaned.toFixed(7) : text;
}

const GAMMA_COEFFICIENTS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];

function gamma(z: number): number {
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  const shifted = z - 1;
  let sum = GAMMA_COEFFICIENTS[0];
  for (let index = 1; index < 9; index++) sum += GAMMA_COEFFICIENTS[index] / (shifted + index);
  const base = shifted + 7 + 0.5;
  return Math.sqrt(2 * Math.PI) * base ** (shifted + 0.5) * Math.exp(-base) * sum;
}

function factorial(n: number): MathOutcome {
  if (n < 0) return "bad";
  if (n > 170) return Infinity;
  if (!Number.isInteger(n)) return gamma(n + 1);
  let product = 1;
  for (let factor = 2; factor <= n; factor++) product *= factor;
  return product;
}

const snapNearZero = (value: number): number => (Math.abs(value) < 1e-15 ? 0 : value);

const OPERATORS: Record<OperatorKey, (left: number, right: number) => number> = {
  "+": (left, right) => left + right,
  "-": (left, right) => left - right,
  "*": (left, right) => left * right,
  "/": (left, right) => left / right,
  mod: (left, right) => left % right,
  "%": (left, right) => (left * right) / 100,
  Exp: (left, right) => left * 10 ** right,
  logy: (left, right) => Math.log(left) / Math.log(right),
  root: (left, right) => (left < 0 && right % 2 ? -((-left) ** (1 / right)) : left ** (1 / right)),
  pow: (left, right) => {
    const result = left ** right;
    if (left === 10 && Math.abs(right) > 22) bigPowersOfTen.add(result);
    return result;
  },
};

interface FunctionSpec {
  label: (useDegrees: boolean) => string;
  compute: (value: number, useDegrees: boolean) => MathOutcome;
}

const toRadians = (value: number, useDegrees: boolean): number => (useDegrees ? (value * Math.PI) / 180 : value);
const fromRadians = (value: number, useDegrees: boolean): number => (useDegrees ? (value * 180) / Math.PI : value);
const checkUnitRange = (value: number): "bad" | null => (Math.abs(value) > 1 ? "bad" : null);
const angleSuffix = (useDegrees: boolean): string => (useDegrees ? "d" : "r");
const E = Math.E;

const FUNCTION_KEYS: Record<FunctionKey, FunctionSpec> = {
  sin: {
    label: (useDegrees) => "sin" + angleSuffix(useDegrees),
    compute: (value, useDegrees) => snapNearZero(Math.sin(toRadians(value, useDegrees))),
  },
  cos: {
    label: (useDegrees) => "cos" + angleSuffix(useDegrees),
    compute: (value, useDegrees) => snapNearZero(Math.cos(toRadians(value, useDegrees))),
  },
  tan: {
    label: (useDegrees) => "tan" + angleSuffix(useDegrees),
    compute: (value, useDegrees) => {
      const radians = toRadians(value, useDegrees);
      return Math.abs(Math.cos(radians)) < 1e-15 ? "bad" : snapNearZero(Math.tan(radians));
    },
  },
  asin: {
    label: (useDegrees) => "asin" + angleSuffix(useDegrees),
    compute: (value, useDegrees) => checkUnitRange(value) ?? fromRadians(Math.asin(value), useDegrees),
  },
  acos: {
    label: (useDegrees) => "acos" + angleSuffix(useDegrees),
    compute: (value, useDegrees) => checkUnitRange(value) ?? fromRadians(Math.acos(value), useDegrees),
  },
  atan: {
    label: (useDegrees) => "atan" + angleSuffix(useDegrees),
    compute: (value, useDegrees) => fromRadians(Math.atan(value), useDegrees),
  },
  sinh: {
    label: (useDegrees) => "sinh" + angleSuffix(useDegrees),
    compute: (value) => (E ** value - E ** -value) / 2,
  },
  cosh: {
    label: (useDegrees) => "cosh" + angleSuffix(useDegrees),
    compute: (value) => (E ** value + E ** -value) / 2,
  },
  tanh: {
    label: (useDegrees) => "tanh" + angleSuffix(useDegrees),
    compute: (value) =>
      Math.abs(value) > 300 ? Math.sign(value) : (E ** value - E ** -value) / (E ** value + E ** -value),
  },
  asinh: {
    label: (useDegrees) => "sinh-1" + angleSuffix(useDegrees),
    compute: (value) => Math.asinh(value),
  },
  acosh: {
    label: (useDegrees) => "cosh-1" + angleSuffix(useDegrees),
    compute: (value) => Math.acosh(value),
  },
  atanh: {
    label: (useDegrees) => "tanh-1" + angleSuffix(useDegrees),
    compute: (value) => Math.atanh(value),
  },
  log2: { label: () => "logXbase2", compute: (value) => Math.log(value) / Math.LN2 },
  ln: { label: () => "ln", compute: (value) => Math.log(value) },
  log: { label: () => "log", compute: (value) => Math.log(value) / Math.LN10 },
  fact: { label: () => "fact", compute: (value) => factorial(value) },
  exp: { label: () => "powe", compute: (value) => Math.exp(value) },
  "10x": {
    label: () => "powten",
    compute: (value) => {
      const result = 10 ** value;
      bigPowersOfTen.add(result);
      return result;
    },
  },
  inv: { label: () => "reciproc", compute: (value) => 1 / value },
  cube: { label: () => "cube", compute: (value) => value ** 3 },
  sq: { label: () => "sqr", compute: (value) => value * value },
  cbrt: { label: () => "cuberoot", compute: (value) => Math.cbrt(value) },
  sqrt: { label: () => "sqrt", compute: (value) => Math.sqrt(value) },
  abs: { label: () => "abs", compute: (value) => Math.abs(value) },
};

/** Creates one independent key-by-key calculator instance, starting in degrees mode. */
export function createCalculator(): KeyCalculator {
  /** Whether trig functions take and return degrees (true) or radians (false). */
  let useDegrees = true;
  /** Numeric value held in calculator memory. */
  let memory = 0;
  /** Whether a value has been stored in memory (controls the "M" indicator). */
  let hasMemory = false;
  /** Committed expression text shown on the upper display line. */
  let topLine = "";
  /** Formatted text for the current function call or bracket group before it is committed to topLine. */
  let pendingExpr: string | null = null;
  /** Text currently shown on the main display line. */
  let display = "0";
  /** What the previous key left on screen:
   *  - "val": fresh value (initial 0, constant, MR, or after MS/M+/M- on typed digits)
   *  - "num": user is actively typing digits
   *  - "op": waiting for an operand after a binary operator or "("
   *  - "fn": showing the result of a unary function
   *  - "par": showing the result of a closed ")" bracket group
   *  - "res": showing the final result after "="
   */
  let mode: InputMode = "val";
  /** True when "+/-" toggled the sign of a pending function or bracket expression. */
  let negatedExpr = false;
  /** Pending operands, binary operators, and open-bracket markers. */
  let stack: StackItem[] = [];
  /** Bracket result remembered when digits are typed right after ")", so "=" still uses it. */
  let staleValue: number | null = null;

  const reset = (): void => {
    topLine = "";
    pendingExpr = null;
    display = "0";
    mode = "val";
    negatedExpr = false;
    stack = [];
    staleValue = null;
  };

  const isDead = (): boolean => display === "Math Error" || /Infinity/.test(display);
  const currentValue = (): number => Number(display);
  const showResult = (value: MathOutcome): void => {
    display = value === "bad" ? "Math Error" : formatDisplay(value);
  };

  const clearAfterResult = (): void => {
    if (mode === "res") {
      topLine = "";
      stack = [];
      pendingExpr = null;
    }
  };

  // Text of the operand being committed to topLine; Exp formats its exponent as 2e+3 / 2e-3.
  const currentWord = (): string => {
    let text = pendingExpr === null ? display : pendingExpr + (negatedExpr ? display : "");
    if (pendingExpr === null && topLine.endsWith("e+0")) {
      topLine = topLine.slice(0, -2);
      text = (Number(display) < 0 ? "" : "+") + text;
    }
    return text;
  };

  const collapse = (minPrecedence: number): void => {
    while (stack.length > 2) {
      const pendingOp = stack[stack.length - 2];
      if (!isOperator(pendingOp) || PRECEDENCE[pendingOp] < minPrecedence) break;
      const right = stack.pop();
      const operator = stack.pop();
      const left = stack.pop();
      if (!isNumber(left) || !isOperator(operator) || !isNumber(right)) break;
      stack.push(cleanNumber(OPERATORS[operator](left, right)));
    }
  };

  const pressDigit = (key: DigitKey): void => {
    if (mode === "num") {
      if (key === "." && display.includes(".")) return;
      if (display.replace("-", "").length >= 9) return;
      display = display === "0" && key !== "." ? key : display + key;
    } else {
      const previousBracket = mode === "par" ? currentValue() : null;
      clearAfterResult();
      pendingExpr = null;
      negatedExpr = false;
      staleValue = previousBracket;
      display = key === "." ? "0." : key;
      mode = "num";
    }
  };

  const pressConstant = (key: ConstantKey): void => {
    clearAfterResult();
    pendingExpr = null;
    negatedExpr = false;
    display = String(key === "pi" ? Math.PI : E);
    mode = "val";
  };

  const pressMemory = (key: MemoryKey): void => {
    if (key === "MR") {
      clearAfterResult();
      pendingExpr = null;
      negatedExpr = false;
      showResult(memory);
      mode = "val";
      return;
    }
    const value = currentValue() || 0;
    memory = key === "MS" ? value : cleanNumber(key === "M+" ? memory + value : memory - value);
    hasMemory = true;
    if (mode === "num") mode = "val";
  };

  const pressBackspace = (): void => {
    if (mode !== "num") return;
    display = display.length < 2 || (display.length === 2 && display[0] === "-") ? "0" : display.slice(0, -1);
  };

  const pressToggleSign = (): void => {
    if (display === "0" || display === "NaN") return;
    if (mode === "res") {
      clearAfterResult();
      mode = "val";
    }
    display = display[0] === "-" ? display.slice(1) : "-" + display;
    if (pendingExpr !== null) negatedExpr = !negatedExpr;
    else if (mode === "op") mode = "val";
  };

  const pressOpenBracket = (): void => {
    if (mode === "res") {
      stack = [];
      pendingExpr = null;
    }
    if (pendingExpr !== null) topLine += pendingExpr;
    pendingExpr = null;
    negatedExpr = false;
    stack.push({ openAt: topLine.length });
    topLine += "(";
    display = "0";
    mode = "op";
  };

  const pressCloseBracket = (): void => {
    let openIndex = -1;
    for (let index = stack.length - 1; index >= 0; index--) {
      if (isOpenBracket(stack[index])) {
        openIndex = index;
        break;
      }
    }
    if (openIndex < 0) return;
    const word = currentWord();
    topLine += word;
    stack.push(currentValue());
    collapse(0);
    const evaluated = stack.pop();
    while (stack.length > 0 && !isOpenBracket(stack[stack.length - 1])) stack.pop();
    const opener = stack.pop();
    if (!isOpenBracket(opener) || !isNumber(evaluated)) return;
    pendingExpr = topLine.slice(opener.openAt) + ")";
    topLine = topLine.slice(0, opener.openAt);
    negatedExpr = false;
    showResult(evaluated);
    mode = "par";
  };

  const pressFunction = (key: FunctionKey): void => {
    const spec = FUNCTION_KEYS[key];
    const value = currentValue();
    const inner = mode === "fn" && !negatedExpr ? (pendingExpr ?? "") : formatDisplay(value);
    clearAfterResult();
    pendingExpr = `${spec.label(useDegrees)}(${inner})`;
    negatedExpr = false;
    showResult(spec.compute(value, useDegrees));
    mode = "fn";
  };

  const pressOperator = (key: OperatorKey): void => {
    const topItem = stack[stack.length - 1];
    if (mode === "op" && isOperator(topItem)) {
      const previousOp = stack.pop();
      const previousValue = stack.pop();
      if (previousOp === "Exp" && previousValue !== undefined) {
        stack.push(previousValue, previousOp);
        mode = "val";
        press(key);
        return;
      }
      if (isOperator(previousOp)) topLine = topLine.slice(0, -operatorText(previousOp).length);
      if (previousValue !== undefined) stack.push(previousValue);
    } else {
      const word = mode === "res" ? "" : currentWord();
      const value = currentValue();
      if (mode === "res") {
        clearAfterResult();
        topLine = display;
      } else {
        topLine += word;
      }
      stack.push(value);
    }
    collapse(key === "logy" ? 2 : PRECEDENCE[key]); // as in the exam, 2 * 8 log 2 takes the log of 16
    const result = stack[stack.length - 1];
    if (isNumber(result)) showResult(result);
    stack.push(key);
    topLine += operatorText(key);
    pendingExpr = null;
    negatedExpr = false;
    if (!isDead()) mode = "op";
  };

  const pressEquals = (): void => {
    if (mode === "res") return;
    const value = staleValue ?? (mode === "par" && negatedExpr ? -currentValue() : currentValue());
    const word = currentWord();
    topLine += word;
    pendingExpr = null;
    negatedExpr = false;
    stack.push(value);
    for (;;) {
      collapse(0);
      const item = stack.pop();
      if (isOpenBracket(stack[stack.length - 1])) {
        stack.pop();
        if (item !== undefined) stack.push(item);
      } else {
        if (isNumber(item) && (display !== "2." || stack.length > 0)) showResult(item);
        stack = [];
        break;
      }
      if (stack.length === 1) {
        const finalValue = stack.pop();
        if (isNumber(finalValue)) showResult(finalValue);
        stack = [];
        break;
      }
    }
    mode = "res";
  };

  const press = (key: CalcKey): void => {
    if (!isDigitKey(key) && key !== "=" && key !== "back") staleValue = null;
    if (key === "C") {
      reset();
      return;
    }
    if (key === "MC") {
      memory = 0;
      hasMemory = false;
      return;
    }
    if (isDead()) return;
    if (isDigitKey(key)) pressDigit(key);
    else if (key === "pi" || key === "e") pressConstant(key);
    else if (key === "MR" || key === "MS" || key === "M+" || key === "M-") pressMemory(key);
    else if (key === "back") pressBackspace();
    else if (key === "+/-") pressToggleSign();
    else if (key === "(") pressOpenBracket();
    else if (key === ")") pressCloseBracket();
    else if (isFunctionKey(key)) pressFunction(key);
    else if (isOperatorKey(key)) pressOperator(key);
    else if (key === "=") pressEquals();
  };

  return {
    press,
    reset,
    get top() {
      return isDead() && pendingExpr === null ? topLine : topLine + (pendingExpr ?? "");
    },
    get low() {
      return display;
    },
    get mem() {
      return hasMemory;
    },
    get deg() {
      return useDegrees;
    },
    set deg(value: boolean) {
      useDegrees = value;
    },
  };
}
