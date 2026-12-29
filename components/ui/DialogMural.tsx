// Decorative celestial mural (sun, orbits, ringed planet, stars) drawn at the right of every Dialog header.
// Exact paths and opacity from the rooftop mockup's kit.js (`mural_`).

const RAYS = Array.from({ length: 24 }, (_, i) => i * 15);

export function DialogMural() {
  return (
    <svg
      viewBox="0 0 300 100"
      aria-hidden="true"
      className="pointer-events-none absolute right-10 bottom-0 h-full min-h-[84px] fill-white opacity-15 max-[899px]:-right-[30px]"
    >
      {RAYS.map((deg) => (
        <path key={deg} d="M46 0Q60-4 74 0Q60 4 46 0Z" transform={`translate(215 100) rotate(${deg})`} />
      ))}
      <circle cx="215" cy="100" r="38" />
      <g fill="none" stroke="#fff" strokeWidth="2">
        <circle cx="215" cy="100" r="92" strokeDasharray="1 9" strokeLinecap="round" />
        <circle cx="215" cy="100" r="122" />
      </g>
      <circle cx="139" cy="48" r="9" />
      <circle cx="290" cy="32" r="13" />
      <ellipse
        cx="290"
        cy="32"
        rx="23"
        ry="5"
        fill="none"
        stroke="#fff"
        strokeWidth="2.5"
        transform="rotate(-18 290 32)"
      />
      <path d="M60 30Q61.5 38.5 70 40Q61.5 41.5 60 50Q58.5 41.5 50 40Q58.5 38.5 60 30ZM106 66Q107 72 113 73Q107 74 106 80Q105 74 99 73Q105 72 106 66Z" />
    </svg>
  );
}
