"use client";
import { useId } from "react";

export type SkyLanternDay = {
  label: string;
  hours: number;
  today?: boolean;
};

/** Hours studied shown as paper lanterns rising into the sky; longer days float higher. */
export function SkyLanterns({ days, className }: { days: SkyLanternDay[]; className?: string }) {
  const rawId = useId();
  const glowId = `rt-skl-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const top = Math.max(1, ...days.map((day) => day.hours));
  const base = 176;
  const label = `Hours studied. ${days.map((day) => `${day.label}: ${day.hours}`).join(", ")}`;

  return (
    <svg viewBox="0 0 340 214" role="img" aria-label={label} className={className}>
      <defs>
        <radialGradient id={glowId}>
          <stop offset="0" stopColor="#ffc670" stopOpacity="0.5" />
          <stop offset="1" stopColor="#ffc670" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path
        d={`M6 ${base}H334`}
        fill="none"
        stroke="var(--on-sky)"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity={0.5}
      />
      {days.map((day, index) => {
        const x = 26 + index * 48;
        const up = 24 + (day.hours / top) * 100;
        const y = base - up;
        const isToday = Boolean(day.today);
        return (
          <g key={`${day.label}-${index}`}>
            {day.hours ? (
              <>
                <path
                  d={`M${x} ${y + 24}V${base}`}
                  fill="none"
                  stroke="var(--on-sky)"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity={0.4}
                  strokeDasharray="1 7"
                />
                <g className="rt-sway" style={{ animationDelay: `-${(index % 4) * 0.9}s` }}>
                  <circle cx={x} cy={y + 4} r={34} fill={`url(#${glowId})`} />
                  <path
                    d={`M${x - 12} ${y - 14}Q${x} ${y - 24} ${x + 12} ${y - 14}L${x + 15} ${y + 8}L${x + 9} ${y + 18}H${x - 9}L${x - 15} ${y + 8}Z`}
                    fill={isToday ? "var(--glow)" : "var(--brick)"}
                  />
                  <path
                    d={`M${x - 4} ${y - 17}L${x - 5} ${y + 17}M${x + 4} ${y - 17}L${x + 5} ${y + 17}`}
                    fill="none"
                    stroke="#00000022"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <rect x={x - 9} y={y + 17} width={18} height={4} rx={1.5} fill="var(--wood-dark)" />
                  <circle cx={x} cy={y + 9} r={4} fill="#fff3c4" />
                </g>
                <text
                  x={x}
                  y={y - 27}
                  textAnchor="middle"
                  fill="var(--on-sky)"
                  className="font-body text-sm font-medium"
                >
                  {day.hours}
                </text>
              </>
            ) : (
              <text
                x={x}
                y={base - 8}
                textAnchor="middle"
                fill="var(--on-sky)"
                className="font-body text-sm font-medium"
              >
                0
              </text>
            )}
            <text
              x={x}
              y={base + 22}
              textAnchor="middle"
              fill={isToday ? "var(--glow)" : "var(--on-sky-2)"}
              className={isToday ? "font-body text-sm font-semibold" : "font-body text-sm font-medium"}
            >
              {isToday ? "Today" : day.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
