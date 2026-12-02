"use client";
// Gravity well: rings of space sinking into a point, with a small cyan planet about to fall in. Lines: gravity-well.css.
import { useId } from "react";
import { BRAND, Svg, Trail, onEllipse, r2, range, type MarkProps } from "@/components/brand/shared";

// funnel rings: closer together, lower down and thinner as they go in, like looking into a well
const WELL = range(10).map((i) => {
  const rx = 46 * 0.8 ** i;
  return { rx: r2(rx), ry: r2(rx * 0.5), cy: r2(50 + (1 - rx / 46) * 12), w: r2(2.2 - i * 0.14) };
});

export function MarkGravityWell({ bare: _bare, ...p }: MarkProps) {
  const g = useId();
  const [px, py] = onEllipse(46, 23, -32);
  return (
    <Svg {...p}>
      <defs>
        <linearGradient id={g} gradientUnits="userSpaceOnUse" x1="0" y1="25" x2="0" y2="80">
          <stop offset="0" stopColor={BRAND.violet} />
          <stop offset="0.6" stopColor={BRAND.magenta} />
          <stop offset="1" stopColor={BRAND.amber} />
        </linearGradient>
      </defs>
      {WELL.map(({ rx, ry, cy, w }) => (
        <ellipse key={rx} cx="50" cy={cy} rx={rx} ry={ry} stroke={`url(#${g})`} strokeWidth={w} />
      ))}
      <ellipse cx="50" cy={WELL[9].cy} rx={WELL[9].rx} ry={WELL[9].ry} className="logo-gravity-well-core" />
      <Trail rx={46} ry={23} from={-110} to={-32} colour={BRAND.cyan} width={5} />
      <circle cx={px} cy={py} r="4" className="logo-gravity-well-planet" />
    </Svg>
  );
}
