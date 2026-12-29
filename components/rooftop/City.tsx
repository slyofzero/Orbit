"use client";
import { useMemo } from "react";
import { cityBuildings } from "@/lib/rooftop";

/** Distant hills and town silhouette with roofs, water tanks, a temple, antennas and lit windows. */
export function City({ width, height }: { width: number; height: number }) {
  const data = useMemo(() => cityBuildings(width, height), [width, height]);
  const { unit } = data;

  return (
    <g>
      <path d={data.ridgeBackPath} fill="var(--hill-1)" />
      <path d={data.ridgeFrontPath} fill="var(--hill-2)" />
      {data.buildings.map((building, index) => (
        <g key={index}>
          <rect x={building.x} y={building.y} width={building.width} height={height} fill="var(--hill-3)" />
          <rect x={building.x - 3} y={building.y} width={building.width + 6} height={5} fill="var(--hill-3)" />
          {building.roof === "tank" && (
            <>
              <rect
                x={building.x + building.width * 0.55}
                y={building.y - 19 * unit}
                width={20 * unit}
                height={15 * unit}
                rx={3}
                fill="var(--hill-3)"
              />
              <rect
                x={building.x + building.width * 0.58}
                y={building.y - 5}
                width={3}
                height={5}
                fill="var(--hill-3)"
              />
              <rect
                x={building.x + building.width * 0.55 + 14 * unit}
                y={building.y - 5}
                width={3}
                height={5}
                fill="var(--hill-3)"
              />
            </>
          )}
          {building.roof === "temple" && (
            <>
              <path
                d={`M${building.x + building.width * 0.2} ${building.y}Q${building.x + building.width * 0.28} ${building.y - 50 * unit} ${building.x + building.width * 0.5} ${building.y - 72 * unit}Q${building.x + building.width * 0.72} ${building.y - 50 * unit} ${building.x + building.width * 0.8} ${building.y}Z`}
                fill="var(--hill-3)"
              />
              <path
                d={`M${building.x + building.width * 0.5} ${building.y - 70 * unit}v-16l10 4l-10 4`}
                fill="none"
                stroke="var(--hill-3)"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}
          {building.roof === "antenna" && (
            <path
              d={`M${building.x + building.width * 0.3} ${building.y}v-26M${building.x + building.width * 0.3 - 9} ${building.y - 22}h18M${building.x + building.width * 0.3 - 6} ${building.y - 16}h12`}
              fill="none"
              stroke="var(--hill-3)"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {building.windows.map((win, winIndex) => (
            <rect
              key={winIndex}
              x={win.x}
              y={win.y}
              width={win.width}
              height={win.height}
              rx={1}
              fill="var(--window)"
              opacity={win.opacity}
            />
          ))}
        </g>
      ))}
    </g>
  );
}
