// The light curve for the "Planet crosses its star" cosmic event (components/background/cosmos/events/transit.ts).
// The star is drawn by a shader with the same brightness model as here: darker towards its edge (limb
// darkening) and dark starspots. So the curve is worked out from the star as it is drawn, and when the planet
// crosses a spot, less light is blocked and the dip shows a small bump, as in real data.
// Tested in scripts/checks/transit.ts.

/** A starspot: [x, y] on the disk in star radii (y down), radius, how dark (0..1). */
export type Spot = [x: number, y: number, radius: number, depth: number];

/** How much darker the edge of the star is than its middle (the shader uses the same number). */
export const LIMB = 0.6;

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** How dark a spot makes a point `d` from its middle: a dark umbra inside a lighter penumbra. */
export function spotShade(d: number, radius: number): number {
  return 0.55 * (1 - smoothstep(0.8 * radius, radius, d)) + 0.45 * (1 - smoothstep(0.35 * radius, 0.5 * radius, d));
}

/** The star's brightness at (x, y), in star radii from its middle: 0 off the disk. */
export function starLight(x: number, y: number, spots: Spot[]): number {
  const r2 = x * x + y * y;
  if (r2 >= 1) return 0;
  let b = 1 - LIMB * (1 - Math.sqrt(1 - r2));
  for (const [sx, sy, rad, depth] of spots) b *= 1 - depth * spotShade(Math.hypot(x - sx, y - sy), rad);
  return b;
}

/** The light the planet blocks with its middle at each x in `xs` (y = chord), scaled so the deepest is 1.
 *  Worked out on a grid over the planet's disk. */
export function lightCurve(rp: number, chord: number, spots: Spot[], xs: number[], grid = 24): number[] {
  const raw = xs.map((px) => {
    let sum = 0;
    for (let i = 0; i < grid; i++)
      for (let j = 0; j < grid; j++) {
        const u = ((i + 0.5) / grid) * 2 - 1;
        const v = ((j + 0.5) / grid) * 2 - 1;
        if (u * u + v * v > 1) continue;
        sum += starLight(px + u * rp, chord + v * rp, spots);
      }
    return sum;
  });
  const most = Math.max(...raw) || 1;
  return raw.map((x) => x / most);
}
