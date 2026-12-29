"use client";
// Kites chart for mock history: each scored attempt flies at its percentage score (0-100%), oldest on the left.

import { KitePaths } from "@/components/mocks/KiteSvg";
import { useWindowWidth } from "@/components/rooftop/RopeRow";
import { Heading, Text } from "@/components/ui";
import { txt } from "@/components/utils/txt";

export type KiteSkyPoint = {
  id: string;
  name: string;
  date: string;
  percent: number;
  paletteIndex: number;
  onOpen: () => void;
};

export function KiteSky({ points: all }: { points: KiteSkyPoint[] }) {
  const points = all.slice(-(useWindowWidth() < 900 ? 5 : 12));
  if (points.length < 2) return null;

  const scores = points.map((p) => p.percent);
  const minVal = Math.min(...scores);
  const maxVal = Math.max(...scores);
  const lo = Math.max(0, Math.floor((minVal - 12) / 10) * 10);
  const hi = Math.min(100, Math.max(lo + 20, Math.ceil((maxVal + 5) / 10) * 10));
  const step = hi - lo > 50 ? 20 : 10;
  const marks: number[] = [];
  for (let m = lo + step; m <= hi; m += step) {
    marks.push(m);
  }

  const diff = Math.round(points[points.length - 1].percent - points[0].percent);
  const heading =
    diff > 0
      ? `Up ${diff} ${diff === 1 ? "mark" : "marks"} since ${points[0].name}`
      : diff < 0
        ? `Down ${-diff} ${diff === -1 ? "mark" : "marks"} since ${points[0].name}`
        : `Level since ${points[0].name}`;

  const ratio = (val: number) => Math.max(0, Math.min(1, (val - lo) / (hi - lo)));

  return (
    <section>
      <div className="mt-[34px] mb-3">
        <Heading level={2} className="text-[28px]! leading-[1.2]! text-on-sky!">
          {heading}
        </Heading>
        <Text className="text-on-sky-2!">The higher the kite, the higher the score, out of 100.</Text>
      </div>

      <div className="relative h-[290px] [--kite:52px] min-[900px]:h-[330px] min-[900px]:[--kite:64px]">
        {marks.map((m) => (
          <div
            key={m}
            className="pointer-events-none absolute left-1/2 -ml-[50vw] w-screen border-t-2 border-dotted border-on-sky/26"
            style={{ bottom: `calc(44px + (100% - 104px) * ${ratio(m)})` }}
          >
            <span className="absolute bottom-0.5 left-3 font-body text-sm text-on-sky-2 min-[900px]:left-[max(clamp(24px,7vw,120px),calc(50vw-590px))]">
              {m}
            </span>
          </div>
        ))}
        <ol className="relative m-0 flex h-full list-none p-0 pl-[22px] min-[900px]:pl-11">
          {points.map((point) => {
            const r = ratio(point.percent);
            return (
              <li key={point.id} className="mx-auto max-w-[190px] min-w-0 flex-1">
                <button
                  type="button"
                  onClick={point.onOpen}
                  aria-label={`${point.name}, ${point.percent} percent, ${point.date}`}
                  className="group relative flex h-full w-full cursor-pointer flex-col items-center justify-end rounded-[10px] text-center leading-[1.3] text-on-sky focus-visible:outline-none"
                >
                  <span
                    className="pointer-events-none absolute bottom-11 left-1/2 border-l-[1.5px] border-on-sky/55"
                    style={{ height: `calc((100% - 104px) * ${r})` }}
                  />
                  <span
                    className="absolute left-1/2 z-[1] -ml-[calc(var(--kite)/2)] w-(--kite) translate-y-[38px] transition-[translate] duration-[250ms] group-hover:translate-y-[30px] group-focus-visible:translate-y-[30px] motion-reduce:transition-none"
                    style={{ bottom: `calc(44px + (100% - 104px) * ${r})` }}
                  >
                    <svg viewBox="-54 -56 108 134" className="block w-full" aria-hidden="true">
                      <KitePaths paletteIndex={point.paletteIndex} label={Math.round(point.percent)} />
                    </svg>
                  </span>
                  <span className="max-w-full truncate px-1 text-base font-semibold max-[899px]:text-sm">
                    {txt(point.name)}
                  </span>
                  <span className="text-sm text-on-sky-2">{txt(point.date)}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
