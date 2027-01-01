// What stands around the undelivered post of Left over: the red pillar box with a pigeon on it.

/** A red pillar box, a pigeon resting on top. */
export function PillarBox({ className }: { className?: string }) {
  return (
    <svg viewBox="-10 -42 160 304" aria-hidden="true" className={className}>
      <g transform="translate(46 -36)">
        <path d="M4 34C10 14 30 8 44 20L66 30L44 40C32 50 10 50 4 34Z" fill="#8f96b0" />
        <path d="M26 24L66 30L44 40C34 42 26 34 26 24Z" fill="#5f6685" />
        <circle cx={12} cy={18} r={11} fill="#6f7a9a" />
        <path d="M4 26Q14 32 23 25L21 31Q12 36 4 32Z" fill="#5d9a6b" />
        <path d="M2 18L-7 21L2 23Z" fill="#f6b64b" />
        <circle cx={9} cy={16} r={2} fill="#fff" />
        <path d="M26 46V56M34 46V56" stroke="#d4593a" strokeWidth={3} />
      </g>
      <ellipse cx={70} cy={252} rx={66} ry={8} fill="#000" opacity={0.2} />
      <rect x={18} y={230} width={104} height={22} rx={4} fill="#2b2430" />
      <path d="M26 62H114V232H26Z" fill="#c43d2b" />
      <path d="M88 62H114V232H84Z" fill="#8f2618" />
      <path d="M14 62Q18 24 70 20Q122 24 126 62Z" fill="#d4593a" />
      <path d="M90 24Q122 32 126 62H98Q100 40 90 24Z" fill="#8f2618" opacity={0.6} />
      <rect x={10} y={58} width={120} height={12} rx={6} fill="#a33220" />
      <rect x={42} y={88} width={56} height={11} rx={5} fill="#2b2430" />
      <rect x={42} y={114} width={56} height={48} rx={3} fill="#fff3dc" />
      <path d="M50 126H90M50 136H90M50 146H74" stroke="#c43d2b" strokeWidth={3} />
      <circle cx={52} cy={190} r={4} fill="#ffd27d" />
    </svg>
  );
}
