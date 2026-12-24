// check.ts section: calculator. Run: bun run check
import { calculate, formatNumber } from "@/lib/calculator";
import { ok } from "@/scripts/checks/helpers";

console.log("calculator");
{
  const v = (s: string, o?: { deg?: boolean; ans?: number }) => {
    const r = calculate(s, o);
    return r.ok ? r.text : `ERR ${r.error}`;
  };
  ok(v("1+2*3") === "7" && v("(1+2)*3") === "9", "precedence and brackets");
  ok(v("2^3^2") === "512", "power goes right to left");
  ok(v("-2^2") === "-4" && v("2^-1") === "0.5", "unary minus and powers");
  ok(v("10÷4") === "2.5" && v("3×4−5") === "7", "the display's × ÷ − signs");
  ok(v("2π") === v("2*pi") && v("3(4)") === "12" && v("(1+1)(2+2)") === "8", "implied multiplication");
  ok(v("5!") === "120" && v("0!") === "1" && v("2.5!").startsWith("ERR"), "factorial");
  ok(v("50%") === "0.5" && v("200*10%") === "20", "percent");
  ok(v("sin(30)") === "0.5" && v("sin 30") === "0.5" && v("cos(180)") === "-1", "trig in degrees");
  ok(v("sin(180)") === "0" && v("tan(45)") === "1", "tiny rounding errors show as 0 / 1");
  ok(v("sin(pi/2)", { deg: false }) === "1" && v("asin(1)") === "90", "radians and inverse trig");
  ok(v("tan(90)").startsWith("ERR"), "tan 90° is not a number");
  ok(v("log(1000)") === "3" && v("ln(e)") === "1" && v("log2(8)") === "3", "logs");
  ok(v("√16") === "4" && v("sqrt(2)^2") === "2" && v("√-1").startsWith("ERR"), "square roots");
  ok(v("Ans*2", { ans: 21 }) === "42", "Ans is the last answer");
  ok(v("(1+2") === "3", "a missing ) at the end is added");
  ok(v("1+2)").startsWith("ERR") && v("2+").startsWith("ERR") && v("").startsWith("ERR"), "broken input is refused");
  ok(v("2$3").startsWith("ERR") && v("foo(2)").startsWith("ERR"), "unknown signs and names are refused");
  ok(v("1/0") === "∞" && v("1e3+1") === "1001", "infinity and e notation");
  ok(formatNumber(0.1 + 0.2) === "0.3" && formatNumber(1e20) === "1e+20", "number formatting");
}
