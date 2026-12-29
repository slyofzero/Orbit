"use client";
// Stats → Topics: inline Subject filter, then topics ordered worst accuracy first with one-line cells, 4px leaf-dark
// left edge, no sort arrows, rating dot + words matching Practice's open book, and a Practise button.

import { RatingDot } from "@/components/books";
import { Button, Dropdown, Table, Text, type Column } from "@/components/ui";
import { ratingOf } from "@/lib/practice";
import { accuracy, topicHref, type StatsSummary, type StatsTopic } from "@/lib/stats";
import type { TopicRating } from "@/types/tables";

const RATING_WORDS: Record<TopicRating, string> = {
  know: "Know it",
  shaky: "Shaky",
  no_idea: "Not yet",
};

export function StatsTopics({
  data,
  subject,
  onSubject,
}: {
  data: StatsSummary;
  subject: string;
  onSubject: (id: string) => void;
}) {
  const topics = (subject ? data.topics.filter((topic) => topic.subject_id === subject) : data.topics)
    .slice()
    .sort((a, b) => {
      const aAcc = a.correct + a.incorrect ? a.correct / (a.correct + a.incorrect) : 2;
      const bAcc = b.correct + b.incorrect ? b.correct / (b.correct + b.incorrect) : 2;
      return aAcc - bAcc || b.incorrect - a.incorrect;
    });

  const topicCols: Column<StatsTopic>[] = [
    {
      key: "name",
      header: "Topic",
      cell: (row) => (
        <div className="grid gap-0.5 whitespace-nowrap">
          <span className="font-semibold">{row.name}</span>
          <span className="text-[14px] text-gray">{row.subject_name}</span>
        </div>
      ),
    },
    {
      key: "tried",
      header: "Tried",
      cell: (row) => (
        <span className="whitespace-nowrap">{row.total ? `${row.tried} of ${row.total}` : "No questions"}</span>
      ),
    },
    { key: "right", header: "Right", cell: (row) => <span className="whitespace-nowrap">{row.correct}</span> },
    { key: "wrong", header: "Wrong", cell: (row) => <span className="whitespace-nowrap">{row.incorrect}</span> },
    {
      key: "acc",
      header: "Accuracy",
      cell: (row) => {
        const acc = accuracy(row.correct, row.incorrect);
        return <span className="whitespace-nowrap">{acc === null ? "–" : `${acc}%`}</span>;
      },
    },
    {
      key: "rating",
      header: "You say",
      cell: (row) => {
        const rating = ratingOf(row.rating ?? null);
        return (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <RatingDot rating={rating} label={RATING_WORDS[rating]} />
            <span>{RATING_WORDS[rating]}</span>
          </span>
        );
      },
    },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (row) => {
        const href = topicHref(row);
        return href ? (
          <Button variant="soft" size="sm" href={href} className="bg-sheet! hover:bg-line!">
            Practise
          </Button>
        ) : null;
      },
    },
  ];

  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3 max-[699px]:gap-2.5">
        <Text as="span" className="shrink-0 font-semibold text-on-sky!">
          Subject
        </Text>
        <div className="min-w-0 flex-1">
          <Dropdown
            searchable
            value={subject}
            onChange={onSubject}
            options={[
              { value: "", label: "Every subject" },
              ...data.subjects.map((item) => ({ value: item.id, label: item.name })),
            ]}
          />
        </div>
      </div>

      <div className="[&_tbody_tr]:max-[560px]:shadow-[inset_4px_0_0_var(--leaf-dark)] [&_tbody_tr>td:first-child]:shadow-[inset_4px_0_0_var(--leaf-dark)] [&_tbody_tr>td:first-child]:max-[560px]:shadow-none [&_tbody_tr:hover>td]:bg-leaf-dark/20 [&_td]:text-[14px] [&_th]:text-[14px]">
        <Table
          caption="Topics"
          columns={topicCols}
          rows={topics}
          rowKey={(row) => row.id}
          empty="No topics in this subject."
        />
      </div>
    </div>
  );
}
