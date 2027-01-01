"use client";
// Top of the Routine page: the cloud with the other places of Today, the day's name and intro on the sky, how much is done, "Show times", and the wooden
// "Edit routine" menu in the corner (a pop-up with the same choices on phones). It fades as the page scrolls.

import { useEffect, useRef, useState } from "react";
import { IconList } from "@/components/icons";
import { ROUTINE_COLUMN } from "@/components/routine/RoutineGround";
import { PlaceCloud } from "@/components/today/PlaceCloud";
import { EditPlanGrid, EditPlanMenu, type EditPlanAction } from "@/components/today/EditPlanMenu";
import { SkyButton } from "@/components/today/SkyButton";
import { Button, Dialog, Heading, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { hoursMinutes, type RoutineQuest, stepKey } from "@/lib/routineFile";

const FADE_OVER = 60; // px of scrolling

export function RoutineHead({
  title,
  intro,
  quests = [],
  done,
  minutesLeft = 0,
  current,
  hasSchedule = false,
  showTimes = false,
  actions = [],
  onToggleTimes,
  onOpenQuest,
}: {
  title: string;
  intro?: string | null;
  quests?: readonly RoutineQuest[];
  done?: ReadonlySet<string>;
  minutesLeft?: number;
  current?: string;
  hasSchedule?: boolean;
  showTimes?: boolean;
  actions?: EditPlanAction[];
  onToggleTimes?: () => void;
  onOpenQuest?: (quest: string) => void;
}) {
  const [open, setOpen] = useState<"menu" | "quests" | null>(null);
  const head = useRef<HTMLElement>(null);

  // the title fades before it can reach the logo
  useEffect(() => {
    const fade = () => {
      const el = head.current;
      if (!el) return;
      const left = Math.max(0, 1 - window.scrollY / FADE_OVER);
      el.style.opacity = String(left);
      el.style.visibility = left ? "" : "hidden";
    };
    fade();
    window.addEventListener("scroll", fade, { passive: true });
    return () => window.removeEventListener("scroll", fade);
  }, []);

  const doneIn = (quest: RoutineQuest) => quest.steps.filter((_, i) => done?.has(stepKey(quest.id, i))).length;
  const total = quests.reduce((sum, quest) => sum + quest.steps.length, 0);
  const finished = quests.reduce((sum, quest) => sum + doneIn(quest), 0);
  const closeThen = (item: EditPlanAction): EditPlanAction => ({
    ...item,
    onClick: () => {
      setOpen(null);
      item.onClick?.();
    },
  });

  return (
    <>
      {actions.length > 0 && (
        <div className="relative z-20 flex h-0 justify-end px-[clamp(14px,1.6vw,24px)] max-[899px]:hidden">
          <EditPlanMenu label="Edit routine" actions={{ day: [], plan: actions }} className="top-[-18px] h-fit" />
        </div>
      )}
      <header
        ref={head}
        className={cx(
          ROUTINE_COLUMN,
          "relative z-[1] flex items-end justify-between gap-x-12 gap-y-3 pt-[52px] max-[899px]:flex-col max-[899px]:items-stretch max-[899px]:pt-[34px]",
        )}
      >
        <PlaceCloud
          here="routine"
          className="flex-none min-[900px]:mr-[22px] min-[900px]:-ml-1.5 max-[899px]:mb-3 max-[899px]:self-center"
        />
        <div className="min-w-0 flex-1">
          <Heading level={1} className="text-[40px]! leading-[1.15]! text-on-sky! max-[899px]:text-[28px]!">
            {title}
          </Heading>
          {intro && <Text className="text-(--today-glass)!">{intro}</Text>}
        </div>
        {total > 0 && (
          <div className="flex-none text-right max-[899px]:text-left">
            <Text className="text-(--today-glass)! tabular-nums [&_strong]:text-on-sky">
              {`**${finished} of ${total}** steps done${minutesLeft > 0 ? `, ${hoursMinutes(minutesLeft)} to go` : ""}`}
            </Text>
            <div className="mt-3 flex flex-wrap justify-end gap-2 max-[899px]:justify-start">
              <SkyButton className="min-[900px]:hidden!" onClick={() => setOpen("menu")}>
                Edit routine
              </SkyButton>
              {quests.length > 4 && (
                <SkyButton icon={<IconList />} onClick={() => setOpen("quests")}>
                  Go to a quest
                </SkyButton>
              )}
            </div>
          </div>
        )}
      </header>

      <Dialog open={open === "menu"} onClose={() => setOpen(null)} title="Edit routine">
        <EditPlanGrid plain actions={{ day: [], plan: actions.map(closeThen) }} />
      </Dialog>
      <Dialog open={open === "quests"} onClose={() => setOpen(null)} title="Go to a quest">
        <div className="grid gap-1">
          {quests.map((quest) => {
            const count = doneIn(quest);
            return (
              <Button
                key={quest.id}
                variant="ghost"
                aria-current={quest.id === current ? "true" : undefined}
                onClick={() => {
                  setOpen(null);
                  onOpenQuest?.(quest.id);
                }}
                className={cx(
                  "h-auto! min-h-12! w-full justify-between! gap-3.5! rounded-[10px]! px-3.5! py-2! text-left! whitespace-normal!",
                  quest.id === current && "bg-sheet-2!",
                )}
              >
                <span className="font-semibold">{quest.title}</span>
                <span className="shrink-0 text-sm font-normal text-gray">
                  {count === quest.steps.length ? "Done" : `${count} of ${quest.steps.length} done`}
                </span>
              </Button>
            );
          })}
        </div>
      </Dialog>
    </>
  );
}
