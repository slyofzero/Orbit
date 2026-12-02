"use client";
// Ecliptic: the solar system seen almost edge-on: flat orbits round a glowing sun, each planet at its own
// point, the front halves of the orbits passing in front of the sun. Lines: ecliptic.css.
import { useId } from "react";
import { BRAND, Sphere, Svg, ellArc, onEllipse, type MarkProps } from "@/components/brand/shared";

export function MarkEcliptic({ bare: _bare, ...p }: MarkProps) {
  const sun = useId();
  const ids = [useId(), useId(), useId(), useId()];
  const sx = 50;
  const orbits: [number, number, number, string, string, string][] = [
    // rx, planet angle, size, light, mid, dark
    [16, 35, 2.6, "#cffafe", BRAND.cyan, BRAND.blue],
    [26, 205, 3.6, "#fbcfe8", BRAND.magenta, "#831843"],
    [36, -25, 4.8, "#ede9fe", BRAND.lilac, BRAND.violet],
    [46, 165, 3.4, "#fffbeb", BRAND.amber, BRAND.orange],
  ];
  return (
    <Svg {...p}>
      <defs>
        <Sphere id={sun} light="#fffbeb" mid={BRAND.amber} dark={BRAND.orange} />
        {orbits.map(([rx, , , l, m, d], i) => (
          <Sphere key={rx} id={ids[i]} light={l} mid={m} dark={d} />
        ))}
      </defs>
      <g transform="rotate(-10 50 50)">
        {orbits.map(([rx]) => (
          <ellipse key={rx} cx={sx} cy="50" rx={rx} ry={rx * 0.22} className="logo-ecliptic-orbit" />
        ))}
        <circle cx={sx} cy="50" r="14" className="logo-ecliptic-glow" />
        <circle cx={sx} cy="50" r="8" fill={`url(#${sun})`} />
        {orbits.map(([rx]) => (
          <path key={rx} d={ellArc(rx, rx * 0.22, 0, 180, sx, 50)} className="logo-ecliptic-orbit" />
        ))}
        {orbits.map(([rx, a, size], i) => {
          const [x, y] = onEllipse(rx, rx * 0.22, a, sx, 50);
          return <circle key={rx} cx={x} cy={y} r={size} fill={`url(#${ids[i]})`} />;
        })}
      </g>
    </Svg>
  );
}
