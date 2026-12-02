// Pieces shared by every Orbit logo (components/brand/<logo>/). Each logo is a 100×100 SVG in fixed
// brand colours (BRAND): the owner's call is that the logo does NOT follow the app's light / dark theme.
// Exception: the orbits of Companion, Trails, Kepler and Alignment, the Gravity well mesh and the rings of
// bare Ecliptic are currentColor (black / white with the text), so they read as the O of "Orbit". Style:
// sleek and bold (gradients, shaded spheres, crisp lines, negative space), not cartoony: no outlines or
// faces. Each logo's line styles live in its own CSS file (components/brand/<logo>/<logo>.css, pulled in by
// styles/logos.css).
import type { CSSProperties, ReactNode } from "react";

/** Orbit's fixed logo colours (not theme tokens, on purpose). The logo CSS files repeat a few of them. */
export const BRAND = {
  night: "#0b0620",
  black: "#030108",
  indigo: "#2e1065",
  violet: "#7c3aed",
  lilac: "#c4b5fd",
  magenta: "#db2777",
  coral: "#fb7185",
  orange: "#f97316",
  amber: "#f59e0b",
  gold: "#fde68a",
  cyan: "#22d3ee",
  blue: "#3b82f6",
} as const;

export type MarkProps = {
  size?: number;
  className?: string;
  style?: CSSProperties;
  /** drop any backdrop (tile, stars, glow) and crop tight: used when the mark stands in for the O of "Orbit" */
  bare?: boolean;
};

/** `box`: a mark's own crop of the 100×100 canvas ("x y w h"), so it has no empty margin round it.
 *  `size` is the height; a crop wider than it is tall makes the mark wider to match. */
export function Svg({
  size = 64,
  className,
  style,
  box = "0 0 100 100",
  children,
}: Omit<MarkProps, "bare"> & { box?: string; children: ReactNode }) {
  const [, , w, h] = box.split(" ").map(Number);
  return (
    <svg
      viewBox={box}
      width={r2((size * w) / h)}
      height={size}
      fill="none"
      aria-hidden="true"
      className={className}
      style={style}
    >
      {children}
    </svg>
  );
}

// ---------- helpers ----------
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const rad = (deg: number) => (deg * Math.PI) / 180;
export const range = (n: number) => Array.from({ length: n }, (_, i) => i);
/** point on an ellipse (rx, ry) at angle deg around (cx, cy) */
export const onEllipse = (rx: number, ry: number, deg: number, cx = 50, cy = 50): [number, number] => [
  r2(cx + rx * Math.cos(rad(deg))),
  r2(cy + ry * Math.sin(rad(deg))),
];
/** elliptical arc from angle a0 to a1 (a1 > a0, clockwise on screen) */
export const ellArc = (rx: number, ry: number, a0: number, a1: number, cx = 50, cy = 50) => {
  const [x0, y0] = onEllipse(rx, ry, a0, cx, cy);
  const [x1, y1] = onEllipse(rx, ry, a1, cx, cy);
  return `M${x0} ${y0}A${rx} ${ry} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
};

/** a lit sphere: light from the top left, unless `cx` / `cy` (0 to 1) say where */
export function Sphere({
  id,
  light,
  mid,
  dark,
  cx = 0.34,
  cy = 0.3,
  r = 0.78,
}: {
  id: string;
  light: string;
  mid: string;
  dark: string;
  cx?: number;
  cy?: number;
  r?: number;
}) {
  return (
    <radialGradient id={id} cx={cx} cy={cy} r={r}>
      <stop offset="0" stopColor={light} />
      <stop offset="0.45" stopColor={mid} />
      <stop offset="1" stopColor={dark} />
    </radialGradient>
  );
}

/** an arc that fades in towards its head: `steps` pieces, each a little stronger and wider */
export function Trail({
  rx,
  ry,
  from,
  to,
  colour,
  width,
  steps = 14,
  cx = 50,
  cy = 50,
}: {
  cx?: number;
  cy?: number;
  rx: number;
  ry: number;
  from: number;
  to: number;
  colour: string;
  width: number;
  steps?: number;
}) {
  const span = (to - from) / steps;
  return (
    <>
      {range(steps).map((k) => (
        <path
          key={k}
          d={ellArc(rx, ry, from + k * span, from + (k + 1) * span + 0.6, cx, cy)}
          stroke={colour}
          strokeWidth={width * (0.25 + (0.75 * k) / (steps - 1))}
          opacity={(k + 1) / steps}
        />
      ))}
    </>
  );
}
