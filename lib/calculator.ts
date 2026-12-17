// The on-screen scientific calculator of the mock exam screen (components/exam/Calculator.tsx), like the one a
// real computer-based exam gives. This file is its maths: a small, safe expression parser (never eval).
//
//   numbers 12, 3.5, .5, 1e-3 · + − × ÷ (also - * /) · ^ power (right to left: 2^3^2 = 2^9)
//   ( ) brackets (missing closing ones are added at the end) · 2π, 3(4), (1)(2): implied ×
//   −x unary minus (−2^2 = −4, as in maths) · n! factorial · x% = x/100
//   π (or pi), e, Ans (the last answer) · functions: sin cos tan asin acos atan sinh cosh tanh
//   ln log (base 10) log2 sqrt √ cbrt abs exp. Trig uses degrees or radians (`deg`).

export type CalcResult = { ok: true; value: number; text: string } | { ok: false; error: string };

const FUNCS: Record<string, (x: number, deg: boolean) => number> = {
  sin: (x, d) => Math.sin(d ? (x * Math.PI) / 180 : x),
  cos: (x, d) => Math.cos(d ? (x * Math.PI) / 180 : x),
  tan: (x, d) => {
    if (d && Math.abs(((x % 180) + 180) % 180) === 90) return NaN; // tan 90° is undefined
    return Math.tan(d ? (x * Math.PI) / 180 : x);
  },
  asin: (x, d) => (d ? (Math.asin(x) * 180) / Math.PI : Math.asin(x)),
  acos: (x, d) => (d ? (Math.acos(x) * 180) / Math.PI : Math.acos(x)),
  atan: (x, d) => (d ? (Math.atan(x) * 180) / Math.PI : Math.atan(x)),
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  ln: Math.log,
  log: Math.log10,
  log2: Math.log2,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  exp: Math.exp,
};

type Tok = { k: "num"; v: number } | { k: "id"; v: string } | { k: "op"; v: string };

function tokens(src: string): Tok[] {
  const s = src
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/[−–]/g, "-")
    .replace(/√/g, " sqrt ")
    .replace(/π/g, " pi ");
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (num) {
      out.push({ k: "num", v: Number(num[0]) });
      i += num[0].length;
      continue;
    }
    const id = /^[a-z][a-z0-9]*/i.exec(s.slice(i));
    if (id) {
      out.push({ k: "id", v: id[0].toLowerCase() });
      i += id[0].length;
      continue;
    }
    if ("+-*/^()!%".includes(c)) {
      out.push({ k: "op", v: c });
      i++;
      continue;
    }
    throw new Error(`"${c}" isn't something the calculator knows`);
  }
  return out;
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) throw new Error("n! needs a whole number of 0 or more");
  if (n > 170) return Infinity;
  let r = 1;
  for (let k = 2; k <= n; k++) r *= k;
  return r;
}

/** Evaluates `src`. `ans` is what "Ans" stands for; `deg` makes trig use degrees. */
export function calculate(src: string, opts: { deg?: boolean; ans?: number } = {}): CalcResult {
  const deg = opts.deg ?? true;
  let t: Tok[];
  try {
    t = tokens(src);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  if (!t.length) return { ok: false, error: "Type a calculation first" };
  let i = 0;
  const peek = () => t[i];
  const isOp = (v: string) => peek()?.k === "op" && peek()!.v === v;
  // a token that can start a value, so "2π" or "3(4)" multiply
  const startsValue = () => {
    const p = peek();
    return !!p && (p.k === "num" || p.k === "id" || (p.k === "op" && p.v === "("));
  };

  function expr(): number {
    let v = term();
    while (isOp("+") || isOp("-")) {
      const op = t[i++].v;
      const r = term();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  }
  function term(): number {
    let v = unary();
    for (;;) {
      if (isOp("*") || isOp("/")) {
        const op = t[i++].v;
        const r = unary();
        v = op === "*" ? v * r : v / r;
      } else if (startsValue()) v *= unary();
      else return v;
    }
  }
  function unary(): number {
    if (isOp("-")) {
      i++;
      return -unary();
    }
    if (isOp("+")) {
      i++;
      return unary();
    }
    return power();
  }
  function power(): number {
    const base = postfix();
    if (isOp("^")) {
      i++;
      return Math.pow(base, unary());
    }
    return base;
  }
  function postfix(): number {
    let v = primary();
    for (;;) {
      if (isOp("!")) {
        i++;
        v = factorial(v);
      } else if (isOp("%")) {
        i++;
        v = v / 100;
      } else return v;
    }
  }
  function primary(): number {
    const p = t[i++];
    if (!p) throw new Error("The calculation stops too soon");
    if (p.k === "num") return p.v;
    if (p.k === "op" && p.v === "(") {
      const v = expr();
      if (isOp(")"))
        i++; // a missing ")" at the end is fine
      else if (peek()) throw new Error("A bracket isn't closed");
      return v;
    }
    if (p.k === "id") {
      if (p.v === "pi") return Math.PI;
      if (p.v === "e") return Math.E;
      if (p.v === "ans") return opts.ans ?? 0;
      const f = FUNCS[p.v];
      if (!f) throw new Error(`"${p.v}" isn't something the calculator knows`);
      // sin 30 and sin(30) both work; with no bracket the function takes the next value (with its power)
      return f(isOp("(") ? primary() : power(), deg);
    }
    throw new Error(`"${p.v}" is in the wrong place`);
  }

  try {
    const v = expr();
    if (i < t.length)
      throw new Error(t[i].v === ")" ? "There is a ) with no ( before it" : "Something is in the wrong place");
    if (Number.isNaN(v)) return { ok: false, error: "Not a number (e.g. √ of a negative, or 0 ÷ 0)" };
    return { ok: true, value: v, text: formatNumber(v) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** A result as the display shows it: at most 12 significant digits, so sin 180° shows 0, not 1.22e-16. */
export function formatNumber(v: number): string {
  if (!Number.isFinite(v)) return v > 0 ? "∞" : "−∞";
  if (Math.abs(v) < 1e-12) return "0";
  const r = Number(v.toPrecision(12));
  const a = Math.abs(r);
  if (a >= 1e15 || a < 1e-9) return r.toExponential(8).replace(/\.?0+e/, "e");
  return String(r);
}
