"use client";
import { useMemo } from "react";

/** Terrace parapet, pierced diamond brick pattern and floor planks. */
export function Wall({
  width,
  height,
  span = width,
  offsetX = 0,
}: {
  width: number;
  height: number;
  span?: number;
  offsetX?: number;
}) {
  const scale = Math.max(0.55, Math.min(1.12, height / 860, (width + 260) / 1500));
  const small = width < 900;
  const top = height * (small ? 0.46 : 0.62);
  const floorY = height * (small ? 0.68 : 0.84);

  const bricks = useMemo(() => {
    const cell = 46 * scale;
    const brickTop = top + 74 * scale;
    const items: { d: string; fill: string }[] = [];
    for (let x = width * 0.03; x < span; x += cell) {
      if (Math.floor(x / (width * 0.34)) % 2 === 0) {
        for (let row = 0; row < 2; row++) {
          items.push({
            d: `M${x + cell * 0.46} ${brickTop + row * cell}l${cell * 0.38} ${cell * 0.42}l-${cell * 0.38} ${cell * 0.42}l-${cell * 0.38}-${cell * 0.42}Z`,
            fill: row ? "var(--hill-2)" : "var(--hill-1)",
          });
        }
      }
    }
    return items;
  }, [width, span, scale, top]);

  const seams = useMemo(() => {
    const items: string[] = [];
    for (let x = -width * 0.1; x < span; x += 150 * scale) {
      items.push(`M${x} ${height * 1.1}L${x + 50} ${floorY}`);
    }
    return items;
  }, [width, span, scale, height, floorY]);

  return (
    <g transform={offsetX ? `translate(${offsetX} 0)` : undefined}>
      <rect x={0} y={top} width={span} height={height * 1.3} fill="var(--wall)" />
      <rect x={0} y={top + 44} width={span} height={15} fill="var(--wall-dark)" />
      {bricks.map((brick, index) => (
        <path key={index} d={brick.d} fill={brick.fill} />
      ))}
      <rect x={-10} y={top - 14} width={span + 20} height={26} rx={4} fill="var(--wall-light)" />
      <rect x={-10} y={top + 12} width={span + 20} height={9} fill="var(--wall-dark)" />
      <rect x={0} y={floorY} width={span} height={height * 1.3} fill="var(--floor)" />
      {seams.map((d, index) => (
        <path
          key={index}
          d={d}
          fill="none"
          stroke="var(--wall-dark)"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.6}
        />
      ))}
    </g>
  );
}
