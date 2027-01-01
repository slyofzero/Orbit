// What lies on the mending table of Mistakes.

/** A pincushion, a reel of thread with a needle, and scissors. */
export function SewingThings({ className }: { className?: string }) {
  return (
    <svg viewBox="0 24 480 100" aria-hidden="true" className={className}>
      <g>
        <ellipse cx={62} cy={112} rx={50} ry={7} fill="#000" opacity={0.2} />
        <path d="M24 106Q16 66 62 62Q108 66 100 106Z" fill="#b8432b" />
        <path d="M80 66Q108 72 100 106H78Q88 86 80 66Z" fill="#000" opacity={0.18} />
        <path d="M62 62V106M40 68Q34 88 42 106" stroke="#fff3dc" strokeWidth={2} opacity={0.5} fill="none" />
        <path d="M50 66L40 36M66 62V30M80 68L94 40" stroke="#d9dfe6" strokeWidth={2.5} />
        <circle cx={40} cy={35} r={5} fill="#f6b64b" />
        <circle cx={66} cy={29} r={5} fill="#fff3dc" />
        <circle cx={94} cy={39} r={5} fill="#5d9a6b" />
      </g>
      <g transform="translate(130 0)">
        <ellipse cx={34} cy={112} rx={34} ry={6} fill="#000" opacity={0.2} />
        <rect x={4} y={100} width={60} height={11} rx={4} fill="#dd9c68" />
        <rect x={4} y={48} width={60} height={11} rx={4} fill="#dd9c68" />
        <rect x={11} y={59} width={46} height={41} fill="#f6b64b" />
        <path d="M11 66H57M11 74H57M11 82H57M11 90H57" stroke="#c7831e" strokeWidth={2.5} />
        <path d="M57 92C90 96 86 60 120 72S150 108 178 96" fill="none" stroke="#f6b64b" strokeWidth={2.5} />
        <path d="M170 102L214 74" stroke="#e4e8ee" strokeWidth={4} strokeLinecap="round" />
      </g>
      <g transform="translate(372 66) rotate(8)">
        <path d="M0 0L92 34M0 36L92 2" stroke="#cdd4de" strokeWidth={9} strokeLinecap="round" />
        <circle cx={48} cy={18} r={4} fill="#5b4a50" />
        <circle cx={-14} cy={-6} r={13} fill="none" stroke="#3f7f9e" strokeWidth={8} />
        <circle cx={-14} cy={42} r={13} fill="none" stroke="#3f7f9e" strokeWidth={8} />
      </g>
    </svg>
  );
}
