"use client";
// One cream mock test paper pegged to a line for Question pack → Mock tests:
// red peg on top, rope line across, title, circular score or New stamp, duration/full-screen,
// question/section counts, attempt note, and dark Open button.

import { Button, Rich } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import type { ResultOf } from "@/lib/db/queries";

export type ManageMockItem = ResultOf<"manage.mocks">[number];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const num = (n: number) => String(Math.round(n * 100) / 100);
const duration = (minutes: number) => (minutes >= 60 && minutes % 60 === 0 ? `${minutes / 60} h` : `${minutes} min`);

export function PackMockSheet({ mock, onOpen }: { mock: ManageMockItem; onOpen: () => void }) {
  const hasScore = mock.attempts > 0 && mock.best !== null;
  const stampText = hasScore ? num(mock.best!) : "New";

  return (
    <article
      className={cx(
        "relative grid min-w-0 content-start justify-items-start gap-[3px] rounded-[3px] bg-[#f6e6c4] px-4 pt-[26px] pb-[15px] text-sm text-[#3a261f] shadow-[4px_5px_0_#0003]",
        "-rotate-[0.8deg] even:rotate-[0.7deg] [&:nth-child(3n)]:-rotate-[0.3deg] max-[900px]:rotate-0!",
        "before:pointer-events-none before:absolute before:top-[-11px] before:left-1/2 before:z-10 before:-ml-[5px] before:h-[27px] before:w-[11px] before:rounded-[3px] before:bg-[#d4593a] before:content-['']",
        "after:pointer-events-none after:absolute after:-top-[1px] after:-right-[11px] after:-left-[11px] after:border-t-[2.5px] after:border-gray after:content-['']",
      )}
    >
      <span
        className={cx(
          "absolute top-[22px] right-[13px] grid h-[52px] min-w-[52px] rotate-[9deg] place-items-center rounded-full border-[3px] border-double font-display font-semibold leading-none tabular-nums",
          hasScore ? "border-[#a5432d] text-lg text-[#a5432d]" : "border-[#3d6b86] text-sm text-[#3d6b86]",
        )}
      >
        {stampText}
      </span>

      <h3 className="w-full break-words pr-[58px] font-display text-lg font-semibold leading-snug text-[#3a261f]">
        <Rich text={mock.name} />
      </h3>

      <span className="text-[#6d5140]">
        <Rich text={`${duration(mock.minutes)}${mock.full_screen ? ", full screen" : ""}`} />
      </span>
      <span className="text-[#6d5140]">
        <Rich text={`${plural(mock.questions, "question")}, ${plural(mock.sections.length, "section")}`} />
      </span>
      <span className="text-[#6d5140]">
        <Rich
          text={
            mock.attempts
              ? `Taken ${mock.attempts === 1 ? "once" : `${mock.attempts} times`}${mock.best !== null ? `, best ${num(mock.best)}` : ""}`
              : "Not taken yet"
          }
        />
      </span>

      <div className="mt-2">
        <Button
          size="sm"
          onClick={onOpen}
          className="bg-[#3a261f]! text-[#fff3dc]! shadow-none! hover:bg-[#5a3d30]! focus-visible:bg-[#5a3d30]!"
        >
          Open
        </Button>
      </div>
    </article>
  );
}
