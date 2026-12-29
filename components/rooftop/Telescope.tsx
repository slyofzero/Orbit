/** Rooftop telescope on a wooden tripod. Centred as in the source (baseline y = 0). */
export function Telescope() {
  return (
    <g>
      <path
        d="M0-150L-62 0M0-150L58 0M0-150L6 4"
        fill="none"
        stroke="var(--wood-dark)"
        strokeWidth={9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M-30-70L30-70"
        fill="none"
        stroke="var(--wood-light)"
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g transform="translate(0 -158) rotate(-34)">
        <rect x={-86} y={-19} width={150} height={38} rx={6} fill="var(--brick)" />
        <rect x={-86} y={3} width={150} height={16} rx={5} fill="var(--brick-dark)" />
        <rect x={60} y={-26} width={40} height={52} rx={5} fill="var(--cream)" />
        <rect x={60} y={5} width={40} height={21} rx={5} fill="var(--wood-light)" />
        <rect x={-116} y={-11} width={34} height={22} rx={4} fill="var(--wood-dark)" />
        <rect x={-126} y={-14} width={12} height={28} rx={3} fill="var(--cream)" />
        <rect x={-22} y={-21} width={9} height={42} fill="var(--cream)" />
        <rect x={-50} y={-34} width={64} height={9} rx={4} fill="var(--wood-dark)" />
      </g>
      <circle cx={0} cy={-152} r={12} fill="var(--cream)" />
    </g>
  );
}
