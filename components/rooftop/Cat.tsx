/** Rooftop cat with a gently swaying tail. Centred as in the source (baseline y = 0). */
export function Cat() {
  return (
    <g>
      <path
        d="M34-6C74 0 92-24 80-48C76-58 64-56 68-46C74-28 56-18 34-22Z"
        fill="var(--cat-dark)"
        className="rt-tail"
      />
      <path d="M-34 0C-42-40-24-78 0-80C28-78 44-38 38 0Z" fill="var(--cat)" />
      <path d="M8-78C32-70 44-34 38 0H14C26-28 22-56 8-78Z" fill="var(--cat-dark)" />
      <path d="M-14 0C-16-26-10-44-2-46C8-44 10-22 8 0Z" fill="var(--cream)" />
      <path d="M-32-84L-34-120L-14-106Q0-110 14-106L34-120L32-84C32-62-32-62-32-84Z" fill="var(--cat)" />
      <path d="M-29-106L-28-114L-20-104Z" fill="var(--brick-dark)" />
      <path d="M29-106L28-114L20-104Z" fill="var(--brick-dark)" />
      <path
        d="M-19-88Q-13-82-7-88M7-88Q13-82 19-88"
        fill="none"
        stroke="#3a231c"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M-4-80H4L0-76Z" fill="#3a231c" />
      <path
        d="M0-76Q-4-71-8-74M0-76Q4-71 8-74"
        fill="none"
        stroke="#3a231c"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M-5-104V-97M0-105V-96M5-104V-97"
        fill="none"
        stroke="var(--cat-dark)"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x={-22} y={-4} width={18} height={8} rx={4} fill="var(--cream)" />
      <rect x={4} y={-4} width={18} height={8} rx={4} fill="var(--cream)" />
    </g>
  );
}
