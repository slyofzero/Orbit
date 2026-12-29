// The logo at the top left of every page: a ringed planet with its moon, and the word "Orbit".

export function RooftopLogo() {
  return (
    <span className="flex items-center gap-2 font-display text-xl leading-none font-semibold tracking-normal">
      <svg viewBox="0 0 40 40" width={30} height={30} aria-hidden="true">
        <circle cx={20} cy={20} r={8} fill="var(--glow)" />
        <ellipse
          cx={20}
          cy={20}
          rx={18}
          ry={6.5}
          transform="rotate(-24 20 20)"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.4}
        />
        <circle cx={34.6} cy={11} r={3.2} fill="var(--brick)" />
      </svg>
      <span className="max-[899px]:sr-only">Orbit</span>
    </span>
  );
}
