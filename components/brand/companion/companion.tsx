"use client";
// Companion: a small, softly lit planet with a gold moon swinging round it, trailing light.
// The orbit is currentColor (black / white with the text) so it reads as the O of "Orbit". Lines: companion.css.
import { useId } from "react";
import { BRAND, Sphere, Svg, Trail, onEllipse, type MarkProps } from "@/components/brand/shared";

export function MarkCompanion({ bare: _bare, ...p }: MarkProps) {
  const planet = useId();
  const moon = useId();
  const orbit = 36;
  const [mx, my] = onEllipse(orbit, orbit, -40);
  return (
    <Svg {...p} box="8 8 84 84">
      <defs>
        <Sphere id={planet} light="#e9d5ff" mid={BRAND.violet} dark={BRAND.indigo} />
        <Sphere id={moon} light="#fffbeb" mid={BRAND.gold} dark={BRAND.amber} />
      </defs>
      <circle cx="50" cy="50" r={orbit} className="logo-companion-orbit" />
      <Trail rx={orbit} ry={orbit} from={-200} to={-40} colour={BRAND.amber} width={5} />
      <circle cx="50" cy="50" r="19.5" className="logo-companion-halo" />
      <circle cx="50" cy="50" r="17" fill={`url(#${planet})`} />
      <circle cx={mx} cy={my} r="6" fill={`url(#${moon})`} />
    </Svg>
  );
}
