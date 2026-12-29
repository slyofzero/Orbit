/** Glass of chai on a saucer, with optional rising steam. Centred as in the source (baseline y = 0). */
export function Chai({ steam = true }: { steam?: boolean }) {
  return (
    <g>
      {steam && (
        <path
          d="M-8-98q-9-12 0-22t0-22M10-94q9-12 0-22t0-20"
          fill="none"
          stroke="#fff3df"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="rt-steam"
        />
      )}
      <path d="M-25-80H25L18 0H-18Z" fill="#ffffff3d" />
      <g>
        <path d="M-23-64H23L17-4H-17Z" fill="var(--chai)" />
        <path d="M6-64H23L17-4H8Z" fill="#00000022" />
        <ellipse cx={0} cy={-64} rx={23} ry={4} fill="#e3a873" />
      </g>
      <path
        d="M-25-80L-18 0H18L25-80"
        fill="none"
        stroke="#fff6e6b5"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M-15-70L-11-12"
        fill="none"
        stroke="#ffffff8c"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx={0} cy={3} rx={40} ry={7} fill="var(--cream)" />
      <ellipse cx={0} cy={1} rx={28} ry={4} fill="var(--wood-light)" opacity={0.5} />
    </g>
  );
}
