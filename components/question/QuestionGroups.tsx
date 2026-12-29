"use client";
import { useEffect, useRef } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { Heading } from "@/components/ui/Heading";
import { Text } from "@/components/ui/Text";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { summarizeGroup, type HouseGroup, type HouseQuestionState } from "@/lib/questionHouse";

/** Dialog listing all question groups, optionally headed by `section`. Picking a group switches the house view without moving `current`. */
export function QuestionGroups({
  open,
  onClose,
  groups,
  states,
  current,
  viewedGroup,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  groups: readonly HouseGroup[];
  states: readonly HouseQuestionState[];
  current: number;
  viewedGroup: number;
  onSelect: (groupIndex: number) => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const totalQuestions = groups.reduce((sum, group) => sum + group.count, 0);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      listRef.current?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, viewedGroup]);

  let lastSection: string | undefined;

  return (
    <Dialog open={open} onClose={onClose} title="Groups of questions" size="md">
      <Text variant="muted" className="text-sm">
        {`${groups.length} ${groups.length === 1 ? "group" : "groups"}, ${totalQuestions} ${
          totalQuestions === 1 ? "question" : "questions"
        }. Pick one to see it in the house.`}
      </Text>
      {groups.length === 0 ? (
        <Text variant="muted" className="py-4 text-center text-sm">
          No groups yet.
        </Text>
      ) : (
        <div ref={listRef} className="grid gap-1.5">
          {groups.map((group, groupIndex) => {
            const showSection = Boolean(group.section && group.section !== lastSection);
            if (group.section) lastSection = group.section;
            const summary = summarizeGroup(states, group, current);
            const isViewed = groupIndex === viewedGroup;
            const rightPct = group.count > 0 ? Math.round((summary.right / group.count) * 1000) / 10 : 0;
            const wrongPct = group.count > 0 ? Math.round((summary.wrong / group.count) * 1000) / 10 : 0;
            const progressLabel = `${summary.isCurrent ? "You are here. " : ""}${
              summary.answered === group.count ? "All answered" : `${summary.answered} of ${group.count}`
            }`;

            return (
              <div key={`${group.start}-${groupIndex}`} className="grid gap-1.5">
                {showSection && (
                  <Heading level={3} className="mt-2 px-1 text-sm font-semibold text-gray">
                    {group.section}
                  </Heading>
                )}
                <button
                  type="button"
                  aria-current={isViewed ? "true" : undefined}
                  onClick={() => onSelect(groupIndex)}
                  className={cx(
                    "question-house-group-row grid min-h-[48px] w-full cursor-pointer gap-1 rounded-[10px] border-2 px-3 py-2 text-left font-body focus-visible:outline-none",
                    isViewed
                      ? "border-accent bg-accent-soft text-ink"
                      : "border-transparent bg-sheet-2 text-ink hover:border-line hover:bg-line/50 focus-visible:border-line focus-visible:bg-line/50",
                  )}
                >
                  <span className="flex min-w-0 items-baseline justify-between gap-3">
                    <span className="min-w-0 flex-1 truncate text-base font-semibold">
                      {txt(group.name || `Group ${groupIndex + 1}`)}
                    </span>
                    <span className="shrink-0 text-sm whitespace-nowrap text-gray tabular-nums">
                      {txt(progressLabel)}
                    </span>
                  </span>
                  <span aria-hidden="true" className="flex h-2 w-full overflow-hidden rounded-full bg-line">
                    {rightPct > 0 && <span className="h-full bg-green" style={{ width: `${rightPct}%` }} />}
                    {wrongPct > 0 && <span className="h-full bg-red" style={{ width: `${wrongPct}%` }} />}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </Dialog>
  );
}
