"use client";
import { useId } from "react";
import { starPath } from "@/lib/rooftop";

function MuralPlanet({
  cx,
  cy,
  r1,
  gap,
  u,
  orbit,
  angle,
  radius,
  col,
  col2,
  ring,
}: {
  cx: number;
  cy: number;
  r1: number;
  gap: number;
  u: number;
  orbit: number;
  angle: number;
  radius: number;
  col: string;
  col2: string;
  ring?: boolean;
}) {
  const rad = (angle * Math.PI) / 180;
  const dist = r1 + gap * orbit;
  // rounded: server and browser differ in the last decimals of sin and cos
  const x = Number((cx + dist * Math.cos(rad)).toFixed(2));
  const y = Number((cy - dist * Math.sin(rad)).toFixed(2));
  const r = radius * u;
  return (
    <g transform={`translate(${x} ${y}) rotate(-18)`}>
      <circle cx={0} cy={0} r={r + 5} fill="var(--wall)" />
      <circle cx={0} cy={0} r={r} fill={`var(${col})`} opacity={0.62} />
      <path d={`M${-r} 0A${r} ${r} 0 0 0 ${r} 0Q0 ${r * 0.55} ${-r} 0Z`} fill={`var(${col2})`} opacity={0.55} />
      {ring && (
        <ellipse rx={r * 1.75} ry={r * 0.42} fill="none" stroke="var(--glow)" strokeWidth={4 * u} opacity={0.6} />
      )}
    </g>
  );
}

function MuralLeaf({ x, y, angle, scale, col }: { x: number; y: number; angle: number; scale: number; col: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`}>
      <path d="M0 0C14-22 48-26 74 0C48 20 14 18 0 0Z" fill={`var(${col})`} opacity={0.5} />
      <path
        d="M6 0Q36-6 64 0"
        fill="none"
        stroke="var(--wall)"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

function MuralBloom({ x, y, r, col, mid }: { x: number; y: number; r: number; col: string; mid: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g opacity={0.6}>
        {Array.from({ length: 9 }, (_, i) => (
          <ellipse
            key={i}
            cx={0}
            cy={-r * 0.66}
            rx={r * 0.25}
            ry={r * 0.42}
            transform={`rotate(${i * 40})`}
            fill={`var(${col})`}
          />
        ))}
      </g>
      <circle cx={0} cy={0} r={r * 0.3} fill={`var(${mid})`} opacity={0.75} />
    </g>
  );
}

function MuralPlant({ x, y, flip, u, tall }: { x: number; y: number; flip: number; u: number; tall: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip * u} ${u})`}>
      <path
        d={`M0 0C-6 ${-tall * 0.35} 34 ${-tall * 0.6} 16 ${-tall}M6 ${-tall * 0.3}C40 ${-tall * 0.42} 78 ${-tall * 0.5} 84 ${-tall * 0.68}M20 ${-tall * 0.62}C-6 ${-tall * 0.7} -30 ${-tall * 0.74} -34 ${-tall * 0.84}`}
        fill="none"
        stroke="var(--leaf-dark)"
        strokeWidth={6}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.7}
      />
      <MuralLeaf x={2} y={-tall * 0.2} angle={-28} scale={0.95} col="--leaf" />
      <MuralLeaf x={2} y={-tall * 0.16} angle={206} scale={0.8} col="--leaf-dark" />
      <MuralLeaf x={16} y={-tall * 0.5} angle={-38} scale={0.8} col="--leaf" />
      <MuralLeaf x={20} y={-tall * 0.56} angle={214} scale={0.9} col="--leaf" />
      <MuralLeaf x={22} y={-tall * 0.8} angle={-24} scale={0.7} col="--leaf-dark" />
      <MuralLeaf x={58} y={-tall * 0.5} angle={8} scale={0.6} col="--leaf" />
      <MuralBloom x={16} y={-tall} r={46} col="--brick" mid="--glow" />
      <MuralBloom x={86} y={-tall * 0.7} r={32} col="--glow" mid="--brick" />
      <MuralBloom x={-36} y={-tall * 0.86} r={26} col="--plum" mid="--glow" />
    </g>
  );
}

