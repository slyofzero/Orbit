"use client";
// "Find in the plan" section on /plan/list: search over all tasks, filter by upcoming/past/all,
// date range or day kind, paginate results, add a new day, and jump straight into EditDayDialog.

import { useState } from "react";
import { KIND_LABEL, KIND_PILL } from "@/components/dashboard/kit";
import { IconChevronLeft, IconChevronRight, IconPlus } from "@/components/icons";
import {
  Button,
  DateFilter,
  DatePicker,
  Dialog,
  Dropdown,
  Heading,
  Pill,
  Rich,
  SearchField,
  Table,
  Tabs,
  Text,
  useToast,
  type Column,
} from "@/components/ui";
import { formatDate, formatRange, formatShort, type DateRange, type IsoDate } from "@/lib/dates";
import { useMutation, useQuery } from "@/lib/db/client";
import type { ResultOf } from "@/lib/db/queries";
import { previewText } from "@/lib/manage";
import { DAY_PAGE, TASK_WHEN, TASK_WHEN_LABEL, type TaskWhen } from "@/lib/planner";
import type { PlanDayKind } from "@/types/tables";

type Row = NonNullable<ResultOf<"planner.tasks">>["rows"][number];
const KINDS = Object.keys(KIND_LABEL) as PlanDayKind[];
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function FindInPlan({
  today,
  plan,
  onEditDay,
}: {
  today: IsoDate;
  plan: { name: string; starts_on: IsoDate; ends_on: IsoDate };
  onEditDay: (date: IsoDate) => void;
}) {
  const toast = useToast();
  const addDay = useMutation("plan.addDay");
  const [search, setSearch] = useState("");
  const [when, setWhen] = useState<TaskWhen>("upcoming");
  const [kind, setKind] = useState<PlanDayKind | "">("");
  const [range, setRange] = useState<DateRange | null>(null);
  const [page, setPage] = useState<number | null>(null);

  const [addingOpen, setAddingOpen] = useState(false);
  const [newDate, setNewDate] = useState<IsoDate | null>(null);
  const [addError, setAddError] = useState("");

  const { data } = useQuery("planner.tasks", {
    search,
    when,
    kind: kind || null,
    range: range && { from: range.from, to: range.to, weekday: range.weekday ?? null },
    today,
    page,
    days: DAY_PAGE,
  });

  const reset = () => setPage(null);
  const toneOf = (r: Row) => (r.done ? "green" : r.on_date < today ? "red" : null);

  const columns: Column<Row>[] = [
    {
      key: "date",
      header: "Date",
      cell: (r) => (
        <span className={r.on_date === today ? "font-bold whitespace-nowrap text-accent" : "whitespace-nowrap"}>
          {formatDate(r.on_date)}
        </span>
      ),
    },
    {
      key: "day",
      header: "Day",
      cell: (r) => (
        <span className="block max-w-[200px] truncate text-gray">
          <Rich text={r.title ?? KIND_LABEL[r.kind]} />
        </span>
      ),
    },
    {
      key: "kind",
      header: "Type",
      cell: (r) => <Pill tone={KIND_PILL[r.kind]}>{KIND_LABEL[r.kind]}</Pill>,
    },
    {
      key: "task",
      header: "Task",
      cell: (r) => (
        <>
          <Rich text={previewText(r.body, 120)} />
          {toneOf(r) && <span className="sr-only">{toneOf(r) === "green" ? " (done)" : " (missed)"}</span>}
        </>
      ),
    },
    {
      key: "actions",
      header: "",
      cell: (r) => (
        <Button size="sm" variant="soft" onClick={() => onEditDay(r.on_date)}>
          Edit
        </Button>
      ),
    },
  ];

  const handleAddDay = async () => {
    if (!newDate) return setAddError("Pick a date first.");
    const r = await addDay.run({ date: newDate });
    if (!r) return;
    if (!r.ok) return setAddError(r.error);
    setAddError("");
    setAddingOpen(false);
    const created = newDate;
    setNewDate(null);
    toast(`Added **${formatDate(created)}**.`, "success");
    onEditDay(created);
  };

  return (
    <section
      aria-label="Find in the plan"
      className="mt-10 rounded-[14px] bg-sheet p-5 text-ink shadow-[0_6px_0_var(--wood-dark)] max-[600px]:p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Heading level={2} className="font-display text-xl text-ink">
          Find in the plan
        </Heading>
        <Button
          size="sm"
          variant="soft"
          icon={<IconPlus />}
          onClick={() => {
            setAddError("");
            setNewDate(null);
            setAddingOpen(true);
          }}
        >
          Add a day
        </Button>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="min-w-[220px] flex-1">
          <SearchField
            label="Search tasks"
            value={search}
            onChange={(value) => {
              setSearch(value);
              reset();
            }}
            placeholder="Search tasks or day titles"
          />
        </div>
        <div className="min-w-[240px] flex-1">
          <DateFilter
            value={range}
            onChange={(r) => {
              setRange(r);
              reset();
            }}
            min={plan.starts_on}
            max={plan.ends_on}
          />
        </div>
        <div className="w-[180px] max-[600px]:w-full">
          <Dropdown
            value={kind}
            onChange={(v) => {
              setKind(v as PlanDayKind | "");
              reset();
            }}
            options={[
              { value: "", label: "Every type of day" },
              ...KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] })),
            ]}
          />
        </div>
      </div>

      {data && (
        <>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <Tabs
              shape="bar"
              label="Which tasks"
              value={when}
              onChange={(w) => {
                setWhen(w);
                reset();
              }}
              tabs={TASK_WHEN.map((w) => ({ value: w, label: TASK_WHEN_LABEL[w], count: data.counts[w] }))}
            />
            <div className="flex items-center gap-3.5" aria-label="Legend">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2.5 w-4 rounded-[3px] bg-green/30" />
                <Text as="span" variant="small">
                  Done
                </Text>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2.5 w-4 rounded-[3px] bg-red/30" />
                <Text as="span" variant="small">
                  Missed
                </Text>
              </span>
            </div>
          </div>

          <Text variant="small" className="mb-2.5">
            {range
              ? `${plural(data.matched.tasks, "task")} in **${formatRange(range)}**, whichever tab is open.`
              : `${plural(data.matched.tasks, "task")} on ${plural(data.matched.days, "day")}, ${DAY_PAGE} days at a time.`}
          </Text>

          <Table
            columns={columns}
            rows={data.rows}
            rowKey={(r) => String(r.id)}
            groupBy={(r) => r.on_date}
            rowTone={toneOf}
            empty="Nothing matches."
          />

          {data.pages > 1 && (
            <nav aria-label="Pages of tasks" className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
              <Button
                variant="soft"
                size="sm"
                icon={<IconChevronLeft />}
                disabled={data.page === 0}
                onClick={() => setPage(data.page - 1)}
              >
                Previous
              </Button>
              <Text as="span" variant="small">
                {`Page ${data.page + 1} of ${data.pages}${data.rows.length ? ` · ${formatShort(data.rows[0].on_date)} to ${formatShort(data.rows[data.rows.length - 1].on_date)}` : ""}`}
              </Text>
              <Button
                variant="soft"
                size="sm"
                iconAfter={<IconChevronRight />}
                disabled={data.page >= data.pages - 1}
                onClick={() => setPage(data.page + 1)}
              >
                Next
              </Button>
            </nav>
          )}
        </>
      )}

      <Dialog
        open={addingOpen}
        onClose={() => setAddingOpen(false)}
        title="Add a day"
        footer={
          <>
            <Button variant="soft" onClick={() => setAddingOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={addDay.pending} onClick={() => void handleAddDay()}>
              Add a day
            </Button>
          </>
        }
      >
        <Text variant="small">{`Any free date from ${formatDate(plan.starts_on)} to ${formatDate(plan.ends_on)}.`}</Text>
        <DatePicker
          label="Date"
          value={newDate}
          onChange={(v) => {
            setNewDate(v);
            setAddError("");
          }}
          min={plan.starts_on}
          max={plan.ends_on}
          error={addError || undefined}
        />
      </Dialog>
    </section>
  );
}
