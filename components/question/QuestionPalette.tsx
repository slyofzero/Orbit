"use client";
// The grid of question numbers beside a sitting: one button per question, coloured by where you are with it,
// the open one outlined. Click a number to jump to that question. Practice states come from lib/session.ts; a
// mock's five exam states (not visited · not answered · answered · marked · answered and marked) from lib/exam.ts.
// `groups` splits the grid into titled runs (a day's practice page with a routine: one per routine step), still
// numbered straight through, with one legend under them all.
// Put it in a height-capped flex column (a Card with `flex flex-col max-h-…`): the number buttons then scroll inside
// it and the legend stays in view under them. Unconstrained, it just grows.

import { useEffect, useRef } from "react";
import { cx, txt } from "@/components/utils";
import type { ExamStatus } from "@/lib/exam";
import type { PaletteState } from "@/lib/session";

type State = PaletteState | ExamStatus;

const PRACTICE: ReadonlySet<State> = new Set(["new", "seen", "right", "wrong", "suspended"]);

const BOX: Record<State, string> = {
  new: "border-transparent bg-plum/70 text-cream hover:border-ink focus-visible:border-ink",
  seen: "border-hi bg-plum/70 text-cream hover:border-ink focus-visible:border-ink",
  right: "border-transparent bg-hi text-hero hover:border-ink focus-visible:border-ink",
  wrong: "border-transparent bg-red text-sheet hover:border-ink focus-visible:border-ink",
  suspended: "border-transparent bg-sheet-2 text-gray line-through hover:border-ink focus-visible:border-ink",
  not_visited: "border-line bg-sheet text-gray hover:border-ink",
  not_answered: "border-red bg-red-soft text-red",
  answered: "border-green bg-green text-white",
  // Violet, like the real exam screen, so marked questions stand apart from answered (green) and the accent (teal).
  marked: "border-violet bg-violet-soft text-violet",
  answered_marked: "border-violet bg-violet text-sheet",
};
const LABEL: Record<State, string> = {
  new: "Not opened",
  seen: "Opened, not answered",
  right: "Right",
  wrong: "Wrong",
  suspended: "Suspended",
  not_visited: "Not visited",
  not_answered: "Not answered",
  answered: "Answered",
  marked: "Marked for review",
  answered_marked: "Answered and marked for review (will be marked)",
};
const ORDER: State[] = [
  "new",
  "seen",
  "right",
  "wrong",
  "suspended",
  "not_visited",
  "not_answered",
  "answered",
  "marked",
  "answered_marked",
];

/** The little green dot on "answered and marked": it has an answer that will count. */
function Dot({ small = false }: { small?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "absolute rounded-full border-sheet bg-green",
        small ? "-top-1 -right-1 size-2 border" : "-top-1 -right-1 size-2.5 border-[1.5px]",
      )}
    />
  );
}

export function QuestionPalette({
  states,
  current,
  onJump,
  label = "Questions",
  start = 1,
  counts = false,
  groups,
}: {
  states: State[]; // one per question, in order
  current: number; // index of the open question (-1 = none of these, e.g. it is in another section)
  onJump: (index: number) => void;
  label?: string; // read aloud for the group
  start?: number; // the number shown on the first button (a mock section starts where the last one ended)
  counts?: boolean; // show how many are in each state in the legend (mocks)
  groups?: { title: string; start: number; size: number }[]; // titled runs of the states (start = index into states)
}) {
  const present = ORDER.filter((s) => states.includes(s));
  // Keep the open question's button in view inside the scroll box (arrow keys, Next, Back): scroll just enough,
  // and only the box, never the page. A button already in view doesn't move it.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    const btn = el?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!el || !btn) return;
    const room = 8; // px, so the outline around the open button shows too
    const b = btn.getBoundingClientRect();
    const v = el.getBoundingClientRect();
    if (b.top - room < v.top) el.scrollTop -= v.top - b.top + room;
    else if (b.bottom + room > v.bottom) el.scrollTop += b.bottom - v.bottom + room;
  }, [current, start]);
  const grid = (from: number, size: number, name: string) => (
    <div role="group" aria-label={name} className="grid grid-cols-[repeat(auto-fill,minmax(40px,1fr))] gap-1.5">
      {states.slice(from, from + size).map((state, k) => {
        const i = from + k;
        const practice = PRACTICE.has(state);
        return (
          <button
            key={i}
            type="button"
            aria-label={`Question ${i + start}: ${LABEL[state]}`}
            aria-current={i === current ? "step" : undefined}
            onClick={() => onJump(i)}
            className={cx(
              practice
                ? "relative grid h-[44px] cursor-pointer place-items-center rounded-t-[14px] rounded-b-[3px] border-2 font-display text-sm font-semibold tabular-nums transition-colors duration-[120ms] focus-visible:outline-none"
                : "relative grid h-10 cursor-pointer place-items-center rounded-md border-[1.5px] font-display text-sm font-bold tabular-nums transition-colors duration-[120ms] focus-visible:border-gray",
              BOX[state],
              i === current &&
                (practice ? "border-b-[3px] border-b-accent font-semibold" : "outline-2 outline-offset-2 outline-ink"),
            )}
          >
            {i + start}
            {state === "answered_marked" && <Dot />}
          </button>
        );
      })}
    </div>
  );
  return (
    <div className="flex min-h-0 flex-col gap-3">
      {/* p-1.5 / -m-1.5: room for the open button's outline, which the scroll box would clip */}
      <div ref={box} className="-m-1.5 grid min-h-0 gap-3 overflow-y-auto overscroll-contain p-1.5">
        {groups?.length
          ? groups.map((g) => (
              <div key={g.start} className="grid gap-1.5">
                <span className="text-sm leading-snug font-semibold text-gray">{txt(g.title)}</span>
                {grid(g.start, g.size, g.title)}
              </div>
            ))
          : grid(0, states.length, label)}
      </div>
      <div className="flex shrink-0 flex-wrap gap-x-3.5 gap-y-1.5 text-sm text-gray">
        {present.map((s) => {
          const practice = PRACTICE.has(s);
          return (
            <span key={s} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={cx(
                  "relative border-[1.5px]",
                  practice ? "h-4 w-3.5 rounded-t-[6px] rounded-b-[2px]" : "size-3 rounded-[4px]",
                  BOX[s].split(" hover:")[0],
                )}
              >
                {s === "answered_marked" && <Dot small />}
              </span>
              {txt(counts ? `${states.filter((x) => x === s).length} · ${LABEL[s]}` : LABEL[s])}
            </span>
          );
        })}
      </div>
    </div>
  );
}
