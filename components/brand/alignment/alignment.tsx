"use client";
// Alignment: a Swiss-poster solar system: the sun rising from the corner, planets lined up on its orbits. Lines: alignment.css.
import { useId } from "react";
import { BRAND, Svg, r2, type MarkProps } from "@/components/brand/shared";

export function MarkAlignment({ bare: _bare, ...p }: MarkProps) {
  const sun = useId();
  const planets: [number, string, number][] = [
    // orbit radius, colour, size
    [46, BRAND.cyan, 3.2],
    [61, BRAND.magenta, 5.2],
    [76, BRAND.violet, 6.6],
    [91, BRAND.amber, 4],
  ];
  return (
    <Svg {...p}>
      <defs>
        <radialGradient id={sun} cx="0" cy="1" r="0.36" gradientUnits="objectBoundingBox">
          <stop offset="0" stopColor="#fff7d6" />
          <stop offset="0.5" stopColor={BRAND.amber} />
          <stop offset="1" stopColor={BRAND.coral} />
        </radialGradient>
      </defs>
      <path d="M0 64A36 36 0 0 1 36 100H0Z" fill={`url(#${sun})`} />
      {planets.map(([r]) => (
        <path key={r} d={`M0 ${100 - r}A${r} ${r} 0 0 1 ${r} 100`} className="logo-alignment-orbit" />
      ))}
      {planets.map(([r, c, s]) => (
        <circle key={r} cx={r2(r * Math.SQRT1_2)} cy={r2(100 - r * Math.SQRT1_2)} r={s} fill={c} />
      ))}
    </Svg>
  );
}
