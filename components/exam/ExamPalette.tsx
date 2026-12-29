"use client";
// The five-state question palette: legend with counts inside the shapes, section heading,
// numbered question buttons, and the Submit test button. Also renders as a slide-over panel on phones.

import {
  EXAM_BADGE_CLASS,
  EXAM_BTN_OUTLINE,
  EXAM_BTN_SUBMIT,
  EXAM_HEX,
  EXAM_STATUS_LABEL,
} from "@/components/exam/examTheme";
import { IconX } from "@/components/icons";
import { Button, Heading } from "@/components/ui";
import { cx, txt } from "@/components/utils";
import { EXAM_STATUSES, countStatuses, type ExamStatus } from "@/lib/exam";

/** Small green dot shown on the "answered and marked" circle badge. */
function MarkedDot() {
  return (
    <span
      aria-hidden="true"
      className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-[1.5px] border-[#ffffff]"
      style={{ backgroundColor: EXAM_HEX.greenDot }}
    />
  );
}

/** Shared five-state legend; when `counts` is provided, each shape displays its count inside. */
export function ExamLegend({ counts }: { counts?: Record<ExamStatus, number> }) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-2.5">
      {EXAM_STATUSES.map((status) => (
        <li key={status} className="flex items-center gap-2 text-sm leading-tight" style={{ color: EXAM_HEX.ink }}>
          <span
            aria-hidden="true"
            className={cx(
              "relative grid h-7 min-w-[30px] shrink-0 place-items-center px-1 text-sm font-semibold tabular-nums",
              EXAM_BADGE_CLASS[status],
            )}
          >
            {counts ? counts[status] : ""}
            {status === "answered_marked" && <MarkedDot />}
          </span>
          <span>{txt(EXAM_STATUS_LABEL[status])}</span>
        </li>
      ))}
    </ul>
  );
}

export function ExamPalette({
  allStatuses,
  sectionName,
  indices,
  current,
  open,
  onClose,
  onJump,
  onSubmit,
}: {
  allStatuses: ExamStatus[];
  sectionName: string;
  indices: number[]; // global indices in the current section
  current: number; // global index of the open question
  open: boolean; // mobile panel visibility
  onClose: () => void;
  onJump: (globalIndex: number) => void;
  onSubmit: () => void;
}) {
  const counts = countStatuses(allStatuses);

  const panelBody = (
    <div className="flex h-full min-h-0 flex-col gap-4 p-4" style={{ backgroundColor: EXAM_HEX.panel }}>
      <div className="flex items-center justify-between gap-2 min-[900px]:hidden">
        <Heading level={2} className="font-sans text-base font-semibold text-[#1a1a1a]!">
          Questions
        </Heading>
        <Button
          variant="ghost"
          size="sm"
          icon={<IconX />}
          onClick={onClose}
          className={cx("min-h-[36px] shadow-none", EXAM_BTN_OUTLINE)}
        >
          Close
        </Button>
      </div>

      <div className="shrink-0">
        <ExamLegend counts={counts} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pt-1">
        <Heading level={2} className="mb-2.5 font-sans text-sm font-semibold text-[#1a1a1a]!">
          {sectionName}
        </Heading>
        <div role="group" aria-label={`Questions in ${sectionName}`} className="flex flex-wrap gap-2">
          {indices.map((globalIndex) => {
            const status = allStatuses[globalIndex];
            const active = globalIndex === current;
            return (
              <button
                key={globalIndex}
                type="button"
                aria-current={active ? "true" : undefined}
                aria-label={`Question ${globalIndex + 1}, ${EXAM_STATUS_LABEL[status].toLowerCase()}`}
                onClick={() => {
                  onJump(globalIndex);
                  onClose();
                }}
                className={cx(
                  "relative grid h-10 min-w-[42px] cursor-pointer place-items-center px-1.5 text-sm font-semibold tabular-nums transition-colors focus-visible:outline-none",
                  EXAM_BADGE_CLASS[status],
                  active && "ring-2 ring-[#111111] ring-offset-2",
                )}
              >
                {globalIndex + 1}
                {status === "answered_marked" && <MarkedDot />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="shrink-0 pt-2">
        <Button variant="primary" block onClick={onSubmit} className={cx("shadow-none", EXAM_BTN_SUBMIT)}>
          Submit test
        </Button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop right sidebar */}
      <aside
        aria-label="Question palette"
        className="hidden min-h-0 w-[300px] shrink-0 border-l min-[900px]:block"
        style={{ borderColor: EXAM_HEX.border, backgroundColor: EXAM_HEX.panel }}
      >
        {panelBody}
      </aside>

      {/* Mobile slide-over panel over the question */}
      {open && (
        <div className="fixed inset-0 z-30 flex justify-end min-[900px]:hidden">
          <button
            type="button"
            aria-label="Close question palette"
            onClick={onClose}
            className="flex-1 bg-[#00000059]"
          />
          <aside
            aria-label="Question palette"
            className="h-full w-[min(320px,88vw)] border-l shadow-lg"
            style={{ borderColor: EXAM_HEX.border, backgroundColor: EXAM_HEX.panel }}
          >
            {panelBody}
          </aside>
        </div>
      )}
    </>
  );
}
