"use client";
// Event horizon: a black hole seen almost edge-on, film-style. A wide hot disc crosses in front of a
// dark, red-tinted shadow; gravity bends the light of the disc's far side into a thick bright arc that
// flares down into the disc over the top, and a fainter pale ring underneath. Lines: event-horizon.css.
// `bare` (the O of "Orbit"): no tile, stars or glow, cropped to the black hole itself.
import { useId } from "react";
import { BRAND, Svg, ellArc, r2, range, type MarkProps } from "@/components/brand/shared";

// streaks and stars, worked out once from a fixed seed (same every render)
const HORIZON = (() => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const upper = range(30).map((i) => {
    const r = 18.6 + i * 0.5;
    // the outer streaks are pale wisps: their colour comes from CSS (see `wisp` below)
    const colour = r < 23 ? "#fffaf0" : r < 28 ? "#ffd08a" : undefined;
    return {
      d: ellArc(r, r, 182 + rnd() * 14, 358 - rnd() * 14, 50, 47),
      colour,
      width: r2(0.25 + rnd() * 0.6),
      opacity: r2(r < 28 ? 0.25 + rnd() * 0.45 : 0.12 + rnd() * 0.3),
      dash: `${r2(6 + rnd() * 30)} ${r2(1 + rnd() * 4)}`,
    };
  });
  const lower = range(16).map((i) => {
    const r = 20 + i * 0.5;
    return {
      d: ellArc(r, r * 0.92, 28 + rnd() * 12, 152 - rnd() * 12, 50, 50),
      width: r2(0.25 + rnd() * 0.5),
      opacity: r2(0.12 + rnd() * 0.35),
      dash: `${r2(4 + rnd() * 18)} ${r2(1 + rnd() * 4)}`,
    };
  });
  const disc = range(12).map((i) => ({
    d: ellArc(22 + i * 2.4, 3 + i * 0.35, 0, 180, 50, 55),
    width: r2(0.2 + rnd() * 0.45),
    opacity: r2(0.15 + rnd() * 0.3),
  }));
  const stars = range(16).map(() => {
    const x = r2(6 + rnd() * 88);
    const y = r2(rnd() < 0.5 ? 5 + rnd() * 22 : 74 + rnd() * 21);
    return { x, y, r: r2(0.3 + rnd() * 0.5), o: r2(0.35 + rnd() * 0.55) };
  });
  return { upper, lower, disc, stars };
})();

export function MarkEventHorizon({ bare = false, ...p }: MarkProps) {
  // pale wisps: light grey on the dark tile; bare, they take the text colour so they show on a light page too
  const wisp = bare ? "logo-event-horizon-wisp-bare" : "logo-event-horizon-wisp";
  const bg = useId();
  const glow = useId();
  const dome = useId();
  const shadow = useId();
  const edge = useId();
  const band = useId();
  const fade = useId();
  const fadeMask = useId();
  return (
    <Svg {...p} box={bare ? "3 13 94 64" : undefined}>
      <defs>
        <radialGradient id={bg} cx="0.5" cy="0.5" r="0.75">
          <stop offset="0" stopColor="#141a22" />
          <stop offset="1" stopColor="#05070a" />
        </radialGradient>
        <radialGradient id={glow} gradientUnits="userSpaceOnUse" cx="50" cy="50" r="46">
          <stop offset="0.3" stopColor={BRAND.orange} stopOpacity="0.28" />
          <stop offset="1" stopColor={BRAND.orange} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={dome} gradientUnits="userSpaceOnUse" cx="50" cy="47" r="36">
          <stop offset="0.48" stopColor="#fffaf0" />
          <stop offset="0.6" stopColor="#ffe2a8" />
          <stop offset="0.72" stopColor="#ff9f55" />
          <stop offset="0.86" stopColor="#c2410c" stopOpacity="0.75" />
          <stop offset="1" stopColor="#9ca3af" stopOpacity="0.15" />
        </radialGradient>
        <radialGradient id={shadow} cx="0.5" cy="0.62" r="0.6">
          <stop offset="0" stopColor="#3a160b" />
          <stop offset="1" stopColor="#0d0504" />
        </radialGradient>
        <linearGradient id={edge} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="1" stopColor="#ffd08a" stopOpacity="0.6" />
        </linearGradient>
        <linearGradient id={band} gradientUnits="userSpaceOnUse" x1="0" y1="49" x2="0" y2="64">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="0.3" stopColor="#ffc56b" />
          <stop offset="0.6" stopColor={BRAND.orange} />
          <stop offset="1" stopColor="#7c2d12" stopOpacity="0.5" />
        </linearGradient>
        <linearGradient id={fade} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100" y2="0">
          <stop offset="0" stopColor="black" />
          <stop offset="0.22" stopColor="white" />
          <stop offset="0.78" stopColor="white" />
          <stop offset="1" stopColor="black" />
        </linearGradient>
        <mask id={fadeMask}>
          <rect width="100" height="100" fill={`url(#${fade})`} />
        </mask>
      </defs>
      {!bare && (
        <>
          <rect width="100" height="100" rx="22" fill={`url(#${bg})`} />
          {HORIZON.stars.map((st, i) => (
            <circle key={i} cx={st.x} cy={st.y} r={st.r} className="logo-event-horizon-star" opacity={st.o} />
          ))}
          <circle cx="50" cy="50" r="46" fill={`url(#${glow})`} />
        </>
      )}
      {/* far side of the disc, bent over the top: a dome whose feet flare into the disc */}
      <path d="M4 56C22 55 23 17 50 16C77 17 78 55 96 56Z" fill={`url(#${dome})`} />
      {HORIZON.upper.map((s, i) => (
        <path
          key={i}
          d={s.d}
          stroke={s.colour}
          className={s.colour ? undefined : wisp}
          strokeWidth={s.width}
          opacity={s.opacity}
          strokeDasharray={s.dash}
        />
      ))}
      {/* ... and under the bottom: a fainter pale ring */}
      {HORIZON.lower.map((s, i) => (
        <path key={i} d={s.d} className={wisp} strokeWidth={s.width} opacity={s.opacity} strokeDasharray={s.dash} />
      ))}
      <circle cx="50" cy="47" r="17" fill={`url(#${shadow})`} />
      <circle cx="50" cy="47" r="17.3" stroke={`url(#${edge})`} className="logo-event-horizon-edge" />
      {/* near side of the disc, in front of the shadow: wide, tapering, white-hot on top, rust below */}
      <g mask={`url(#${fadeMask})`}>
        <path d="M0 56Q50 47 100 56Q50 66 0 56Z" fill={`url(#${band})`} />
        {HORIZON.disc.map((s, i) => (
          <path key={i} d={s.d} className="logo-event-horizon-disc" strokeWidth={s.width} opacity={s.opacity} />
        ))}
      </g>
      <ellipse cx="50" cy="52.4" rx="30" ry="0.9" className="logo-event-horizon-core" />
    </Svg>
  );
}
