// check.ts section: kolam. Run: bun run check
import { kolam, kolamDone, kolamDots } from "@/lib/kolam";
import { ok } from "@/scripts/checks/helpers";

console.log("kolam");
{
  const dots = kolamDots(9, 2);
  const sizes = Array.from({ length: 101 }, (_, i) => kolamDone(dots, i / 100).size);
  ok(
    sizes[0] === 0 && sizes[100] === dots.length,
    "nothing solved draws no line, everything solved goes round every dot",
  );
  ok(sizes[1] > 0 && sizes[99] < dots.length, "one solved question shows, and only the last one finishes the floor");
  ok(
    sizes.every((size, i) => i === 0 || size >= sizes[i - 1]),
    "solving more never takes a loop away",
  );
  const half = kolamDone(dots, 0.5);
  ok(
    [...half].every((spot) => {
      const [x, y] = spot.split(",").map(Number);
      return half.has(`${-x || 0},${y}`) && half.has(`${x},${-y || 0}`);
    }),
    "the same left and right, top and bottom",
  );
  const { lines } = kolam(9, 2, 1);
  ok(lines.length === dots.length && !lines.join("").includes("NaN"), "one clean line round every dot");
}
