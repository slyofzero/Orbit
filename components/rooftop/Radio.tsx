/** Cassette player / radio; reels spin while `playing` is true. Centred as in the source (baseline y = 0). */
export function Radio({ playing = false }: { playing?: boolean }) {
  return (
    <g className={playing ? "rt-playing" : undefined}>
      <path
        d="M-88-138V-158Q-88-168-76-168H76Q88-168 88-158V-138"
        fill="none"
        stroke="var(--wood-dark)"
        strokeWidth={8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x={-122} y={-140} width={244} height={140} rx={14} fill="var(--brick)" />
      <path d="M-122-34H122V-14A14 14 0 0 1 108 0H-108A14 14 0 0 1-122-14Z" fill="var(--brick-dark)" />
      <circle cx={-72} cy={-76} r={38} fill="var(--wood-dark)" />
      <circle cx={-72} cy={-76} r={29} fill="var(--wood)" />
      <circle cx={-72} cy={-76} r={11} fill="var(--wood-dark)" />
      <rect x={-22} y={-122} width={130} height={76} rx={8} fill="var(--cream)" />
      <rect x={-14} y={-114} width={114} height={60} rx={5} fill="#3a2a2e" />
      <rect x={-4} y={-108} width={94} height={15} rx={2} fill="var(--glow)" />
      <g className="rt-reel">
        <circle cx={17} cy={-76} r={13} fill="var(--cream)" />
        <path
          d="M17-87V-65M7.5-81.5L26.5-70.5M7.5-70.5L26.5-81.5"
          fill="none"
          stroke="#3a2a2e"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <g className="rt-reel">
        <circle cx={69} cy={-76} r={13} fill="var(--cream)" />
        <path
          d="M69-87V-65M59.5-81.5L78.5-70.5M59.5-70.5L78.5-81.5"
          fill="none"
          stroke="#3a2a2e"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      {[0, 1, 2, 3].map((index) => (
        <rect
          key={index}
          x={-16 + index * 31}
          y={-28}
          width={26}
          height={15}
          rx={3}
          fill={index ? "var(--cream)" : "var(--glow)"}
        />
      ))}
    </g>
  );
}
