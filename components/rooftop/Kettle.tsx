import { starPath } from "@/lib/rooftop";

/** Enamel tea kettle with a star painted on the side. Centred as in the source (baseline y = 0). */
export function Kettle() {
  return (
    <g>
      <path
        d="M-34-62Q-34-108 0-108Q34-108 34-62"
        fill="none"
        stroke="var(--wood-dark)"
        strokeWidth={7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M44-34Q70-40 72-72L84-70Q84-26 46-14Z" fill="var(--pond)" />
      <path d="M-50-10Q-54-70 0-72Q54-70 50-10Q48 0 38 0H-38Q-48 0-50-10Z" fill="var(--pond)" />
      <path d="M14-71Q54-66 50-10Q48 0 38 0H12Q36-30 14-71Z" fill="#0000002b" />
      <rect x={-28} y={-78} width={56} height={9} rx={4} fill="var(--cream)" />
      <circle cx={0} cy={-84} r={7} fill="var(--brick)" />
      <path d={starPath(-18, -38, 11)} fill="var(--cream)" />
    </g>
  );
}
