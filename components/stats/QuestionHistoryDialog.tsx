"use client";
// Pop-up showing one question's answer history when clicked from the Questions tab of Your numbers.

import {
  Button,
  Callout,
  Card,
  Dialog,
  Loading,
  Pill,
  Rich,
  StatTile,
  Table,
  Text,
  type Column,
} from "@/components/ui";
import { useQuery } from "@/lib/db/client";
import { formatShort, todayIST } from "@/lib/dates";
import { formatDuration, istClock, questionHref, type HistoryEntry } from "@/lib/stats";

const columns: Column<HistoryEntry>[] = [
  {
    key: "when",
    header: "When",
    cell: (entry) => `${formatShort(todayIST(entry.recorded_at))}, ${istClock(entry.recorded_at)}`,
  },
  {
    key: "result",
    header: "Result",
    cell: (entry) =>
      entry.outcome === "correct" ? (
        <Pill tone="green">Right</Pill>
      ) : entry.outcome === "incorrect" ? (
        <Pill tone="red">Wrong</Pill>
      ) : (
        <Pill>Unanswered</Pill>
      ),
  },
  { key: "time", header: "Time spent", align: "right", cell: (entry) => formatDuration(entry.time_ms) },
  {
    key: "where",
    header: "Where",
    cell: (entry) => (entry.attempt_id ? `Mock: ${entry.mock_name ?? "deleted mock"}` : "Practice"),
  },
];

function HistoryBody({ questionId, onClose }: { questionId: string; onClose: () => void }) {
  const { data, error } = useQuery("stats.history", { questionId });
  const question = data?.question ?? null;

  return (
    <Dialog
      open
      onClose={onClose}
      title="Question history"
      size="wide"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          {question && (
            <Button variant="primary" href={questionHref(question)}>
              {question.pool === "mock" ? "Open in the editor" : "Practise this question"}
            </Button>
          )}
        </>
      }
    >
      {!data ? (
        error ? (
          <Callout tone="caution" title="Couldn't load this question's history">
            {error}
          </Callout>
        ) : (
          <Loading size="inline" label="Loading its history…" />
        )
      ) : !question ? (
        <Text>{`There is no question with the id \`${questionId}\`.`}</Text>
      ) : (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="neutral">{`${question.subject_name} · ${question.topic_name}`}</Pill>
            <Pill tone="neutral">{question.id}</Pill>
          </div>
          <Card>
            <Rich block text={question.stem} />
          </Card>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-2.5">
            <StatTile value={question.shown} label="times shown" tone="accent" />
            <StatTile value={question.correct} label="right" tone="green" />
            <StatTile value={question.incorrect} label="wrong" tone="amber" />
            <StatTile value={question.skipped} label="unanswered" />
            <StatTile value={formatDuration(question.time_ms)} label="time spent" />
            <StatTile value={data.streak} label="right in a row" />
          </div>
          <Table
            caption="Every time this question was shown"
            columns={columns}
            rows={data.entries}
            rowKey={(entry) => entry.id}
            rowTone={(entry) => (entry.outcome === "correct" ? "green" : entry.outcome === "incorrect" ? "red" : null)}
            empty="Never shown yet."
          />
        </div>
      )}
    </Dialog>
  );
}

export function QuestionHistoryDialog({ questionId, onClose }: { questionId: string | null; onClose: () => void }) {
  if (!questionId) return null;
  return <HistoryBody questionId={questionId} onClose={onClose} />;
}
