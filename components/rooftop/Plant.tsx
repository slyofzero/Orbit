import { Pot } from "@/components/rooftop/Pot";
import { cx } from "@/components/utils/cx";

function Leaf({ x, y, rotate, length, fill }: { x: number; y: number; rotate: number; length: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <path
        d={`M0 0C${length * 0.42}-${length * 0.3} ${length * 0.36}-${length * 0.82} 0-${length}C-${length * 0.36}-${length * 0.82}-${length * 0.42}-${length * 0.3} 0 0Z`}
        fill={fill}
      />
    </g>
  );
}

/** Potted plant (7 shapes). `growth` is 0 to 1; below 0.6 the plant yellows and shortens. */
export function Plant({
  kind = 0,
  growth = 1,
  pot = 0,
  className,
}: {
  kind?: number;
  growth?: number;
  pot?: number;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(1, growth));
  const low = clamped < 0.6;
  const main = low ? "#b9a35a" : "var(--leaf)";
  const shade = low ? "#8d7a3f" : "var(--leaf-dark)";
  const height = 60 + clamped * 120;
  const shape = ((Math.trunc(kind) % 7) + 7) % 7;

  return (
    <svg
      viewBox="-75 -205 150 275"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      className={cx("overflow-visible", className)}
    >
      <g>
        {shape === 0 &&
          [-52, 52, -26, 27, 0].map((angle, i) => (
            <Leaf key={i} x={0} y={0} rotate={angle} length={height * (0.72 + i * 0.06)} fill={i % 2 ? shade : main} />
          ))}
        {shape === 1 &&
          [
            [-12, -1],
            [12, 1],
          ].map(([x, dir], i) => (
            <g key={i}>
              <path
                d={`M${x * 0.5} 0Q${x} ${-height * 0.75} ${x * 4.2} ${-height * 0.34}`}
                fill="none"
                stroke={shade}
                strokeWidth={6}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Leaf x={x * 4.2} y={-height * 0.34} rotate={180 - dir * 12} length={42} fill={main} />
              <Leaf x={x * 2.3} y={-height * 0.55} rotate={dir * 130} length={38} fill={shade} />
              <Leaf x={x * 1.1} y={-height * 0.42} rotate={dir * 100} length={34} fill={main} />
            </g>
          ))}
        {shape === 2 &&
          [-26, -9, 9, 25, 0].map((angle, i) => (
            <g key={i} transform={`rotate(${angle * 0.7})`}>
              <path
                d={`M${angle * 0.7 - 9} 0Q${angle * 0.7 - 14} -${height * 0.7} ${angle * 0.7} -${height * (0.8 + (i % 3) * 0.16)}Q${angle * 0.7 + 14} -${height * 0.7} ${angle * 0.7 + 9} 0Z`}
                fill={i % 2 ? main : shade}
              />
            </g>
          ))}
        {shape === 3 &&
          [
            [-34, 0.72],
            [32, 0.8],
            [0, 1.05],
          ].map(([x, factor], index) => (
            <g key={index}>
              <path
                d={`M0 0Q${x * 0.3} ${-height * factor * 0.6} ${x} ${-height * factor}`}
                fill="none"
                stroke={shade}
                strokeWidth={5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Leaf x={x * 0.45} y={-height * factor * 0.45} rotate={x > 0 ? 62 : -62} length={38} fill={main} />
              {Array.from({ length: 9 }, (_, petal) => (
                <g key={petal} transform={`translate(${x} ${-height * factor}) rotate(${petal * 40})`}>
                  <path d="M0 0C10-8 9-22 0-26C-9-22-10-8 0 0Z" fill={petal % 2 ? "var(--glow)" : "var(--brick)"} />
                </g>
              ))}
              <circle cx={x} cy={-height * factor} r={7} fill="var(--wood-dark)" />
            </g>
          ))}
        {shape === 4 && (
          <>
            <path d={`M-24 0V-${height * 0.72}A24 24 0 0 1 24-${height * 0.72}V0Z`} fill={main} />
            <path d={`M6 0V-${height * 0.72 + 23}A24 24 0 0 1 24-${height * 0.72}V0Z`} fill={shade} />
            <path
              d={`M-24-${height * 0.3}H-46V-${height * 0.55}M24-${height * 0.42}H46V-${height * 0.66}`}
              fill="none"
              stroke={main}
              strokeWidth={19}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={`M-12-${height * 0.2}V-${height * 0.7}M-2-${height * 0.14}V-${height * 0.8}`}
              fill="none"
              stroke={shade}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {Array.from({ length: 5 }, (_, petal) => (
              <g key={petal} transform={`translate(0 ${-height * 0.72 - 25}) rotate(${petal * 36 - 72})`}>
                <path d="M0 2C7-4 6-14 0-18C-6-14-7-4 0 2Z" fill="var(--brick)" />
              </g>
            ))}
          </>
        )}
        {shape === 5 &&
          [
            [-30, 0.55],
            [30, 0.6],
            [-16, 0.85],
            [18, 0.95],
            [0, 0.75],
          ].map(([x, factor], i) => (
            <g key={i}>
              <path
                d={`M0 0Q${x * 0.4} ${-height * factor * 0.7} ${x} ${-height * factor}`}
                fill="none"
                stroke={shade}
                strokeWidth={4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx={x} cy={-height * factor} r={25} fill={i % 2 ? main : shade} />
              <circle cx={x - 7} cy={-height * factor - 7} r={9} fill={i % 2 ? shade : main} />
            </g>
          ))}
        {shape === 6 && (
          <>
            <path
              d={`M0 0Q-8 ${-height * 0.5} 4 ${-height}`}
              fill="none"
              stroke={shade}
              strokeWidth={5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Leaf
                key={i}
                x={i % 2 ? -4 : 2}
                y={(-height * i) / 6.4}
                rotate={i % 2 ? -62 : 62}
                length={54 - i * 4}
                fill={i % 3 ? main : shade}
              />
            ))}
            <Leaf x={4} y={-height} rotate={4} length={34} fill={main} />
          </>
        )}
      </g>
      <Pot look={pot} />
    </svg>
  );
}
