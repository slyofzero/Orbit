"use client";
// The routine's timeline (docs/PLANS.md §6), in the Routine view's side column: the schedule as a vertical day. A work
// slot names its step and quest and opens it, with a bar in its quest's colour (the same as the quest's tab and card);
// breaks and free time are small lines; meals and fixed events are tinted. On today the slot running now is highlighted, past ones fade, and the list scrolls to now on open.

import { useEffect, useMemo, useRef, useState } from "react";
import { minutesInto } from "@/components/routine/RoutineImport";
import { questTone } from "@/components/routine/RoutineParts";
import { Button, Card, Heading, Rich, Text } from "@/components/ui";
import { IconCheck, IconClock } from "@/components/icons";
import { cx } from "@/components/utils/cx";
import type { IsoDate } from "@/lib/dates";
import { clockTime, stepKey, type Routine, type SlotKind } from "@/lib/routineFile";

const DOT: Record<SlotKind, string> = {
  work: "size-3 border-accent bg-accent",
  break: "size-2 border-gray bg-sheet",
  meal: "size-3 border-amber bg-amber",
  event: "size-3 border-blue bg-blue",
  free: "size-2 border-line-2 bg-sheet",
};

/** Minutes into `live` (today's date), kept up to date every 30 s; null when the routine isn't today's. */
export function useNowMinutes(live: IsoDate | null): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!live) return setNow(null);
    const tick = () => setNow(minutesInto(live));
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, [live]);
  return now;
}

export function RoutineTimeline({
  routine,
  done,
  open,
  live,
  onOpen,
}: {
  routine: Routine;
  done: ReadonlySet<string>;
  open: { quest: string; step: number };
  live: IsoDate | null; // today's date when the routine is today's: highlights the slot running now
  onOpen: (quest: string, step: number) => void;
}) {
  const slots = routine.schedule;
  const now = useNowMinutes(live);
  const quests = useMemo(() => new Map(routine.quests.map((q) => [q.id, q])), [routine]);

  // scroll the list to the slot running now (or the next one), once
  const list = useRef<HTMLOListElement>(null);
  const scrolled = useRef(false);
  useEffect(() => {
    if (now === null || scrolled.current || !list.current) return;
    scrolled.current = true;
    const i = slots.findIndex((s) => now < s.end);
    const el = i > 0 ? (list.current.children[i + 1] as HTMLElement | undefined) : undefined; // +1: the line
    if (el) list.current.scrollTop = el.offsetTop - 48;
  }, [now, slots]);

  return (
    <Card className="rounded-[22px]">
      <div className="flex items-center justify-between gap-2">
        <Heading level={2} className="flex items-center gap-1.5 text-[1.05rem]">
          <IconClock className="size-4 text-accent" />
          Timeline
        </Heading>
        <Text variant="hint">{`${clockTime(slots[0].start)} to ${clockTime(slots[slots.length - 1].end)}`}</Text>
      </div>
      <ol
        ref={list}
        className="relative mt-3 max-h-[62vh] overflow-y-auto pr-1 min-[1100px]:max-h-[max(240px,calc(100dvh-23rem))]"
      >
        <span aria-hidden="true" className="absolute top-2 bottom-2 left-[57px] w-0.5 rounded bg-line" />
        {slots.map((s, i) => {
          const past = now !== null && now >= s.end;
          const cur = now !== null && now >= s.start && now < s.end;
          const small = s.kind === "break" || s.kind === "free";
          const q = s.quest ? quests.get(s.quest) : undefined;
          const step = q && s.step !== null ? q.steps[s.step] : undefined;
          const ok = q && s.step !== null && done.has(stepKey(q.id, s.step));
          const isOpen = q && open.quest === q.id && open.step === s.step;
          const minutes = s.end - s.start;
          return (
            <li
              key={i}
              className={cx("relative grid grid-cols-[48px_20px_minmax(0,1fr)] items-start py-1", past && "opacity-50")}
            >
              <span
                className={cx(
                  "pt-1.5 text-right font-display tabular-nums",
                  small ? "text-[0.78rem] text-gray" : "text-[0.92rem] font-bold",
                )}
              >
                {clockTime(s.start)}
              </span>
              <span
                aria-hidden="true"
                className={cx("relative z-1 mx-auto mt-2.5 rounded-full border-2", DOT[s.kind])}
              />
              {q && step && s.step !== null ? (
                <Button
                  variant="ghost"
                  size="sm"
                  block
                  aria-current={cur ? "time" : undefined}
                  onClick={() => onOpen(q.id, s.step!)}
                  className={cx(
                    "h-auto! items-stretch! justify-start! gap-2.5! rounded-[12px]! px-2! py-1.5! text-left! leading-normal! font-normal! whitespace-normal!",
                    cur ? "bg-accent-soft!" : isOpen && "bg-sheet-2!",
                  )}
                >
                  {/* the quest's colour: the same bar as its tab and its card */}
                  <span
                    aria-hidden="true"
                    className={cx("w-1 flex-none rounded-full", questTone(routine.quests, q.id).bar)}
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex min-w-0 items-start gap-1.5">
                      <span
                        className={cx(
                          "min-w-0 flex-1 text-[0.9rem] leading-snug font-bold",
                          ok && "text-gray line-through",
                        )}
                      >
                        <Rich text={step.title} />
                      </span>
                      {ok && <IconCheck className="mt-0.5 size-3.5 flex-none text-green" />}
                    </span>
                    <Text
                      as="span"
                      className="text-[0.78rem] leading-snug text-gray"
                    >{`${q.title} · ${minutes} min`}</Text>
                  </span>
                </Button>
              ) : (
                <div
                  aria-current={cur ? "time" : undefined}
                  className={cx(
                    "rounded-[12px] px-2.5",
                    s.kind === "event"
                      ? "bg-blue-soft py-1.5 font-bold"
                      : s.kind === "meal"
                        ? "bg-amber-soft/70 py-1.5 font-bold"
                        : "py-1 text-[0.82rem] text-gray",
                    cur && "outline-2 outline-accent",
                  )}
                >
                  <Rich text={s.title ?? (s.kind === "break" ? "Break" : "Free")} />
                  <Text as="span" className={cx("ml-1.5 text-[0.78rem] font-normal", !small && "text-gray")}>
                    {small ? `· ${minutes} min` : `${minutes} min`}
                  </Text>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
