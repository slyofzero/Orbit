"use client";
// Results card shown when a practice sitting is submitted or finished: right, wrong, skipped, time, marks,
// a "See what went wrong" list with links to each wrong question, Back, and Practise the wrong ones again.

import { QuestionField } from "@/components/question/QuestionField";
import { fmtMarks } from "@/components/question/format";
import { Button, Callout, Disclosure, Heading, Rich, StatTile, Text } from "@/components/ui";
import { IconRefresh } from "@/components/icons";
import { formatDuration } from "@/lib/stats";
import type { SessionResultsSummary } from "@/lib/strictDay";

export function SessionResults({
  title,
  subtitle,
  summary,
  leftAgain,
  strict,
  isDay,
  back,
  onReview,
  onAgain,
  onRetryWrong,
  onOpen,
}: {
  title: string;
  subtitle: string;
  summary: SessionResultsSummary;
  leftAgain: boolean;
  strict: boolean;
  isDay: boolean;
  back: { href: string; label: string };
  onReview?: () => void;
  onAgain?: () => void;
  onRetryWrong?: () => void;
  /** Opens one of the wrong questions for looking through. */
  onOpen?: (questionId: string) => void;
}) {
  const {
    right,
    wrong,
    skipped,
    earlier,
    total,
    answered,
    scorePct,
    accuracy,
    attemptedPct,
    timeMs,
    marks,
    wrongItems,
  } = summary;
  const eligible = answered + skipped;
  const marksLabel = marks > 0 ? `+${fmtMarks(marks)}` : marks < 0 ? `−${fmtMarks(Math.abs(marks))}` : "0";

  return (
    <div className="mx-auto grid min-h-[calc(100dvh-140px)] max-w-[680px] content-center px-4 py-10">
      <section className="night-card relative overflow-hidden rounded-[22px] bg-sheet/93 px-[42px] pt-9 pb-8 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--ink)_13%,transparent),0_14px_26px_#0000002e] max-[899px]:rounded-[18px] max-[899px]:px-5 max-[899px]:pt-[26px] max-[899px]:pb-6">
        <QuestionField />
        <div className="relative grid gap-5">
          {leftAgain && (
            <Callout tone="warn" title="Submitted because you left again">
              Your answers are saved, and the questions you had not seen are marked as skipped.
            </Callout>
          )}
          <div className="grid gap-1">
            <Heading level={1} className="font-display text-[28px]! leading-[1.15]! font-semibold text-ink!">
              {title}
            </Heading>
            <Text variant="muted">{subtitle}</Text>
          </div>

          <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-3">
            <StatTile value={right} label="right" tone="green" />
            <StatTile value={wrong} label="wrong" tone="amber" />
            <StatTile value={skipped} label="skipped" />
            <StatTile value={timeMs > 0 ? formatDuration(timeMs) : "0s"} label="time" />
            <StatTile value={marksLabel} label="marks" tone="accent" />
          </div>

          <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-3">
            <StatTile value={scorePct !== null ? `${scorePct}%` : "—"} label="score" tone="accent" />
            <StatTile value={accuracy !== null ? `${accuracy}%` : "—"} label="accuracy" tone="green" />
            <StatTile value={attemptedPct !== null ? `${attemptedPct}%` : "—"} label="attempted" />
          </div>

          <Text variant="small">
            {scorePct !== null ? `Score: ${scorePct}% (${right}/${eligible}, including skipped). ` : ""}
            {accuracy !== null ? `Accuracy: ${accuracy}% (${right}/${answered} attempted). ` : ""}
            {attemptedPct !== null ? `Attempted: ${attemptedPct}% (${answered}/${eligible}). ` : ""}
            {earlier > 0
              ? `${earlier} of ${total} ${earlier === 1 ? "question was" : "questions were"} answered in an earlier sitting, so not counted above. `
              : ""}
            {skipped > 0
              ? `${skipped} ${skipped === 1 ? "question" : "questions"} left unanswered${isDay ? ", still pending on the day" : ""}.`
              : "Every question answered."}
            {wrong > 0 ? " The wrong ones are in your mistake log." : ""}
          </Text>

          {wrongItems.length > 0 && (
            <Disclosure title={`See what went wrong (${wrongItems.length})`}>
              <ul className="m-0 grid list-none gap-2 p-0 pt-2">
                {wrongItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start justify-between gap-3 rounded-[10px] bg-sheet-2 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      {onOpen ? (
                        <Button variant="ghost" size="sm" onClick={() => onOpen(item.id)}>
                          {`Question ${item.number}`}
                        </Button>
                      ) : (
                        <Text>{`Question ${item.number}`}</Text>
                      )}
                      <div className="line-clamp-2 text-sm text-gray">
                        <Rich text={item.stem} />
                      </div>
                    </div>
                    {item.marksLost > 0 && (
                      <span className="shrink-0 text-sm font-semibold text-red tabular-nums">
                        {`−${fmtMarks(item.marksLost)}`}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </Disclosure>
          )}

          <div className="flex flex-wrap gap-2.5">
            <Button variant="primary" href={back.href}>
              {`Back to ${back.label.toLowerCase()}`}
            </Button>
            {wrongItems.length > 0 && onRetryWrong && (
              <Button variant="soft" icon={<IconRefresh />} onClick={onRetryWrong}>
                Practise the wrong ones again
              </Button>
            )}
            {strict && onReview && (
              <Button variant="soft" onClick={onReview}>
                Go through the questions
              </Button>
            )}
            {!strict && onAgain && (
              <Button variant="soft" icon={<IconRefresh />} onClick={onAgain}>
                Practise again
              </Button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
