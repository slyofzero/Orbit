// check.ts section: the transit light curve. Run: bun run check
import { lightCurve, LIMB, spotShade, starLight, type Spot } from "@/lib/transit";
import { ok } from "@/scripts/checks/helpers";

console.log("transit light curve (lib/transit.ts)");
{
  ok(starLight(1.2, 0, []) === 0 && starLight(0, 0, []) === 1, "star: dark off the disk, full in the middle");
  ok(Math.abs(starLight(0.9999, 0, []) - (1 - LIMB)) < 0.02, "star: the edge is darker by LIMB");
  ok(spotShade(0, 0.1) === 1 && spotShade(0.2, 0.1) === 0, "spot: full in its middle, nothing outside");
  ok(starLight(0.3, 0.2, [[0.3, 0.2, 0.1, 0.8]]) < 0.3 * starLight(0.3, 0.2, []), "spot: darkens the star");

  const xs = Array.from({ length: 81 }, (_, i) => -2 + i * 0.05);
  const plain = lightCurve(0.13, 0.28, [], xs);
  ok(plain[0] === 0 && plain[80] === 0, "curve: nothing blocked before and after");
  ok(Math.max(...plain) === 1 && plain[40] > 0.999, "curve: deepest in the middle, scaled to 1");
  ok(
    plain.every((v, i) => Math.abs(v - plain[80 - i]) < 1e-9),
    "curve: symmetric with no spots",
  );
  ok(plain[30] > plain[25] && plain[25] > plain[22], "curve: deepens towards the middle (limb darkening)");
  const spot: Spot = [0.5, 0.28, 0.1, 0.8];
  const spotted = lightCurve(0.13, 0.28, [spot], xs);
  // x = 0.5 is index 50, its mirror x = -0.5 is index 30
  ok(spotted[50] < spotted[30] - 0.05, "curve: a bump where the planet crosses a spot");
  const off = lightCurve(0.13, 0.28, [[0.5, -0.5, 0.1, 0.8]], xs);
  ok(Math.abs(off[50] - off[30]) < 0.01, "curve: a spot off the planet's path leaves it alone");
}
