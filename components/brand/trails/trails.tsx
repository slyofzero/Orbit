"use client";
// Trails: three planets seen from above, each leaving a fading arc of light on its orbit. The orbits are
// currentColor (black / white with the text) so the outer one reads as the O of "Orbit". Lines: trails.css.
import { useId } from "react";
import { BRAND, Sphere, Svg, Trail, onEllipse, type MarkProps } from "@/components/brand/shared";

export function MarkTrails({ bare: _bare, ...p }: MarkProps) {
  const sun = useId();
  const planets: [number, number, string, number][] = [
    // radius, angle of the planet, colour, size
    [40, -30, BRAND.magenta, 5],
    [28, 150, BRAND.cyan, 4.2],
    [16, 60, BRAND.amber, 3.4],
  ];
  return (
    <Svg {...p} box="5 5 90 90">
      <defs>
        <Sphere id={sun} light="#fff7d6" mid={BRAND.amber} dark={BRAND.orange} />
      </defs>
      {planets.map(([r], i) => (
        <circle
          key={r}
          cx="50"
          cy="50"
          r={r}
          className={i === 0 ? "logo-trails-orbit logo-trails-orbit-outer" : "logo-trails-orbit"}
        />
      ))}
      {planets.map(([r, a, c, s]) => {
        const [x, y] = onEllipse(r, r, a);
        return (
          <g key={r}>
            <Trail rx={r} ry={r} from={a - 130} to={a} colour={c} width={s * 2} />
            <circle cx={x} cy={y} r={s} fill={c} />
          </g>
        );
      })}
      <circle cx="50" cy="50" r="6" fill={`url(#${sun})`} />
    </Svg>
  );
}
