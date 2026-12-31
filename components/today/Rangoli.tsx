"use client";
// The day as a rangoli on the face of the moon: each task fills petals with colour, the ring of dots is the items answered.

import { useMemo } from "react";
import { cx } from "@/components/utils/cx";
import { rangoliDots, rangoliPetals, rangoliShape } from "@/lib/todayScene";

const POWDERS = 6;
const powder = (index: number) => `var(--today-powder-${(index % POWDERS) + 1})`;
const HEART = "M0 -22C26 -44 22 -76 0 -90C-22 -76 -26 -44 0 -22Z";

export function Rangoli({
  tasks,
  answered,
  items,
  className,
}: {
  tasks: readonly boolean[]; // done or not, in plan order
  answered: number;
  items: number;
  className?: string;
}) {
  const petals = useMemo(() => rangoliPetals(tasks), [tasks]);
  const shape = useMemo(() => rangoliShape(petals.length), [petals.length]);
  const dots = useMemo(() => rangoliDots(answered, items), [answered, items]);
  const fine = petals.length > 24;
  const doneCount = tasks.filter(Boolean).length;
  const label = [
    `Rangoli: ${doneCount} of ${tasks.length} ${tasks.length === 1 ? "task" : "tasks"} filled in`,
    ...(items > 0 ? [`${answered} of ${items} ${items === 1 ? "item" : "items"} answered`] : []),
  ].join(", ");

  return (
    <svg
      viewBox="-252 -252 504 504"
      role="img"
      aria-label={label}
      strokeLinejoin="round"
      strokeLinecap="round"
      className={cx("block overflow-visible", className)}
    >
      {petals.map((petal, index) => (
        <g key={index} transform={`rotate(${shape.step * index})`}>
          <g
            fill="none"
            stroke="var(--today-chalk)"
            strokeWidth={fine ? 4 : 5.5}
            strokeDasharray={fine ? "0 10" : "0 14"}
          >
            <path d={shape.arc} />
            <path d={shape.petal} />
          </g>
          <g
            className="transition-opacity duration-700 motion-reduce:transition-none"
            opacity={petal.on ? 1 : 0}
            stroke="var(--today-line)"
            strokeWidth={fine ? 2 : 5}
          >
            <path d={shape.arc} fill={powder(petal.colour + 2)} />
            <path d={shape.petal} fill={powder(petal.colour)} />
            <path d={shape.inner} fill={powder(petal.colour + 2)} strokeWidth={fine ? 1.2 : 3} />
          </g>
        </g>
      ))}
      {dots.map((dot, index) => (
        <circle
          key={index}
          cx={dot.x}
          cy={dot.y}
          r={dot.on ? 5.5 : 3.6}
          fill={dot.on ? "var(--today-powder-4)" : "var(--today-chalk)"}
        />
      ))}
      {Array.from({ length: 8 }, (_, index) => (
        <path
          key={index}
          transform={`rotate(${index * 45})`}
          d={HEART}
          fill={powder(index % 2)}
          stroke="var(--today-line)"
          strokeWidth={3}
        />
      ))}
      <circle r={20} fill="var(--today-line)" />
      <circle r={11} fill="var(--today-cloth-1)" />
    </svg>
  );
}
