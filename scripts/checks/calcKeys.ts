// check.ts section: calcKeys. Run: bun run check
import { createCalculator, type CalcKey } from "@/lib/calcKeys";
import golden from "@/scripts/checks/calcKeys.golden.json";
import { ok } from "@/scripts/checks/helpers";

console.log("calcKeys");

const close = (actual: string, expected: string): boolean => {
  if (actual === expected) return true;
  const a = Number(actual);
  const b = Number(expected);
  return isFinite(a) && isFinite(b) && actual.length > 12 && Math.abs(a - b) <= 4e-14 * Math.abs(b);
};

{
  const failures: string[] = [];
  const entries = Object.entries(golden) as [string, [string, string]][];
  for (const [sequence, [expectedTop, expectedLow]] of entries) {
    const calc = createCalculator();
    if (/(sin|cos|tan)h?(-1)?r\(/.test(expectedTop)) calc.deg = false;
    try {
      for (const key of sequence.split(" ") as CalcKey[]) calc.press(key);
    } catch (error) {
      failures.push(`${sequence}: threw ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    if (calc.top !== expectedTop || !close(calc.low, expectedLow)) {
      failures.push(`${sequence}: expected ${expectedTop}|${expectedLow}, got ${calc.top}|${calc.low}`);
    }
  }
  ok(
    failures.length === 0,
    failures.length === 0
      ? `golden sums (${entries.length})`
      : `golden sums (${failures.length} failed): ${failures.join("; ")}`,
  );
}

{
  const steps: [string, string][] = [
    ["2 + 3 * 4", "2+3*|4"],
    ["( 1 + 2 ) *", "(1+2)*|3"],
    ["2 Exp", "2e+0|2"],
    ["2 Exp 3 +", "2e+3+|2000"],
    ["8 logy 2 pow", "8logxBasey2^|3"],
    ["- 5 + 2 =", "0-5+2|-3"],
    ["2 + * 3 =", "2*3|6"],
    ["9 0 tan + 1 =", "tand(90)|Math Error"],
    ["0 / 0 = + 1 =", "NaN+1|NaN"],
    ["2 Exp + 3 =", "2e+2+3|203"],
    ["2 Exp 3 sq", "2e+0sqr(3)|9"],
    ["( 2 + 3 =", "(2+3|5"],
    ["( )", "(0)|0"],
    ["2 )", "|2"],
    ["2 + 3 = +/-", "|-5"],
    ["2 + 3 = pow 2 =", "5^2|25"],
    ["5 sin +/- + 1 =", "sind(5)-0.08715574274765817+1|0.9128442572523419"],
    ["( 2 + 3 ) +/- =", "(2+3)-5|5"],
    ["2 + 5 +/- =", "2+-5|-3"],
    ["5 sq +/-", "sqr(5)|-25"],
    ["6 inv inv", "reciproc(reciproc(6))|6"],
    ["2 + 3 fact * 2 =", "2+fact(3)*2|14"],
    ["1 2 3 back back back back", "|0"],
    ["5 MS C MR + 2 = M+ C MR", "|12"],
    ["9 . . 5 0 0", "|9.500"],
    ["5 % % =", "5%5|0.25"],
    ["2 + 3 = =", "2+3|5"],
    ["1 2 3 4 5 6 7 8 9 0 1", "|123456789"],
    ["8 logy 2 pow 2 =", "8logxBasey2^2|9"],
    ["2 . =", "2.|2."],
    ["3 sq = + 1 =", "9+1|10"],
    ["( 9 + 1 6 ) sqrt =", "sqrt(25)|5"],
    ["5 0 % sq", "50%sqr(50)|2500"],
    ["2 Exp . 5 =", "2e+0.5|6.324555320336759"],
    ["2 logy 8 +", "2logxBasey8+|0.33333333333333337"],
  ];
  const failures: string[] = [];
  for (const [sequence, expected] of steps) {
    const calc = createCalculator();
    for (const key of sequence.split(" ") as CalcKey[]) calc.press(key);
    const actual = `${calc.top}|${calc.low}`;
    if (actual !== expected) failures.push(`${sequence}: expected ${expected}, got ${actual}`);
  }
  ok(
    failures.length === 0,
    failures.length === 0
      ? `step cases (${steps.length})`
      : `step cases (${failures.length} failed): ${failures.join("; ")}`,
  );
}
