"use client";
import { useId } from "react";
import { potLook } from "@/lib/rooftop";

function range(start: number, end: number, step: number): number[] {
  return Array.from({ length: Math.floor((end - start) / step) + 1 }, (_, i) => start + i * step);
}

function zigzagPath(y: number, height: number): string {
  return (
    "M" +
    range(-49, 49, 7)
      .map((x, i) => `${x} ${y + (i % 2 ? height : 0)}`)
      .join("L")
  );
}

/** Decorative pot artwork (5 colours × 6 finishes; paired with 7 plant shapes gives 210 looks). */
export function Pot({ look = 0 }: { look?: number }) {
  const rawId = useId();
  const clipId = `rt-pot-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const info = potLook(look);
  const { col, ink, deep } = info.colour;
  const finish = info.finishIndex;

  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          <path d="M-42 8H42L31 70H-31Z" />
        </clipPath>
      </defs>
      <path d="M-42 8H42L31 70H-31Z" fill={col} />
      <g clipPath={`url(#${clipId})`}>
        {finish === 0 && (
          <>
            <path
              d="M-50 0H50V24Q46 34 41 25Q36 18 31 28V42Q26 52 20 42V30Q15 20 9 29Q4 38 -2 29Q-7 20 -12 32V50Q-18 60 -23 49V30Q-28 20 -33 28Q-39 38 -44 26L-50 22Z"
              fill={ink}
            />
            <path d="M-18 34V46M25 32V39" fill="none" stroke="#ffffff66" strokeWidth={3} strokeLinecap="round" />
          </>
        )}
        {finish === 1 && (
          <>
            <rect x={-50} y={22} width={100} height={30} fill={ink} />
            <path d={zigzagPath(30, 13)} fill="none" stroke={col} strokeWidth={5} strokeLinejoin="round" />
            <path d="M-50 18H50M-50 57H50" fill="none" stroke={ink} strokeWidth={2.5} />
          </>
        )}
        {finish === 2 &&
          [12, 22, 32, 42, 52, 62].map((y, row) =>
            range(-54, 50, 16).map((x) => (
              <rect
                key={`${row}-${x}`}
                x={x + (row % 2 ? 8 : 0)}
                y={y}
                width={13}
                height={7.5}
                rx={3}
                fill={row % 2 ? deep : ink}
              />
            )),
          )}
        {finish === 3 &&
          range(0, 43, 1).map((i) => {
            const x = -42 + ((i * 37) % 85);
            const y = 13 + ((i * 23) % 56);
            return i % 4 ? (
              <circle key={i} cx={x} cy={y} r={1 + (i % 3) * 0.6} fill={i % 3 ? deep : ink} />
            ) : (
              <path key={i} d={`M${x} ${y}l5-2 3 4-5 3Z`} fill={ink} />
            );
          })}
        {finish === 4 && (
          <>
            {range(-40, 40, 10).map((x) => (
              <g key={x}>
                <path d={`M${x} 8L${x * 0.74} 72`} fill="none" stroke={deep} strokeWidth={4.5} />
                <path d={`M${x + 3.6} 8L${(x + 3.6) * 0.74} 72`} fill="none" stroke="#ffffff40" strokeWidth={1.8} />
              </g>
            ))}
            <rect x={-50} y={34} width={100} height={7} fill={col} />
            <path d="M-50 34H50M-50 41H50" fill="none" stroke={deep} strokeWidth={1.8} />
          </>
        )}
        {finish === 5 &&
          [20, 36, 52, 68].map((y, row) =>
            range(-48, 48, 16).map((x, colIndex) => {
              const q = x + (row % 2 ? 8 : 0);
              return (
                <path
                  key={`${row}-${colIndex}`}
                  d={`M${q} ${y - 7}L${q + 7} ${y}L${q} ${y + 7}L${q - 7} ${y}Z`}
                  fill={(colIndex + row) % 3 ? ink : deep}
                />
              );
            }),
          )}
        <path d="M10 8H42L31 70H12Q24 40 10 8Z" fill="#00000026" />
      </g>
      <rect x={-48} y={-6} width={96} height={17} rx={5} fill={finish ? col : ink} />
      {finish === 2 &&
        range(-46, 38, 9).map((x) => (
          <path key={x} d={`M${x} 9L${x + 8} -4`} fill="none" stroke={deep} strokeWidth={3} />
        ))}
      {finish === 4 && <path d="M-46 0H46M-46 5H46" fill="none" stroke={deep} strokeWidth={1.6} />}
      {finish === 5 && range(-40, 40, 10).map((x) => <circle key={x} cx={x} cy={2.5} r={2.6} fill={ink} />)}
      {finish === 1 && <path d="M-46 2.5H46" fill="none" stroke={ink} strokeWidth={3} />}
      <rect x={-48} y={6} width={96} height={5} rx={2} fill="#00000026" />
    </g>
  );
}
