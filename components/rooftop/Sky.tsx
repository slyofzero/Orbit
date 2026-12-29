"use client";
import { useId, useMemo } from "react";
import { Kite } from "@/components/rooftop/Kite";
import { skyStars } from "@/lib/rooftop";

function Cloud({ x, y, scale, opacity }: { x: number; y: number; scale: number; opacity: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path
        d="M0 60C-34 60-40 20-4 20C2-14 52-22 68 8C88-12 128-2 126 26C158 24 162 60 130 60Z"
        fill="#fffdf4"
        opacity={opacity}
      />
      <path
        d="M-12 57C20 40 60 62 92 46C112 38 140 46 146 50C142 58 136 60 130 60H0C-6 60-10 59-12 57Z"
        fill="#f3dcc4"
        opacity={opacity}
      />
    </g>
  );
}

/** Sky backdrop (night milky way, twinkling stars, Saturn; day clouds and optional kites) without the moon/sun orb. */
export function Sky({
  width,
  height,
  kites = true,
  drift = true,
}: {
  width: number;
  height: number;
  kites?: boolean;
  drift?: boolean;
}) {
  const rawId = useId();
  const milkyWayId = `rt-mw-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const stars = useMemo(() => skyStars(width, height), [width, height]);
  const small = width < 900;
  let twinkleCount = 0;

  return (
    <g>
      <defs>
        <radialGradient id={milkyWayId}>
          <stop offset="0" stopColor="#cfc0ff" stopOpacity="0.34" />
          <stop offset="0.5" stopColor="#8f86d6" stopOpacity="0.13" />
          <stop offset="1" stopColor="#8f86d6" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="night">
        <g transform={`rotate(-24 ${width * 0.5} ${height * 0.75})`}>
          <ellipse
            cx={width * 0.5}
            cy={height * 0.75}
            rx={width * 0.8}
            ry={height * 0.2}
            fill={`url(#${milkyWayId})`}
          />
          <ellipse
            cx={width * 0.42}
            cy={height * 0.76}
            rx={width * 0.4}
            ry={height * 0.1}
            fill={`url(#${milkyWayId})`}
          />
          {stars.milkyWay.map((star, index) => (
            <circle key={index} cx={star.cx} cy={star.cy} r={star.r} fill={star.fill} opacity={star.opacity} />
          ))}
        </g>
        {stars.stars.map((star, index) => {
          const doesTwinkle = star.twinkle && twinkleCount++ < 14;
          return (
            <circle
              key={index}
              cx={star.cx}
              cy={star.cy}
              r={star.r}
              fill={star.fill}
              opacity={star.opacity}
              className={doesTwinkle ? "rt-tw" : undefined}
              style={doesTwinkle ? { animationDelay: `-${star.delaySeconds}s` } : undefined}
            />
          );
        })}
        <g
          className="max-[899px]:hidden"
          transform={`translate(${width * 0.93} ${height * (small ? 0.9 : 0.51)}) scale(1)`}
        >
          <g className="saturn" transform="rotate(-18)">
            <circle cx={0} cy={0} r={10} fill="#f0c890" />
            <path d="M-10 1Q0 6 10 1A10 10 0 0 1-10 1Z" fill="#d39a6c" />
            <ellipse rx={20} ry={5} fill="none" stroke="#f7dfb4" strokeWidth={2.4} />
            <path d="M-9.6-2A10 10 0 0 1 9.6-2Q0 1.4-9.6-2Z" fill="#f0c890" />
          </g>
        </g>
        <g opacity={0}>
          <path
            d="M0 0L-90-34"
            fill="none"
            stroke="#fff3d6"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx={0} cy={0} r={2.6} fill="#fff" />
        </g>
      </g>
      <g className="day">
        <g className={drift ? "rt-drift" : undefined}>
          <Cloud x={width * 0.52} y={height * 0.78} scale={1.25} opacity={0.95} />
          <Cloud x={width * 0.05} y={height * 1.02} scale={0.9} opacity={0.8} />
          <Cloud x={width * 0.86} y={height * 1.08} scale={0.8} opacity={0.8} />
          <Cloud x={width * 0.24} y={height * 0.42} scale={1.5} opacity={0.95} />
          <Cloud x={width * 0.7} y={height * 0.36} scale={1.1} opacity={0.9} />
        </g>
        {kites && (
          <g className="rt-kites">
            <g transform={`translate(${width * 0.62} ${height * 0.86}) scale(1)`}>
              <Kite primary="#d4593a" secondary="#f6b64b" />
            </g>
            <g transform={`translate(${width * 0.47} ${height * 1}) scale(0.6)`}>
              <Kite primary="#3f7f9e" secondary="#fff0d0" />
            </g>
          </g>
        )}
      </g>
    </g>
  );
}
