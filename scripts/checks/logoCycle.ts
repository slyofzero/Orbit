// check.ts section: logo cycle. Run: bun run check
import { LOGO_MAX_MS, LOGO_MIN_MS, firstLogo, logoDelay, nextLogo } from "@/lib/logoCycle";
import { ok } from "@/scripts/checks/helpers";

console.log("logo cycle (lib/logoCycle.ts)");
{
  ok(logoDelay(0) === 10 * 60_000 && LOGO_MIN_MS === 10 * 60_000, "delay: shortest is 10 minutes");
  ok(logoDelay(0.999999) <= LOGO_MAX_MS && logoDelay(1) === 25 * 60_000, "delay: longest is 25 minutes");
  ok(logoDelay(0.5) === 17.5 * 60_000, "delay: halfway is 17.5 minutes");
  ok(firstLogo(8, 0) === 0 && firstLogo(8, 0.999999) === 7 && firstLogo(8, 1) === 7, "first: any of the 8 marks");
  let differs = true;
  let covers = new Set<number>();
  for (let cur = 0; cur < 8; cur++)
    for (let k = 0; k < 100; k++) {
      const n = nextLogo(cur, 8, k / 100);
      if (n === cur || n < 0 || n > 7) differs = false;
      if (cur === 3) covers.add(n);
    }
  ok(differs, "next: always a different mark, in range");
  ok(covers.size === 7, "next: every other mark can come next");
  ok(nextLogo(5, 8, 1) !== 5, "next: r = 1 still differs");
  ok(nextLogo(0, 1, 0.5) === 0, "next: one mark stays");
}
