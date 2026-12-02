"use client";
// Kepler: an orbit seen from above, the sun at one focus (as real orbits are), the planet trailing light.
// The orbit is currentColor (black / white with the text) so it reads as the O of "Orbit". Lines: kepler.css.
import { useId } from "react";
import { BRAND, Sphere, Svg, Trail, onEllipse, type MarkProps } from "@/components/brand/shared";

export function MarkKepler({ bare: _bare, ...p }: MarkProps) {
  const sun = useId();
  const planet = useId();
  const rx = 38;
  const ry = 30;
  const focus = 50 - Math.sqrt(rx * rx - ry * ry);
  const [px, py] = onEllipse(rx, ry, 50);
  return (
    <Svg {...p} box="10 16 80 68">
      <defs>
        <Sphere id={sun} light="#fff7d6" mid={BRAND.amber} dark={BRAND.orange} />
        <Sphere id={planet} light="#cffafe" mid={BRAND.cyan} dark={BRAND.blue} />
      </defs>
      <g transform="rotate(-25 50 50)">
        <ellipse cx="50" cy="50" rx={rx} ry={ry} className="logo-kepler-orbit" />
        <Trail rx={rx} ry={ry} from={-60} to={50} colour={BRAND.cyan} width={6} />
        <circle cx={focus} cy="50" r="15" className="logo-kepler-glow" />
        <circle cx={focus} cy="50" r="9.5" fill={`url(#${sun})`} />
        <circle cx={px} cy={py} r="5.5" fill={`url(#${planet})`} />
      </g>
    </Svg>
  );
}
