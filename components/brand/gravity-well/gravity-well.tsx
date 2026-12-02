"use client";
// Gravity well: the space-time mesh. A wire grid seen in perspective sags into a deep well under a bright
// star, and nothing else: no tile, and only the well itself is drawn. The wires take the text colour
// (currentColor), so they show on light and dark. Lines: gravity-well.css.
import { useId } from "react";
import { Svg, r2, range, type MarkProps } from "@/components/brand/shared";

// The grid is a flat sheet (x across, z away from us) pushed down by a Gaussian dip at (0, WELL_Z),
// then drawn through a simple perspective camera. Only the well is drawn: each short piece of wire is as
// strong as the dip under it is deep, so the flat sheet around the well fades to nothing.
// Worked out once; the same every render.
const WELL_Z = 1.6; // how far away the well is
const DEPTH = 2.4; // how deep it sinks
const SPREAD = 0.9; // how wide it is
const CAM_H = 1; // camera height above the sheet
const CAM_D = 1.2; // camera distance in front of z = 0
const FOCAL = 68;
const HORIZON = -2; // screen y of the horizon

const sag = (x: number, z: number) => -DEPTH * Math.exp(-(x * x + (z - WELL_Z) ** 2) / (SPREAD * SPREAD));
const project = (x: number, z: number) => {
  const dz = z + CAM_D;
  return `${r2(50 + (FOCAL * x) / dz)} ${r2(HORIZON + (FOCAL * (CAM_H - sag(x, z))) / dz)}`;
};

// how strong a piece of wire is, by how deep the well is under it (0 = flat sheet, 1 = the bottom)
const BANDS = [
  { from: 0.05, opacity: 0.15 },
  { from: 0.15, opacity: 0.35 },
  { from: 0.3, opacity: 0.6 },
  { from: 0.5, opacity: 0.9 },
];

const MESH = (() => {
  const step = 0.2;
  const lines = range(21).map((i) => -2 + i * step); // grid lines from -2 to 2, both ways
  const pieces = 60;
  const paths = BANDS.map(() => [] as string[]);
  const add = (x0: number, z0: number, x1: number, z1: number) => {
    const depth = -sag((x0 + x1) / 2, WELL_Z + (z0 + z1) / 2) / DEPTH;
    const band = BANDS.findLastIndex((b) => depth >= b.from);
    if (band >= 0) paths[band].push(`M${project(x0, WELL_Z + z0)}L${project(x1, WELL_Z + z1)}`);
  };
  for (const c of lines) {
    for (const i of range(pieces)) {
      const t0 = -2 + (4 * i) / pieces;
      const t1 = -2 + (4 * (i + 1)) / pieces;
      add(c, t0, c, t1); // running away from us
      add(t0, c, t1, c); // running across
    }
  }
  return BANDS.map((b, i) => ({ d: paths[i].join(""), opacity: b.opacity }));
})();

export function MarkGravityWell({ bare = false, ...p }: MarkProps) {
  const star = useId();
  return (
    // bare (the O of "Orbit"): cropped to the well's faintest rim (measured: x 4.7–95.3, y 15.4–83.9)
    <Svg {...p} box={bare ? "4 15 92 70" : undefined}>
      <defs>
        <radialGradient id={star}>
          {/* a warm core rather than pure white, so it still shows on a light page */}
          <stop offset="0" stopColor="#fff7d6" />
          <stop offset="0.4" stopColor="#fbbf24" />
          <stop offset="0.7" stopColor="#f59e0b" stopOpacity="0.55" />
          <stop offset="1" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
      </defs>
      {MESH.map(({ d, opacity }) => (
        <path key={opacity} d={d} className="logo-gravity-well-mesh" opacity={opacity} />
      ))}
      <circle cx="50" cy="34" r="12" fill={`url(#${star})`} />
    </Svg>
  );
}
