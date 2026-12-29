"use client";
// Potted plants standing on a wooden shelf board: one per subject, 7 across from x=72 to x=1368 on desktop.
// Every label is a single line with an ellipsis so all pots stand level on the board. "Row 1 of N" sits between
// two plain chevrons with no tile behind them.

import NextLink from "next/link";
import { useEffect, useState } from "react";
import { IconChevronLeft, IconChevronRight } from "@/components/icons";
import { Plant } from "@/components/rooftop";
import { IconButton, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { accuracy, type StatsSubject } from "@/lib/stats";

function potsForWidth(width: number): number {
  if (width >= 1200) return 7;
  if (width >= 900) return 5;
  if (width >= 560) return 4;
  return 3;
}

export function GardenShelf({ subjects }: { subjects: StatsSubject[] }) {
  const [perRow, setPerRow] = useState(7);
  const [page, setPage] = useState(0);

  useEffect(() => {
    const update = () => setPerRow(potsForWidth(window.innerWidth));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const rows = Math.max(1, Math.ceil(subjects.length / perRow));
  const current = Math.min(page, rows - 1);
  const shown = subjects.slice(current * perRow, (current + 1) * perRow);

  if (subjects.length === 0) {
    return (
      <div className="w-full px-[clamp(12px,5vw,72px)]">
        <div className="flex min-h-[150px] items-end justify-center border-b-[18px] border-wood-light pb-6 shadow-[0_9px_0_var(--wood-dark)]">
          <Text className="text-on-sky-2!">
            No subjects planted yet. Add a question pack or practise a topic to grow your garden.
          </Text>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full px-[clamp(12px,5vw,72px)]">
      <div
        className="flex items-end justify-between gap-2 border-b-[18px] border-wood-light pb-0 shadow-[0_9px_0_var(--wood-dark)] max-[899px]:justify-around max-[899px]:gap-1"
        role="list"
        aria-label="Subjects as potted plants"
      >
        {shown.map((subject, offset) => {
          const index = current * perRow + offset;
          const acc = accuracy(subject.correct, subject.incorrect);
          const low = acc !== null && acc < 60;
          const href = `/progress/numbers?tab=topics&subject=${encodeURIComponent(subject.id)}`;
          return (
            <div key={subject.id} role="listitem" className="flex min-w-0 flex-[0_1_150px] flex-col items-center">
              <NextLink
                href={href}
                title={subject.name}
                aria-label={`${subject.name}: ${acc === null ? "new, no answers yet" : `${acc}% right`}. Open topics.`}
                className="group flex w-full min-w-0 flex-col items-center text-center no-underline transition-transform duration-200 hover:-translate-y-1.5 focus-visible:-translate-y-1.5 focus-visible:outline-none motion-reduce:transition-none"
              >
                <Plant
                  kind={index % 7}
                  growth={(acc ?? 65) / 100}
                  pot={index}
                  className="block h-[min(23vh,250px)] w-full max-[899px]:h-[168px]"
                />
                <span
                  className={cx(
                    "mx-1 mb-2 flex w-[calc(100%-8px)] min-w-0 flex-col items-center rounded-[8px] px-2 py-[7px] leading-[1.2] shadow-[0_3px_0_rgba(0,0,0,0.22)]",
                    low ? "bg-glow text-book-ink" : "bg-sheet text-ink",
                  )}
                >
                  <span className="font-display text-[20px] leading-[1.15] font-semibold tabular-nums">
                    {acc === null ? "New" : `${acc}%`}
                  </span>
                  <span className="block max-w-full truncate text-[14px] font-medium">{txt(subject.name)}</span>
                </span>
              </NextLink>
            </div>
          );
        })}
      </div>

      {rows > 1 && (
        <div className="mt-2.5 flex min-h-11 items-center justify-center gap-4 text-on-sky">
          <IconButton
            label="Previous row of plants"
            disabled={current === 0}
            onClick={() => setPage(current - 1)}
            className="bg-transparent! text-on-sky! shadow-none! hover:bg-transparent! hover:opacity-75! focus-visible:bg-transparent! disabled:opacity-30!"
          >
            <IconChevronLeft />
          </IconButton>
          <span className="text-[14px] font-medium tabular-nums">{`Row ${current + 1} of ${rows}`}</span>
          <IconButton
            label="Next row of plants"
            disabled={current >= rows - 1}
            onClick={() => setPage(current + 1)}
            className="bg-transparent! text-on-sky! shadow-none! hover:bg-transparent! hover:opacity-75! focus-visible:bg-transparent! disabled:opacity-30!"
          >
            <IconChevronRight />
          </IconButton>
        </div>
      )}
    </div>
  );
}
