"use client";
// /progress/numbers?q=<question id>: direct route view for one question's history.

import { SkyPage } from "@/components/app/SkyPage";
import { IconSearch } from "@/components/icons";
import {
  Button,
  Callout,
  Card,
  EmptyState,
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

const BACK = "/progress/numbers?tab=questions";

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

export function QuestionHistory({ questionId }: { questionId: string | null }) {
  const { data, error } = useQuery("stats.history", { questionId: questionId ?? "" });
  if (!questionId) {
    return (
      <SkyPage section="progress" title="Question history" back={{ label: "Your numbers", href: BACK }}>
        <EmptyState
          icon={<IconSearch />}
          title="No question chosen"
          action={<Button href={BACK}>Back to your numbers</Button>}
        >
          Open a question from the Questions tab of Your numbers.
        </EmptyState>
      </SkyPage>
    );
  }
  if (!data) {
    return (
      <SkyPage section="progress" title="Question history" back={{ label: "Your numbers", href: BACK }}>
        {error ? (
          <Callout tone="caution" title="Couldn't load this question's history">
            {error}
          </Callout>
        ) : (
          <Loading label="Loading its history…" />
        )}
      </SkyPage>
    );
  }
  const question = data.question;
  if (!question) {
    return (
      <SkyPage section="progress" title="Question history" back={{ label: "Your numbers", href: BACK }}>
        <EmptyState
          icon={<IconSearch />}
          title="Question not found"
          action={<Button href={BACK}>Back to your numbers</Button>}
        >
          {`There is no question with the id \`${questionId}\`.`}
        </EmptyState>
      </SkyPage>
    );
  }

  return (
    <SkyPage
      section="progress"
      title="Question history"
      sub={`${question.subject_name} · ${question.topic_name}`}
      back={{ label: "Your numbers", href: BACK }}
      actions={
        <Button variant="primary" href={questionHref(question)}>
          {question.pool === "mock" ? "Open in the editor" : "Practise this question"}
        </Button>
      }
    >
      <div className="grid gap-5">
        <Card>
          <Rich block text={question.stem} />
        </Card>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-3">
          <StatTile value={question.shown} label="times shown" tone="accent" />
          <StatTile value={question.correct} label="right" tone="green" />
          <StatTile value={question.incorrect} label="wrong" tone="amber" />
          <StatTile value={question.skipped} label="unanswered" />
          <StatTile value={formatDuration(question.time_ms)} label="time spent" />
          <StatTile value={data.streak} label="right in a row" />
        </div>
        <Text variant="small" className="text-on-sky-2!">
          Every time this question was shown, newest first. **Time spent** counts only while it was on screen and you
          were active.
        </Text>
        <Table
          caption="Every time this question was shown"
          columns={columns}
          rows={data.entries}
          rowKey={(entry) => entry.id}
          rowTone={(entry) => (entry.outcome === "correct" ? "green" : entry.outcome === "incorrect" ? "red" : null)}
          empty="Never shown yet."
        />
      </div>
    </SkyPage>
  );
}
