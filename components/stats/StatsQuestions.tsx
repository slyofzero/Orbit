"use client";
// Stats → Questions: big All shown / Mistake log buttons (pond blue when picked), Sort by on the right, and a paged
// table of questions with pond-coloured left edge and Question, Topic, Shown, Right, Wrong, Skipped, Average, Latest.

import { useEffect, useState } from "react";
import { QuestionHistoryDialog } from "@/components/stats/QuestionHistoryDialog";
import { Button, Code, Dropdown, Loading, Pill, Rich, Segmented, Table, Text, type Column } from "@/components/ui";
import { useQuery } from "@/lib/db/client";
import { pageOf, previewText } from "@/lib/manage";
import {
  STATS_PAGE,
  avgTime,
  formatDurationSpaced,
  type QuestionShow,
  type QuestionSort,
  type StatsQuestion,
  type StatsSummary,
} from "@/lib/stats";

const SORTS: { value: QuestionSort; label: string }[] = [
  { value: "recent", label: "Most recent" },
  { value: "time", label: "Most time spent" },
  { value: "wrong", label: "Most times wrong" },
  { value: "accuracy", label: "Lowest accuracy" },
  { value: "shown", label: "Most often shown" },
];

const columns: Column<StatsQuestion>[] = [
  {
    key: "text",
    header: "Question",
    cell: (row) => (
      <div className="grid max-w-[360px] gap-1">
        <span className="justify-self-start [&_code]:bg-transparent! [&_code]:p-0! [&_code]:text-[14px]! [&_code]:text-ink!">
          <Code>{row.id}</Code>
        </span>
        <span className="block truncate text-[14px] text-ink-2">
          <Rich text={previewText(row.stem, 80)} />
        </span>
      </div>
    ),
  },
  { key: "topic", header: "Topic", cell: (row) => <span className="whitespace-nowrap">{row.topic_name}</span> },
  { key: "shown", header: "Shown", cell: (row) => <span className="whitespace-nowrap">{row.shown}</span> },
  { key: "right", header: "Right", cell: (row) => <span className="whitespace-nowrap">{row.correct}</span> },
  { key: "wrong", header: "Wrong", cell: (row) => <span className="whitespace-nowrap">{row.incorrect}</span> },
  { key: "skipped", header: "Skipped", cell: (row) => <span className="whitespace-nowrap">{row.skipped}</span> },
  {
    key: "avg",
    header: "Average",
    cell: (row) => <span className="whitespace-nowrap">{formatDurationSpaced(avgTime(row))}</span>,
  },
  {
    key: "latest",
    header: "Latest",
    cell: (row) =>
      row.latest === "correct" ? (
        <Pill tone="green">Right</Pill>
      ) : row.latest === "incorrect" ? (
        <Pill tone="red">Wrong</Pill>
      ) : (
        <Pill>Skipped</Pill>
      ),
  },
];

export function StatsQuestions({
  data,
  show,
  onShow,
}: {
  data: StatsSummary;
  subject?: string;
  onSubject?: (id: string) => void;
  show: QuestionShow;
  onShow: (s: QuestionShow) => void;
}) {
  const [sort, setSort] = useState<QuestionSort>("recent");
  const [page, setPage] = useState(0);
  const [openQuestionId, setOpenQuestionId] = useState<string | null>(null);

  const { data: list } = useQuery("stats.questions", {
    subjectId: null,
    topicId: null,
    show,
    sort,
    limit: STATS_PAGE,
    offset: page * STATS_PAGE,
  });
  const pager = pageOf(list?.matched ?? 0, page, STATS_PAGE);

  useEffect(() => {
    if (list && page > 0 && page !== pager.page) setPage(pager.page);
  }, [list, page, pager.page]);

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="[&_button]:min-h-[42px] [&_button]:rounded-[11px] [&_button]:border-2 [&_button]:px-3.5 [&_button]:text-[15px] [&_button[aria-checked=false]]:border-line [&_button[aria-checked=false]]:bg-sheet-2 [&_button[aria-checked=false]]:text-ink [&_button[aria-checked=true]]:border-[#6ea0bd] [&_button[aria-checked=true]]:bg-[#3d6b86] [&_button[aria-checked=true]]:text-[#fff8ea]">
          <Segmented
            label="Which questions"
            value={show}
            onChange={(value) => {
              onShow(value);
              setPage(0);
            }}
            segments={[
              { value: "all", label: "All shown" },
              {
                value: "mistakes",
                label: (
                  <span className="inline-flex items-center gap-2">
                    <span>Mistake log</span>
                    <span
                      className={
                        show === "mistakes"
                          ? "rounded-[7px] bg-white/20 px-2 py-0.5 text-[14px] leading-none font-semibold tabular-nums"
                          : "rounded-[7px] bg-ink/12 px-2 py-0.5 text-[14px] leading-none font-semibold tabular-nums"
                      }
                    >
                      {data.totals.mistakes}
                    </span>
                  </span>
                ),
              },
            ]}
          />
        </div>
        <div className="ml-auto flex items-center gap-2.5 max-[699px]:ml-0 max-[699px]:w-full">
          <Text as="span" className="shrink-0 font-semibold whitespace-nowrap text-on-sky!">
            Sort by
          </Text>
          <div className="w-[180px] max-[699px]:flex-1">
            <Dropdown
              value={sort}
              onChange={(value) => {
                setSort(value);
                setPage(0);
              }}
              options={SORTS}
            />
          </div>
        </div>
      </div>

      {!list && <Loading size="inline" label="Loading questions…" />}
      {list && (
        <div className="[&_tbody_tr]:max-[560px]:shadow-[inset_5px_0_0_#3d6b86] [&_tbody_tr>td:first-child]:shadow-[inset_5px_0_0_#3d6b86] [&_tbody_tr>td:first-child]:max-[560px]:shadow-none [&_tbody_tr:hover>td]:bg-[#3d6b86]/20 [&_td]:text-[14px] [&_th]:text-[14px]">
          <Table
            caption="Questions"
            columns={columns}
            rows={list.rows}
            rowKey={(row) => row.id}
            onRowClick={(row) => setOpenQuestionId(row.id)}
            empty={show === "mistakes" ? "No mistakes here. Nice." : "Nothing matches."}
          />
        </div>
      )}

      {list && pager.pages > 1 && (
        <nav
          aria-label="Pages of questions"
          className="mt-1 flex flex-wrap items-center justify-center gap-3 text-on-sky"
        >
          <Button variant="soft" size="sm" disabled={pager.page === 0} onClick={() => setPage(pager.page - 1)}>
            Previous
          </Button>
          <Text as="span" variant="small" className="text-on-sky-2!">
            {`Page ${pager.page + 1} of ${pager.pages}`}
          </Text>
          <Button
            variant="soft"
            size="sm"
            disabled={pager.page >= pager.pages - 1}
            onClick={() => setPage(pager.page + 1)}
          >
            Next
          </Button>
        </nav>
      )}

      <QuestionHistoryDialog questionId={openQuestionId} onClose={() => setOpenQuestionId(null)} />
    </div>
  );
}
