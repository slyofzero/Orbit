"use client";
// The dialogs of the mock exam screen: submit summary, quit confirmation, instructions,
// and the full-screen warning shown when full screen is left.

import { ExamLegend } from "@/components/exam/ExamPalette";
import { EXAM_BTN_OUTLINE, EXAM_BTN_PRIMARY } from "@/components/exam/examTheme";
import { Button, Callout, Dialog, Rich, Table, Text } from "@/components/ui";
import { cx } from "@/components/utils";
import { ALLOWED_WARNINGS, FULL_SCREEN_RULES, FULL_SCREEN_TITLE } from "@/lib/exam";

export type ExamDialogKind = null | "submit" | "quit" | "help";

export type ExamSectionSummary = {
  name: string;
  total: number;
  not_visited: number;
  not_answered: number;
  answered: number;
  marked: number;
  answered_marked: number;
};

export function ExamDialogs({
  dialog,
  summary,
  note,
  submitting,
  quitting,
  away,
  fsProblem,
  onClose,
  onSubmit,
  onQuit,
  onReturnFullScreen,
}: {
  dialog: ExamDialogKind;
  summary: ExamSectionSummary[];
  note: string | null;
  submitting: boolean;
  quitting: boolean;
  away: { warnings: number } | null;
  fsProblem: string | null;
  onClose: () => void;
  onSubmit: () => void;
  onQuit: () => void;
  onReturnFullScreen: () => void;
}) {
  return (
    <>
      <Dialog
        open={dialog === "submit"}
        onClose={onClose}
        title="Submit the test?"
        footer={
          <>
            <Button variant="ghost" onClick={onClose} className={cx("shadow-none", EXAM_BTN_OUTLINE)}>
              No, go back
            </Button>
            <Button
              variant="primary"
              loading={submitting}
              onClick={onSubmit}
              className={cx("shadow-none", EXAM_BTN_PRIMARY)}
            >
              Yes, submit
            </Button>
          </>
        }
      >
        <Table
          columns={[
            { key: "s", header: "Section", cell: (row) => row.name },
            { key: "a", header: "Answered", align: "right", cell: (row) => row.answered + row.answered_marked },
            { key: "n", header: "Not answered", align: "right", cell: (row) => row.not_answered + row.marked },
            { key: "m", header: "Marked", align: "right", cell: (row) => row.marked + row.answered_marked },
            { key: "v", header: "Not visited", align: "right", cell: (row) => row.not_visited },
          ]}
          rows={summary}
          rowKey={(row) => row.name}
        />
        <Text>You can&apos;t change your answers after submitting.</Text>
      </Dialog>

      <Dialog
        open={dialog === "quit"}
        onClose={onClose}
        title="Quit this test?"
        footer={
          <>
            <Button variant="ghost" onClick={onClose} className={cx("shadow-none", EXAM_BTN_OUTLINE)}>
              Keep going
            </Button>
            <Button variant="danger" loading={quitting} onClick={onQuit}>
              Quit without scoring
            </Button>
          </>
        }
      >
        <Callout tone="caution" title="Quitting ends the test for good.">
          {
            "It is kept in your history as **abandoned**, it is not scored, and none of its answers count in your stats."
          }
        </Callout>
      </Dialog>

      <Dialog open={dialog === "help"} onClose={onClose} title="Instructions">
        {note && <Rich text={note} block />}
        <Text block>
          {`- Jumping, Back and Next do **not** save the answer; use **Save and next** or **Mark for review and next**.
- Answered and marked questions are still marked.
- **Clear response** removes the saved answer.
- The timer never pauses; at zero the test is submitted for you.`}
        </Text>
        <div className="pt-2">
          <ExamLegend />
        </div>
      </Dialog>

      <Dialog
        open={!!away}
        shake
        onClose={onReturnFullScreen}
        size="wide"
        title="You left full screen"
        footer={
          <Button variant="danger" onClick={onReturnFullScreen}>
            Return to full screen now
          </Button>
        }
      >
        <Text className="text-lg font-semibold">
          {away && away.warnings >= ALLOWED_WARNINGS
            ? "This was your last warning. Leave full screen once more, for any reason, and this test is over."
            : `This is warning ${away?.warnings ?? 1} of ${ALLOWED_WARNINGS}.`}
        </Text>
        <Callout tone="caution" title={FULL_SCREEN_TITLE}>
          <Rich block text={FULL_SCREEN_RULES} />
        </Callout>
        <Text>**The timer is running right now.** Every second here is lost from your test.</Text>
        {fsProblem && <Text variant="error">{fsProblem}</Text>}
      </Dialog>
    </>
  );
}
