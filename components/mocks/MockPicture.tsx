"use client";
// The picture on a mock test: a kite over the town, as high as the score. Before the test is taken (`ratio` null) the
// kite lies on the roof beside its reel.

import { useId } from "react";
import { KitePaths, kiteSky } from "@/components/mocks/KiteSvg";
import { cx } from "@/components/utils/cx";

export function MockPicture({
  paletteIndex,
  ratio = null,
  wide = false,
  className,
}: {
  paletteIndex: number;
  /** The score as a share of full marks, 0 to 1. */
  ratio?: number | null;
  wide?: boolean;
  className?: string;
}) {
  const id = `mock-sky-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const sky = kiteSky(paletteIndex);
  const w = wide ? 460 : 220;
  const h = wide ? 190 : 112;
  const x = w * 0.6;
  const flies = ratio !== null;
  const y = flies ? 20 + (h - 58) * (1 - Math.max(0, Math.min(1, ratio))) : h - 27;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className={cx("block dark:brightness-[0.84]", className)}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky[0]} />
          <stop offset="1" stopColor={sky[1]} />
        </linearGradient>
      </defs>
      <rect width={w} height={h} fill={`url(#${id})`} />
      <circle cx={w * 0.2} cy={h * 0.36} r={h * 0.13} fill="#fff0c4" />
      <path
        d={`M0 ${h * 0.7}Q${w * 0.22} ${h * 0.48} ${w * 0.46} ${h * 0.66}T${w} ${h * 0.58}V${h}H0Z`}
        fill={sky[2]}
      />
      <path
        d={`M0 ${h}V${h - 20}H34V${h - 32}H64V${h - 16}H92V${h - 26}H${w - 92}V${h - 16}H${w - 64}V${h - 36}H${w - 30}V${h - 22}H${w}V${h}Z`}
        fill={sky[3]}
      />
      <path
        d={`M44 ${h - 24}h5M54 ${h - 24}h5M${w - 56} ${h - 27}h5M${w - 43} ${h - 27}h5M${w - 56} ${h - 14}h5`}
        stroke="#ffd98a"
        strokeWidth={6}
      />
      {flies ? (
        <path
          d={`M${x} ${y}Q${x - 26} ${y + (h - y) * 0.6} 102 ${h - 26}`}
          fill="none"
          stroke="#fff8ea"
          strokeWidth={1.4}
        />
      ) : (
        <>
          <path d={`M${x - 46} ${h - 26}q6-12 14 0`} fill="none" stroke="#fff8ea" strokeWidth={1.4} />
          <path d={`M${x - 58} ${h - 40}h12v14h-12Z`} fill="#c8482c" />
          <path d={`M${x - 62} ${h - 41}h20M${x - 62} ${h - 26}h20`} stroke="#fff0d0" strokeWidth={3} />
        </>
      )}
      <g transform={`translate(${x} ${y}) rotate(${flies ? 14 : 82}) scale(${wide ? 0.42 : 0.32})`}>
        <KitePaths paletteIndex={paletteIndex} />
      </g>
    </svg>
  );
}