function MuralBird({ x, y, k, angle, u }: { x: number; y: number; k: number; angle: number; u: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${k * u})`} opacity={0.62}>
      <path
        d="M-46-26C-22-30-6-16 0-4C10-22 30-32 56-30C36-20 24-6 16 6C26 8 34 12 40 18L22 15L30 28L8 14C-4 14-14 10-22 4C-14 2-12-2-14-6C-22-16-34-22-46-26Z"
        fill="var(--pond)"
      />
    </g>
  );
}

/** Painted stair-room wall mural: sunrise with orbital rings, swallows, climbing flowers and stars. */
export function Mural({
  width,
  height,
  top,
  small = width < 900,
}: {
  width: number;
  height: number;
  top: number;
  small?: boolean;
}) {
  const rawId = useId();
  const clipId = `rt-mural-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const u = small ? 0.62 : Math.min(1.15, height / 780);
  const cx = width / 2;
  const cy = height * (small ? 0.62 : 0.74);
  const r1 = small ? width * 0.5 : Math.min(width * 0.27, 330 * u);
  const gap = small ? 44 : Math.min(width * 0.075, 105 * u);
  const room = (height - top) / u;
  const stars = small
    ? [
        [0.2, 0.08],
        [0.72, 0.1],
        [0.9, 0.2],
      ]
    : [
        [0.02, 0.05],
        [0.125, 0.4],
        [0.29, 0.1],
        [0.36, 0.05],
        [0.62, 0.05],
        [0.71, 0.09],
        [0.905, 0.07],
        [0.9, 0.36],
        [0.83, 0.42],
      ];

  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          <rect x={-38} y={top} width={width + 60} height={height} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <circle cx={cx} cy={cy} r={r1 * 0.94} fill="var(--glow)" opacity={0.2} />
        <circle cx={cx} cy={cy} r={r1 * 0.78} fill="var(--brick)" opacity={0.16} />
        {Array.from({ length: 48 }, (_, i) => {
          const angle = (i * 360) / 48;
          const long = i % 2 ? 0.62 : 1;
          return (
            <g key={i} transform={`translate(${cx} ${cy}) rotate(${angle})`}>
              <path
                d={`M${r1} 0Q${r1 + gap * 0.35 * long} ${-9 * u} ${r1 + gap * 0.82 * long} 0Q${r1 + gap * 0.35 * long} ${9 * u} ${r1} 0Z`}
                fill={i % 2 ? "var(--brick)" : "var(--glow)"}
                opacity={i % 2 ? 0.34 : 0.42}
              />
            </g>
          );
        })}
        {[1, 2, 3, 4].map((orbit) => (
          <circle
            key={orbit}
            cx={cx}
            cy={cy}
            r={r1 + gap * orbit}
            fill="none"
            stroke="var(--wall-light)"
            strokeWidth={orbit % 2 ? 3 : 5}
            strokeDasharray={orbit % 2 ? undefined : "1 15"}
            strokeLinecap={orbit % 2 ? undefined : "round"}
            opacity={0.6}
          />
        ))}
        {small ? (
          <>
            <MuralPlanet
              cx={cx}
              cy={cy}
              r1={r1}
              gap={gap}
              u={u}
              orbit={1}
              angle={58}
              radius={15}
              col="--pond"
              col2="--indigo"
            />
            <MuralPlanet
              cx={cx}
              cy={cy}
              r1={r1}
              gap={gap}
              u={u}
              orbit={2}
              angle={122}
              radius={19}
              col="--glow"
              col2="--brick"
              ring
            />
          </>
        ) : (
          <>
            <MuralPlanet
              cx={cx}
              cy={cy}
              r1={r1}
              gap={gap}
              u={u}
              orbit={1}
              angle={161}
              radius={19}
              col="--pond"
              col2="--indigo"
            />
            <MuralPlanet
              cx={cx}
              cy={cy}
              r1={r1}
              gap={gap}
              u={u}
              orbit={3}
              angle={167}
              radius={32}
              col="--glow"
              col2="--brick"
              ring
            />
            <MuralPlanet
              cx={cx}
              cy={cy}
              r1={r1}
              gap={gap}
              u={u}
              orbit={2}
              angle={15}
              radius={25}
              col="--leaf"
              col2="--leaf-dark"
            />
            <MuralPlanet
              cx={cx}
              cy={cy}
              r1={r1}
              gap={gap}
              u={u}
              orbit={4}
              angle={13}
              radius={19}
              col="--plum"
              col2="--indigo"
            />
            <MuralPlanet
              cx={cx}
              cy={cy}
              r1={r1}
              gap={gap}
              u={u}
              orbit={4}
              angle={174}
              radius={13}
              col="--brick"
              col2="--brick-dark"
            />
          </>
        )}
        {small ? (
          <>
            <MuralPlant x={width * 0.06} y={height} flip={1} u={u} tall={room * 0.55} />
            <MuralPlant x={width * 0.95} y={height} flip={-1} u={u} tall={room * 0.42} />
          </>
        ) : (
          <>
            <MuralPlant x={width * 0.045} y={height} flip={1} u={u} tall={room * 0.7} />
            <MuralPlant x={width * 0.125} y={height} flip={1} u={u} tall={room * 0.4} />
            <MuralPlant x={width * 0.95} y={height} flip={-1} u={u} tall={room * 0.48} />
            <MuralPlant x={width * 0.875} y={height} flip={-1} u={u} tall={room * 0.34} />
          </>
        )}
        {!small && (
          <>
            <MuralBird x={width * 0.155} y={top + (height - top) * 0.26} k={0.85} angle={-8} u={u} />
            <MuralBird x={width * 0.165} y={top + (height - top) * 0.1} k={0.5} angle={6} u={u} />
            <MuralBird x={width * 0.855} y={top + (height - top) * 0.09} k={0.65} angle={-14} u={u} />
          </>
        )}
        {stars.map(([px, py], index) => (
          <path
            key={index}
            d={starPath(width * px, top + (height - top) * py, (index % 3 ? 8 : 12) * u)}
            fill="var(--glow)"
            opacity={0.5}
          />
        ))}
      </g>
    </g>
  );
}
