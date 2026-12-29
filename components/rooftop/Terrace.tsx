"use client";
import { memo, type Ref } from "react";
import { Cat } from "@/components/rooftop/Cat";
import { Chai } from "@/components/rooftop/Chai";
import { Lantern } from "@/components/rooftop/Lantern";
import { Mural } from "@/components/rooftop/Mural";
import { Radio } from "@/components/rooftop/Radio";
import { Telescope } from "@/components/rooftop/Telescope";
import { Wall } from "@/components/rooftop/Wall";

/** Three-window-wide rooftop terrace: parapet wall, stair-room mural & lantern, telescope, cat, and table props. */
export const Terrace = memo(function Terrace({
  width,
  height,
  stairsRef,
}: {
  width: number;
  height: number;
  stairsRef?: Ref<SVGGElement>;
}) {
  const scale = Math.max(0.55, Math.min(1.12, height / 860, (width + 260) / 1500));
  const small = width < 900;
  const top = height * (small ? 0.46 : 0.62);
  const roomY = height * (small ? 0.44 : 0.46);
  const span = width * 3;
  const centerX = width;
  const tableY = height * 0.865;

  return (
    <g>
      <Wall width={width} height={height} span={span} />
      <g ref={stairsRef} className="rt-layer">
        <rect x={width * 2 - 40} y={roomY} width={width + 60} height={height} fill="var(--wall)" />
        <rect x={width * 2 - 60} y={roomY - 16} width={width + 90} height={24} rx={4} fill="var(--wall-light)" />
        <rect x={width * 2 - 40} y={roomY + 8} width={width + 60} height={10} fill="var(--wall-dark)" />
        <g transform={`translate(${width * 2} 0)`}>
          <Mural width={width} height={height} top={roomY + 20} small={small} />
        </g>
        <g
          transform={`translate(${width * 2 + width * (small ? 0.9 : 0.972)} ${roomY + 70}) scale(${scale * (small ? 1 : 0.85)})`}
        >
          <Lantern />
        </g>
      </g>
      {small ? (
        <>
          <g transform={`translate(${centerX + width * 0.2} ${height * 0.62}) scale(${scale * 1.1})`}>
            <Telescope />
          </g>
          <g transform={`translate(${centerX + width * 0.78} ${top - 13}) scale(${scale * 1.2})`}>
            <Cat />
          </g>
        </>
      ) : (
        <>
          <g transform={`translate(${centerX + width * 0.105} ${height * 0.86}) scale(${scale})`}>
            <Telescope />
          </g>
          <g transform={`translate(${centerX + width * 0.89} ${top - 13}) scale(${scale * 1.05})`}>
            <Cat />
          </g>
          <rect
            x={centerX + width * 0.015}
            y={tableY}
            width={width * 0.97}
            height={24 * scale}
            rx={5}
            fill="var(--wood-light)"
          />
          <rect
            x={centerX + width * 0.015}
            y={tableY + 24 * scale}
            width={width * 0.97}
            height={13 * scale}
            rx={3}
            fill="var(--wood)"
          />
          <rect x={centerX + width * 0.06} y={tableY + 37 * scale} width={26} height={height} fill="var(--wood-dark)" />
          <rect x={centerX + width * 0.92} y={tableY + 37 * scale} width={26} height={height} fill="var(--wood-dark)" />
          <g transform={`translate(${centerX + width * 0.182} ${tableY}) scale(${scale * 0.98})`}>
            <Chai />
          </g>
          <g transform={`translate(${centerX + width * 0.89} ${tableY}) scale(${scale * Math.min(1, width / 1300)})`}>
            <Radio />
          </g>
        </>
      )}
    </g>
  );
});
