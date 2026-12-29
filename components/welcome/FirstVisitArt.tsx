"use client";
// Drawn pieces for the first-visit screen: the four ways to start standing on the hills, and the rolling hill ridge
// with palm trees and marigold flowers between the sky and the open setup panel.

export type StartChoiceKey = "plan" | "backup" | "hub" | "practise";

/** Deterministic pseudo-random helper in [0, 1) so flowers stay put across renders. */
function seeded(index: number): number {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

/** One marigold flower at (cx, cy). */
function Marigold({ cx, cy, size = 5, outer }: { cx: number; cy: number; size?: number; outer: string }) {
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <circle r={size} fill={outer} />
      <circle r={size * 0.52} fill="#ffe29a" />
    </g>
  );
}

/** A palm tree rooted at (x, y). */
function Palm({
  x,
  y,
  height,
  lean,
  scale = 1,
}: {
  x: number;
  y: number;
  height: number;
  lean: number;
  scale?: number;
}) {
  const topX = lean;
  const topY = -height;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path
        d={`M0 2Q${lean * 0.4} ${-height * 0.55} ${topX} ${topY}`}
        fill="none"
        stroke="var(--wood-dark)"
        strokeWidth={6}
        strokeLinecap="round"
      />
      <g transform={`translate(${topX} ${topY})`}>
        <path d="M0 0Q-24 -18 -46 -4Q-24 -6 0 0Z" fill="var(--leaf-dark)" />
        <path d="M0 0Q24 -18 46 -4Q24 -6 0 0Z" fill="var(--leaf)" />
        <path d="M0 0Q-26 2 -40 24Q-18 10 0 0Z" fill="var(--leaf)" />
        <path d="M0 0Q26 2 40 24Q18 10 0 0Z" fill="var(--leaf-dark)" />
        <path d="M0 0Q-8 -28 6 -42Q4 -20 0 0Z" fill="var(--leaf)" />
        <path d="M0 0Q14 -24 30 -32Q14 -14 0 0Z" fill="var(--leaf-dark)" />
      </g>
    </g>
  );
}

/** One of the four drawn objects standing on the hill ridge. */
export function StartChoiceArt({ kind }: { kind: StartChoiceKey }) {
  if (kind === "plan") {
    return (
      <svg viewBox="-60 -104 120 108" aria-hidden="true" className="block w-full overflow-visible">
        <path d="M-46 2V-6H46V2Z" fill="#8a5a3c" />
        <path d="M-38 -6V-14H38V-6Z" fill="#6b4335" />
        <path
          d="M0 -20C-14 -30 -32 -30 -44 -24V-74C-32 -80 -14 -79 0 -69C14 -79 32 -80 44 -74V-24C32 -30 14 -30 0 -20Z"
          fill="#fbeed6"
          stroke="#d9b98f"
          strokeWidth={2}
        />
        <path d="M0 -69V-20" stroke="#d9b98f" strokeWidth={2.5} />
        <path
          d="M-35 -62Q-22 -66 -9 -59M-35 -51Q-22 -55 -9 -48M-35 -40Q-22 -44 -9 -37M9 -59Q22 -66 35 -62"
          fill="none"
          stroke="#b98f6c"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        <path
          d="M14 -43l6 6 13-15"
          fill="none"
          stroke="#c4532f"
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M46 -88L22 -34L17 -27L18 -36L41 -91Z" fill="#f2a53c" />
        <path d="M22 -34L17 -27L18 -36Z" fill="#5a3310" />
      </svg>
    );
  }
  if (kind === "backup") {
    return (
      <svg viewBox="-60 -104 120 108" aria-hidden="true" className="block w-full overflow-visible">
        <path d="M-48 2V-38H48V2Z" fill="#2f7486" />
        <path d="M-48 -38Q-48 -66 -30 -66H30Q48 -66 48 -38Z" fill="#3b8fa3" />
        <path d="M-48 -38H48" stroke="#ffc95e" strokeWidth={5} />
        <path d="M-30 -66V2M30 -66V2" stroke="#ffc95e" strokeWidth={5} />
        <rect x={-9} y={-46} width={18} height={20} rx={3} fill="#ffc95e" />
        <circle cy={-37} r={3} fill="#5a3310" />
        <path d="M0 -36v5" stroke="#5a3310" strokeWidth={2.5} />
        <g fill="#fbeed6">
          <circle cy={-14} r={3.5} />
          <circle cx={-9} cy={-14} r={3} />
          <circle cx={9} cy={-14} r={3} />
          <circle cy={-22} r={3} />
          <circle cy={-6} r={3} />
        </g>
      </svg>
    );
  }
  if (kind === "hub") {
    return (
      <svg viewBox="-60 -104 120 108" aria-hidden="true" className="block w-full overflow-visible">
        <path d="M-46 2V-62M46 2V-62" stroke="#8a5a3c" strokeWidth={5} />
        <path d="M-50 -8V-30H50V-8Z" fill="#a5432d" />
        <path d="M-50 -30H50" stroke="#8a5a3c" strokeWidth={5} />
        <path d="M-44 -16l8-6 8 6 8-6 8 6 8-6 8 6 8-6 8 6 8-6 8 6 8-6" fill="none" stroke="#fbeed6" strokeWidth={2} />
        <rect x={-37} y={-51} width={15} height={19} rx={2} fill="#fbeed6" />
        <rect x={-17} y={-56} width={15} height={24} rx={2} fill="#ffc95e" />
        <rect x={3} y={-51} width={15} height={19} rx={2} fill="#7fb4c4" />
        <rect x={23} y={-54} width={15} height={22} rx={2} fill="#f0a08a" />
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <path
            key={index}
            d={`M${-57 + index * 19} -64H${-38 + index * 19}V-60a9.5 9.5 0 0 1-19 0Z`}
            fill={index % 2 ? "#fbeed6" : "#f2932c"}
          />
        ))}
        <path d="M-57 -64L-46 -86H46L57 -64Z" fill="#c4532f" />
      </svg>
    );
  }
  return (
    <svg viewBox="-60 -104 120 108" aria-hidden="true" className="block w-full overflow-visible">
      <path d="M-44 2V-12H40V2Z" fill="#c4532f" />
      <path d="M-38 -12V-25H44V-12Z" fill="#3b8fa3" />
      <path d="M-42 -25V-38H34V-25Z" fill="#f2a53c" />
      <path d="M-32 -5H18M-26 -18.5H22M-30 -31.5H12" stroke="#fbeed6" strokeWidth={2.5} />
      <path d="M-22 -68H8L4 -38H-18Z" fill="#fbeed6" opacity={0.55} />
      <path d="M-21 -60H7L4 -38H-18Z" fill="#b8703c" />
      <path
        d="M-13 -76q-5-7 0-13t0-12M-1 -76q-5-7 0-13t0-12"
        fill="none"
        stroke="#fbeed6"
        strokeWidth={2.5}
        strokeLinecap="round"
        opacity={0.6}
      />
    </svg>
  );
}

