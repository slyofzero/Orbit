"use client";
// Dialog showing every question linked to a plan day, with its answered/correct status and a shortcut to practise.

import { Button, Code, Dialog, Loading, StatusDot, Text } from "@/components/ui";
import { useQuery } from "@/lib/db/client";
import { formatLong, type IsoDate } from "@/lib/dates";
import { previewText } from "@/lib/manage";

export function DayQuestionsDialog({
  open,
  onClose,
  date,
  today,
}: {
  open: boolean;
  onClose: () => void;
  date: IsoDate;
  today: IsoDate;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="wide"
      title={`Questions on ${formatLong(date)}`}
      footer={
        <>
          <Button variant="primary" href={`/practice/day?date=${date}`}>
            Practise these
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      {open && <DayQuestionsBody date={date} today={today} />}
    </Dialog>
  );
}

function DayQuestionsBody({ date, today }: { date: IsoDate; today: IsoDate }) {
  const { data } = useQuery("question.day", { date, today });
  if (data === undefined) return <Loading size="inline" label="Loading the day's questions…" />;
  if (!data.items.length) return <Text variant="muted">No questions are linked to this day.</Text>;

  const answered = data.items.filter(
    (item) => item.lastOutcome === "correct" || item.lastOutcome === "incorrect",
  ).length;
  const correct = data.items.filter((item) => item.lastOutcome === "correct").length;

  return (
    <div className="grid gap-2">
      <Text variant="hint">{`${answered} of ${data.items.length} answered, ${correct} correct.`}</Text>
      <div className="grid divide-y divide-line">
        {data.items.map((item, idx) => {
          const tone = item.lastOutcome === "correct" ? "green" : item.lastOutcome === "incorrect" ? "red" : "amber";
          const status =
            item.lastOutcome === "correct"
              ? "Correct"
              : item.lastOutcome === "incorrect"
                ? "Wrong"
                : item.lastOutcome === "skipped"
                  ? "Skipped"
                  : "Not answered";
          return (
            <div key={item.question.id} className="flex min-w-0 items-start gap-3 py-2.5">
              <Text as="span" variant="hint" className="w-6 shrink-0 pt-0.5 text-sm tabular-nums">
                {String(idx + 1)}
              </Text>
              <span className="pt-1.5" title={status}>
                <StatusDot tone={tone} label={status} />
              </span>
              <div className="grid min-w-0 flex-1 gap-0.5">
                <Text as="div" className="leading-snug break-words">
                  {previewText(item.question.stem, 140)}
                </Text>
                <div className="flex flex-wrap items-center gap-2">
                  <Code>{item.question.id}</Code>
                  <Text as="span" variant="hint" className="text-sm">
                    {status}
                  </Text>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
