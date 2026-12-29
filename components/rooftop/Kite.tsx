/** Diamond kite with a long tail string. Centred on (0, 0). */
export function Kite({ primary = "#d4593a", secondary = "#f6b64b" }: { primary?: string; secondary?: string }) {
  return (
    <g>
      <path
        d="M0 34Q-60 150-20 330"
        fill="none"
        stroke="#ffffffb0"
        strokeWidth={1.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M0-34L26 0L0 34L-26 0Z" fill={primary} />
      <path d="M0-34L26 0H-26Z" fill={secondary} />
      <path
        d="M0-34V34M-26 0Q0-16 26 0"
        fill="none"
        stroke="#5a3a30"
        strokeWidth={1.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M0 34L-8 48L0 44L8 48Z" fill={primary} />
    </g>
  );
}