/** Rolling hill ridge with far hill, palms and marigolds separating the sky from the green/indigo field below. */
export function FirstVisitHills({ width }: { width: number }) {
  const span = Math.max(width, 360);
  const small = span < 900;
  const nearY = (x: number) => 26 + 9 * Math.sin(x / 95) + 5 * Math.sin(x / 41 + 2);
  const farY = (x: number) => (small ? 4 : -4) - (small ? 16 : 34) * Math.sin(x / (small ? 90 : 210) + 0.6);

  let nearPath = `M0 ${nearY(0).toFixed(1)}`;
  for (let x = 10; x <= span + 10; x += 10) nearPath += `L${x} ${nearY(x).toFixed(1)}`;

  let farPath = `M0 ${farY(0).toFixed(1)}`;
  for (let x = 12; x <= span + 12; x += 12) farPath += `L${x} ${farY(x).toFixed(1)}`;

  const rowWidth = Math.min(1040, span - 200);
  const mids = [0, 1, 2, 3].map((index) => (span - rowWidth) / 2 + (rowWidth * (index + 0.5)) / 4);
  const count = Math.ceil(span / 74);

  return (
    <svg
      viewBox={`0 0 ${span} 60`}
      preserveAspectRatio="none"
      className="block h-[60px] w-full shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <path d={`${farPath}V62H0Z`} fill="var(--hill-2)" />
      {!small && (
        <>
          <g transform={`translate(58 ${nearY(58).toFixed(1)})`}>
            <Palm x={0} y={0} height={92} lean={-14} scale={1} />
            <Palm x={24} y={0} height={60} lean={10} scale={0.75} />
          </g>
          <g transform={`translate(${span - 62} ${nearY(span - 62).toFixed(1)})`}>
            <Palm x={0} y={0} height={104} lean={16} scale={1.05} />
          </g>
        </>
      )}
      <path d={`${nearPath}V62H0Z`} fill="var(--fv-earth)" />
      <path d={nearPath} fill="none" stroke="var(--fv-turf)" strokeWidth={6} />
      {Array.from({ length: count }, (_, index) => {
        const x = index * 74 + seeded(index + 3) * 40;
        const stemHeight = 11 + seeded(index) * 9;
        if (!small && mids.some((mid) => Math.abs(mid - x) < 84)) return null;
        const groundY = nearY(x);
        return (
          <g key={index}>
            <path
              d={`M${x.toFixed(1)} ${groundY.toFixed(1)}v${(-stemHeight).toFixed(1)}`}
              stroke="var(--leaf)"
              strokeWidth={2.4}
            />
            <Marigold cx={x} cy={groundY - stemHeight} size={5} outer={index % 3 ? "#f2932c" : "#ffc95e"} />
          </g>
        );
      })}
    </svg>
  );
}
