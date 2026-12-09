// check.ts section: the constellations the Constellation cosmic event draws. Run: bun run check
import { CONSTELLATIONS, chart, drawPlan } from "@/lib/constellations";
import { ok } from "@/scripts/checks/helpers";

console.log("constellations (lib/constellations.ts)");
{
  ok(CONSTELLATIONS.length >= 15, "a good list of constellations");
  ok(new Set(CONSTELLATIONS.map((c) => c.name)).size === CONSTELLATIONS.length, "names are unique");
  ok(
    CONSTELLATIONS.every((c) =>
      c.lines.every(([a, b]) => a !== b && a >= 0 && b >= 0 && a < c.stars.length && b < c.stars.length),
    ),
    "every line joins two different stars of its constellation",
  );
  ok(
    CONSTELLATIONS.every(
      (c) => new Set(c.lines.map(([a, b]) => (a < b ? `${a}-${b}` : `${b}-${a}`))).size === c.lines.length,
    ),
    "no line is listed twice",
  );
  ok(
    CONSTELLATIONS.every((c) => c.stars.length <= 24),
    "at most 24 stars (the sky shader's ignition slots)",
  );
  ok(
    CONSTELLATIONS.every((c) =>
      c.stars.every(
        ([ra, dec, mag, tint = 0]) => ra >= 0 && ra < 24 && Math.abs(dec) <= 90 && mag < 6 && Math.abs(tint) <= 1,
      ),
    ),
    "positions, magnitudes and tints are in range",
  );

  const all = CONSTELLATIONS.map((c) => ({ c, p: chart(c) }));
  ok(
    all.every(({ p }) => {
      const xs = p.map((q) => q[0]);
      const ys = p.map((q) => q[1]);
      const w = Math.max(...xs) - Math.min(...xs);
      const h = Math.max(...ys) - Math.min(...ys);
      return (
        Math.abs(Math.max(w, h) - 1) < 1e-9 &&
        p.every(([x, y]) => Math.abs(x) <= 0.5 + 1e-9 && Math.abs(y) <= 0.5 + 1e-9)
      );
    }),
    "chart: centred, the longer side 1",
  );
  const orion = all.find(({ c }) => c.name === "Orion")!.p;
  ok(orion[0][1] < orion[1][1] && orion[0][0] < orion[1][0], "chart: Betelgeuse above and east (left) of Rigel");
  const crux = all.find(({ c }) => c.name === "Crux")!.p;
  ok(crux[2][1] < crux[0][1] && crux[1][0] < crux[3][0], "chart: Gacrux above Acrux, Mimosa east of Imai");

  const plans = all.map(({ c, p }) => ({
    c,
    plan: drawPlan(
      p,
      c.stars.map((s) => s[2]),
      c.lines,
      8,
    ),
  }));
  ok(
    plans.every(({ c, plan }) => plan.lit.length === c.stars.length && plan.lit.every((x) => x >= 0)),
    "plan: every star lights",
  );
  ok(
    plans.every(({ c, plan }) => plan.strokes.length === c.lines.length),
    "plan: every line is drawn once",
  );
  ok(
    plans.every(({ plan }) => plan.last <= 8 + 1e-9 && Math.min(...plan.lit) === 0),
    "plan: starts at 0, ends by the budget",
  );
  ok(
    plans.every(({ plan }) => plan.strokes.every((s) => s.end > s.start && plan.lit[s.from] <= s.start + 1e-9)),
    "plan: a stroke leaves a star only once it is lit",
  );
  ok(
    plans.every(({ plan }) =>
      plan.strokes.filter((s) => s.lights).every((s) => Math.abs(plan.lit[s.to] - s.end) < 1e-9),
    ),
    "plan: a star lights as its stroke arrives",
  );
  ok(
    plans.every(({ plan }) => new Set(plan.lit.map((x) => x.toFixed(6))).size === plan.lit.length),
    "plan: one star at a time",
  );
  const crossPlan = plans.find(({ c }) => c.name === "Crux")!.plan;
  ok(crossPlan.lit[0] === 0, "plan: begins on the brightest star (Acrux)");
}
