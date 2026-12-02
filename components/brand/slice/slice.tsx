"use client";
// Slice: a sunset-gradient planet cut into offset slices; its moon's flat orbit runs through the cut. Lines: slice.css.
import { useId } from "react";
import { BRAND, Sphere, Svg, type MarkProps } from "@/components/brand/shared";

export function MarkSlice({ bare: _bare, ...p }: MarkProps) {
  const fill = useId();
  const path = useId();
  const moon = useId();
  const bands: [string, number, number, number][] = [
    // clip id suffix, from y, to y, shift x
    ["a", 0, 46, -3],
    ["b", 52, 64, 1.5],
    ["c", 66.5, 100, 5],
  ];
  return (
    <Svg {...p} box="8 20 88 59">
      <defs>
        <linearGradient id={fill} gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="80">
          <stop offset="0" stopColor="#fbbf24" />
          <stop offset="0.4" stopColor={BRAND.coral} />
          <stop offset="0.7" stopColor={BRAND.magenta} />
          <stop offset="1" stopColor={BRAND.violet} />
        </linearGradient>
        <linearGradient id={path} gradientUnits="userSpaceOnUse" x1="8" y1="0" x2="90" y2="0">
          <stop offset="0" stopColor={BRAND.cyan} stopOpacity="0" />
          <stop offset="1" stopColor={BRAND.cyan} />
        </linearGradient>
        <Sphere id={moon} light="#cffafe" mid={BRAND.cyan} dark={BRAND.blue} />
        {bands.map(([k, y0, y1]) => (
          <clipPath key={k} id={`${fill}${k}`}>
            <rect x="0" y={y0} width="100" height={y1 - y0} />
          </clipPath>
        ))}
      </defs>
      <g transform="rotate(-14 50 50)">
        {bands.map(([k, , , dx]) => (
          <g key={k} clipPath={`url(#${fill}${k})`}>
            <circle cx={50 + dx} cy="50" r="30" fill={`url(#${fill})`} />
          </g>
        ))}
        <ellipse cx="50" cy="49" rx="42" ry="3" stroke={`url(#${path})`} className="logo-slice-orbit" />
        <circle cx="91.5" cy="49.5" r="5.5" fill={`url(#${moon})`} />
      </g>
    </Svg>
  );
}
