"use client";
// Dialog showing every past attempt on a question from `stats.history`, opened from the three stats in the practice header.

import { Button, CopyButton, Dialog, Loading, Pill, StatTile, Table, Text, type Column } from "@/components/ui";
import { useQuery } from "@/lib/db/client";
import { formatShort, todayIST } from "@/lib/dates";
import { formatDuration, istClock, type HistoryEntry } from "@/lib/stats";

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
        <Pill>Not answered</Pill>
      ),
  },
  { key: "time", header: "Time spent", align: "right", cell: (entry) => formatDuration(entry.time_ms) },
  {
    key: "where",
    header: "Where",
    cell: (entry) => (entry.attempt_id ? `Mock: ${entry.mock_name ?? "deleted mock"}` : "Practice"),
  },
];

export function QuestionHistoryDialog({ questionId, onClose }: { questionId: string | null; onClose: () => void }) {
  return (
    <Dialog
      open={questionId !== null}
      onClose={onClose}
      title="Question history"
      size="wide"
      footer={
        <Button variant="soft" onClick={onClose}>
          Close
        </Button>
      }
    >
      {questionId && <HistoryBody questionId={questionId} />}
    </Dialog>
  );
}

function HistoryBody({ questionId }: { questionId: string }) {
  const { data, error } = useQuery("stats.history", { questionId });
  if (!data) {
    return error ? <Text variant="error">{error}</Text> : <Loading label="Loading history…" />;
  }
  const q = data.question;
  if (!q) {
    return <Text variant="muted">{`No history found for \`${questionId}\`.`}</Text>;
  }
  const avg = q.shown > 0 ? Math.round(q.time_ms / q.shown) : 0;

  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-2">
        <CopyButton text={questionId} label={questionId} copiedLabel="Copied ID" variant="soft" size="sm" />
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-3">
        <StatTile value={q.shown} label={q.shown === 1 ? "time shown" : "times shown"} />
        <StatTile value={q.correct} label="right" tone="green" />
        <StatTile value={q.incorrect} label="wrong" tone="amber" />
        <StatTile value={avg > 0 ? formatDuration(avg) : "NA"} label="average time" />
      </div>
      <Table
        caption="Attempts on this question"
        columns={columns}
        rows={data.entries.slice(0, 100)}
        rowKey={(entry) => entry.id}
        rowTone={(entry) => (entry.outcome === "correct" ? "green" : entry.outcome === "incorrect" ? "red" : null)}
        empty="Never answered yet."
      />
      <Text variant="small">Time counts only while the question was on screen.</Text>
    </div>
  );
}
