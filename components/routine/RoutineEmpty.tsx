"use client";
// A day without a routine: the bare hills, a word on what a routine is, the button that plans it with AI, and the
// week to pick another day from.

import { useMemo, useState } from "react";
import { IconSparkle } from "@/components/icons";
import { RoutineGround, ROUTINE_COLUMN, ROUTINE_PAGE } from "@/components/routine/RoutineGround";
import { RoutineHead } from "@/components/routine/RoutineHead";
import { RoutineHills } from "@/components/routine/RoutineHills";
import { RoutineImport } from "@/components/routine/RoutineImport";
import { MoonWeek, moonWeekDays } from "@/components/today/MoonWeek";
import { Button, Dialog, Heading, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { useMutation } from "@/lib/db/client";
import type { RemovedRoutine } from "@/lib/db/queries/routine";
import { addDays, formatLong, type IsoDate } from "@/lib/dates";
import { cardLabel, type PlannerDay } from "@/lib/planner";

const NONE: never[] = [];

export function RoutineEmpty({
  date,
  today,
  byDate,
  removed,
  onPickDay,
  onSaved,
}: {
  date: IsoDate;
  today: IsoDate;
  byDate: Map<IsoDate, PlannerDay>;
  removed: RemovedRoutine | null;
  onPickDay: (day: IsoDate) => void;
  onSaved: () => void;
}) {
  const [planOpen, setPlanOpen] = useState(false);
  const restore = useMutation("routine.restore");
  const week = useMemo(() => moonWeekDays(date, byDate, today), [date, byDate, today]);
  const day = cardLabel(date, today) === "Today" ? "today" : formatLong(date);

  return (
    <div className={ROUTINE_PAGE}>
      <RoutineHead title={`Plan ${day} as a routine`} />
      <RoutineHills quests={NONE} onOpen={() => undefined} className="-mt-10 max-[899px]:-mt-[26px]" />
      <RoutineGround>
        <div data-land-column className={cx(ROUTINE_COLUMN, "relative z-[1] flex-[1_0_auto] pt-[22px]")}>
          <Text className="max-w-[62ch] text-on-sky!">
            An AI chat turns the day into quests: what to watch, the key ideas, quick self-checks and the questions to
            practise, with times around your meals and breaks.
          </Text>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button variant="primary" icon={<IconSparkle />} onClick={() => setPlanOpen(true)}>
              Plan it with AI
            </Button>
            {removed?.date === date && (
              <Button variant="soft" onClick={() => void restore.run(removed)}>
                Bring back the last one
              </Button>
            )}
          </div>
          <div data-land="14" className="mt-[30px]">
            <Heading level={2} className="text-lg text-on-sky!">
              Another day
            </Heading>
          </div>
          <MoonWeek
            className="mt-2"
            days={week}
            selected={date}
            onSelect={onPickDay}
            onPrevious={() => onPickDay(addDays(date, -7))}
            onNext={() => onPickDay(addDays(date, 7))}
          />
        </div>
      </RoutineGround>

      <Dialog open={planOpen} onClose={() => setPlanOpen(false)} size="wide" title="Plan the day with AI">
        {planOpen && (
          <RoutineImport
            date={date}
            today={today}
            replacing={false}
            onSaved={() => {
              setPlanOpen(false);
              onSaved();
            }}
            onCancel={() => setPlanOpen(false)}
          />
        )}
      </Dialog>
    </div>
  );
}
