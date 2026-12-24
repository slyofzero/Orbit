"use client";
// Manage pack → Questions (v1's QuestionsPanel): four banks, each question in exactly one (lib/manage.ts
// QUESTION_BANKS): Practice, Programming (code questions), Mock (mock-only questions; filter by mock) and
// Suspended (any question you suspended, with its reason and Bring back), plus Bookmarked (every bookmarked question,
// newest first, with its note and Edit note in place of Suspend; a view across the four, so its Empty only takes the bookmarks off). Find a
// question by id or text, filter by topic, then edit, suspend or delete it, or add a new one; "Empty" clears the whole
// bank after you type its phrase. ?q=<id> in the address opens that question. Clicking a row opens that one
// question in this tab (`openHref`; a mock-only question opens the editor). Shown in pages of MANAGE_PAGE (20)
// rows, so a big pack never loads all at once; changing the bank, search or a filter goes back to page 1.
// "Edit with JSON" (every tab but Mock; QuestionEditDialog) changes many questions in place with one file.

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { QuestionEditDialog } from "@/components/manage/QuestionEditDialog";
import { QuestionEditor } from "@/components/manage/QuestionEditor";
import { SuspendDialog, useRestoreQuestion } from "@/components/manage/SuspendDialog";
import { BookmarkDialog } from "@/components/question/Bookmark";
import { IconChevronLeft, IconChevronRight, IconPencil, IconPlus, IconTrash } from "@/components/icons";
import {
  Button,
  Code,
  ConfirmDialog,
  Dropdown,
  Loading,
  Pill,
  Rich,
  SearchField,
  Table,
  Tabs,
  Text,
  useToast,
  type Column,
} from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { useUndoChange } from "@/components/utils/useUndoChange";
import { useMutation, useQuery } from "@/lib/db/client";
import type { ResultOf } from "@/lib/db/queries";
import {
  BANK_LABEL,
  MANAGE_PAGE,
  QUESTION_BANKS,
  emptyPhrase,
  pageOf,
  previewText,
  type QuestionBank,
} from "@/lib/manage";
import { suspendLabel } from "@/lib/suspend";
import { EDIT_BANKS, type EditBank } from "@/lib/questionEdit";
import type { QuestionType } from "@/types/tables";

export type Overview = ResultOf<"manage.overview">;
type Row = ResultOf<"manage.questions">["rows"][number];
/** Which question the editor is open on: an id, a new one (starting in a bank), or none. */
type Editing =
  | { id: string }
  | { id: null; preset?: { mockId: string; sectionId: number | null }; type?: QuestionType }
  | null;
/** Where a row opens (this tab): a practice question as a sitting of just itself, a code question on its
 *  Programming screen. A mock-only question has no practice screen of its own: null, it opens in the editor. */
const openHref = (r: Row) =>
  r.pool === "mock"
    ? null
    : r.type === "code"
      ? `/practice/code?id=${encodeURIComponent(r.id)}`
      : `/practice/session?q=${encodeURIComponent(r.id)}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function QuestionsPanel({ overview }: { overview: Overview }) {
  const toast = useToast();
  const router = useRouter();
  const focusId = useSearchParams().get("q");
  const [bank, setBank] = useState<QuestionBank>("practice");
  const [needle, setNeedle] = useState(focusId ?? "");
  const [mockId, setMockId] = useState(""); // Mock bank only: "" = every mock
  const [topic, setTopic] = useState("");
  const [page, setPage] = useState(0); // 0-based
  const [edit, setEdit] = useState<Editing>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [emptying, setEmptying] = useState(false);
  const [bulk, setBulk] = useState(false); // the "Edit with JSON" dialog is open
  const [noting, setNoting] = useState<{ id: string; note: string | null } | null>(null); // Edit note
  const [noteOpen, setNoteOpen] = useState(false);
  const [suspending, setSuspending] = useState<string | null>(null); // the question the Suspend dialog is open on
  const restore = useRestoreQuestion();
  const remove = useMutation("manage.removeQuestion");
  const undoChange = useUndoChange();
  const empty = useMutation("manage.emptyBank");
  const { data, dataFor } = useQuery("manage.questions", {
    search: needle,
    bank,
    mockId: bank === "mock" && mockId ? mockId : null,
    topicId: topic || null,
    limit: MANAGE_PAGE,
    offset: page * MANAGE_PAGE,
  });
  // the bank the rows on screen belong to: on a tab switch the old table stays (with its own columns) until the new
  // bank's rows arrive, then both swap together, so the table doesn't show new columns over old rows and re-fit
  const shown: QuestionBank = dataFor?.bank ?? bank;
  // the controls (as soon as you click a tab) and the table (once its rows arrive) slide in from the side of the tab
  // you moved to (styles/animations/manage-questions.css); while the new tab's rows load, the old table dims a little
  const tableSlide = useSlide(shown);
  const controlSlide = useSlide(bank);
  const pager = pageOf(data?.matched ?? 0, page);
  const counts: Record<QuestionBank, number> = {
    practice: overview.counts.practice,
    programming: overview.counts.programming,
    mock: overview.counts.mockQuestions,
    suspended: overview.counts.suspended,
    bookmarked: overview.counts.bookmarked,
  };
  const editBank = (EDIT_BANKS as readonly string[]).includes(bank) ? (bank as EditBank) : null;
  const inBank = counts[bank] + (bank === "mock" ? overview.counts.mocks : 0);

  useEffect(() => {
    if (focusId) setEdit({ id: focusId });
  }, [focusId]);
  // the list shrank under this page (a delete, another tab): go to its new last page
  useEffect(() => {
    if (data && page > 0 && page !== pager.page) setPage(pager.page);
  }, [data, page, pager.page]);

  const reset = () => setPage(0);
  const del = async (id: string) => {
    const r = await remove.run({ id });
    setConfirm(null);
    if (r) toast(r.retired ? `Deleted ${id}. Your past answers to it are kept in your stats.` : `Deleted ${id}.`);
  };
  /** A new question starts in the bank on screen: a code question in Programming, the picked mock in Mock. */
  const addNew = () => {
    if (bank === "programming") return setEdit({ id: null, type: "code" });
    const m = bank === "mock" ? (overview.mocks.find((x) => x.id === mockId) ?? overview.mocks[0]) : undefined;
    setEdit({ id: null, preset: m ? { mockId: m.id, sectionId: m.sections[0]?.id ?? null } : undefined });
  };
  const emptyIt = async () => {
    const r = await empty.run({ bank });
    if (!r) return false; // the hook already showed the error
    reset();
    if (bank === "bookmarked") {
      toast(
        `Emptied Bookmarked: ${plural(r.questions, "bookmark")} removed. The questions stay.`,
        "neutral",
        await undoChange(),
      );
      return true;
    }
    toast(
      `Emptied ${BANK_LABEL[bank]}: ${plural(r.questions, "question")}${bank === "mock" ? ` and ${plural(r.mocks, "mock test")}` : ""} removed.`,
      "neutral",
      await undoChange(),
    );
    return true;
  };

  const columns: Column<Row>[] = [
    { key: "id", header: "Id", cell: (r) => <Code nowrap>{r.id}</Code> },
    ...(shown === "mock"
      ? [
          {
            key: "place",
            header: "Mock",
            cell: (r: Row) => (
              <span className="block max-w-[200px] truncate text-gray" title={r.place ?? ""}>
                <Rich text={r.place ?? "Not in a mock test"} />
              </span>
            ),
          },
        ]
      : []),
    ...(shown === "suspended"
      ? [
          {
            key: "reason",
            header: "Reason",
            cell: (r: Row) => (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <Pill tone="amber">{suspendLabel(r.suspend_reason)}</Pill>
                {r.suspend_of && <Code nowrap>{r.suspend_of}</Code>}
              </span>
            ),
          },
        ]
      : []),
    ...(shown === "bookmarked"
      ? [
          {
            key: "note",
            header: "Note",
            cell: (r: Row) => (
              <span className="block max-w-[220px] truncate text-gray">
                <Rich text={r.bookmark_note ? previewText(r.bookmark_note, 60) : "No note"} />
              </span>
            ),
          },
        ]
      : []),
    { key: "topic", header: "Topic", cell: (r) => r.topic_name },
    {
      key: "type",
      header: "Type",
      cell: (r) => <span className="whitespace-nowrap">{`${r.type.toUpperCase()} · ${r.marks}m`}</span>,
    },
    { key: "text", header: "Question", cell: (r) => <Rich text={previewText(r.stem, 90)} /> },
    {
      key: "act",
      header: "",
      align: "right",
      cell: (r) =>
        confirm === r.id ? (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <Text as="span">Delete?</Text>
            <Button size="sm" variant="danger" loading={remove.pending} onClick={() => del(r.id)}>
              Yes
            </Button>
            <Button size="sm" variant="soft" onClick={() => setConfirm(null)}>
              No
            </Button>
          </span>
        ) : (
          <span className="inline-flex gap-1.5 whitespace-nowrap">
            <Button size="sm" variant="soft" onClick={() => setEdit({ id: r.id })}>
              Edit
            </Button>
            {shown === "bookmarked" ? (
              <Button
                size="sm"
                variant="soft"
                onClick={() => {
                  setNoting({ id: r.id, note: r.bookmark_note });
                  setNoteOpen(true);
                }}
              >
                Edit note
              </Button>
            ) : r.suspend_reason !== null ? (
              <Button size="sm" variant="soft" disabled={restore.pending} onClick={() => void restore.run(r.id)}>
                Bring back
              </Button>
            ) : (
              <Button size="sm" variant="soft" onClick={() => setSuspending(r.id)}>
                Suspend
              </Button>
            )}
            <Button size="sm" variant="soft" onClick={() => setConfirm(r.id)}>
              Delete
            </Button>
          </span>
        ),
    },
  ];

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Tabs
          shape="bar"
          label="Question banks"
          value={bank}
          onChange={(b) => {
            setBank(b);
            setConfirm(null);
            reset();
          }}
          tabs={QUESTION_BANKS.map((b) => ({ value: b, label: BANK_LABEL[b], count: counts[b] }))}
        />
        <div
          key={`actions-${controlSlide.key}`}
          className={cx("ml-auto flex flex-wrap items-center gap-3", controlSlide.cls)}
        >
          {editBank && (
            <Button
              variant="soft"
              size="sm"
              icon={<IconPencil />}
              disabled={counts[bank] === 0}
              onClick={() => setBulk(true)}
            >
              Edit with JSON
            </Button>
          )}
          <Button
            variant="danger"
            size="sm"
            icon={<IconTrash />}
            disabled={inBank === 0}
            onClick={() => setEmptying(true)}
          >
            {`Empty ${BANK_LABEL[bank]}`}
          </Button>
        </div>
      </div>

      <div
        key={`filters-${controlSlide.key}`}
        className={cx("my-2 flex flex-wrap items-center gap-2", controlSlide.cls)}
      >
        <SearchField
          label="Find a question"
          className="min-w-[200px] flex-1"
          value={needle}
          onChange={(v) => {
            setNeedle(v);
            reset();
          }}
          placeholder="Find by id or text, e.g. q_3f9a"
        />
        {bank === "mock" && (
          <div className="w-[210px]">
            <Dropdown
              value={mockId}
              onChange={(v) => {
                setMockId(v);
                reset();
              }}
              options={[
                { value: "", label: "All mocks" },
                ...overview.mocks.map((m) => ({ value: m.id, label: m.name })),
              ]}
            />
          </div>
        )}
        <div className="w-[250px]">
          <Dropdown
            searchable
            value={topic}
            onChange={(v) => {
              setTopic(v);
              reset();
            }}
            options={[
              { value: "", label: "All topics" },
              ...overview.topics.map((t) => ({ value: t.id, label: t.name, group: t.subject_name })),
            ]}
          />
        </div>
        <Button variant="primary" icon={<IconPlus />} disabled={overview.topics.length === 0} onClick={addNew}>
          Add question
        </Button>
      </div>
      {overview.topics.length === 0 && (
        <Text variant="small">Add a topic first (Topics tab). Every question needs one.</Text>
      )}
      <div
        key={`table-${tableSlide.key}`}
        className={cx(tableSlide.cls, "transition-opacity duration-300", shown !== bank && "opacity-55")}
      >
        <Text variant="small" className="mb-2.5">
          {data
            ? shown === "bookmarked"
              ? `${data.matched} of ${data.total} bookmarked questions, newest bookmark first. Each is in its own bank too. Click a row to open it.`
              : `${data.matched} of ${data.total} ${BANK_LABEL[shown].toLowerCase()} questions. Every question has one id, unique across all banks, and sits in exactly one bank. Click a row to open it in a new tab.`
            : " "}
        </Text>

        {!data && <Loading size="inline" label="Loading questions…" />}
        {data && (
          <Table
            columns={columns}
            rows={data.rows}
            rowKey={(r) => r.id}
            onRowClick={(r) => {
              const href = openHref(r);
              if (href) router.push(href);
              else setEdit({ id: r.id });
            }}
            empty={
              data.total > 0
                ? "Nothing matches."
                : shown === "suspended"
                  ? "No suspended questions."
                  : shown === "bookmarked"
                    ? "No bookmarked questions. Bookmark one with the ribbon at the top right of any question."
                    : "Nothing matches."
            }
          />
        )}
        {data && pager.pages > 1 && (
          <nav aria-label="Pages of questions" className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
            <Button
              variant="soft"
              size="sm"
              icon={<IconChevronLeft />}
              disabled={pager.page === 0}
              onClick={() => setPage(pager.page - 1)}
            >
              Previous
            </Button>
            <Text as="span" variant="small">
              {`Page ${pager.page + 1} of ${pager.pages} · ${pager.first}–${pager.last} of ${data.matched}`}
            </Text>
            <Button
              variant="soft"
              size="sm"
              iconAfter={<IconChevronRight />}
              disabled={pager.page >= pager.pages - 1}
              onClick={() => setPage(pager.page + 1)}
            >
              Next
            </Button>
          </nav>
        )}
      </div>

      <ConfirmDialog
        open={emptying}
        onClose={() => setEmptying(false)}
        title={`Empty ${BANK_LABEL[bank]}?`}
        phrase={emptyPhrase(bank)}
        heading="This empties the whole bank."
        warning={
          bank === "bookmarked"
            ? `It takes the bookmark off all ${plural(counts.bookmarked, "bookmarked question")} and **deletes their notes**. The questions themselves stay in their banks.`
            : bank === "mock"
              ? `It removes **every mock test** (${overview.counts.mocks}) and all ${plural(counts.mock, "mock question")}. Practice and Programming are not touched. Your past mock results and answers stay in your stats. You can roll it back under **Settings → Data → Restore points**.`
              : `It removes all ${plural(counts[bank], `${BANK_LABEL[bank].toLowerCase()} question`)} (and takes them out of any mock and any unticked plan day). The other banks are not touched. Your past answers stay in your stats. You can roll it back under **Settings → Data → Restore points**.`
        }
        keepLabel="Keep them"
        confirmLabel={`Empty ${BANK_LABEL[bank]}`}
        pending={empty.pending}
        onConfirm={emptyIt}
      />

      {bulk && editBank && (
        <QuestionEditDialog onClose={() => setBulk(false)} bank={editBank} initial={topic ? [topic] : []} />
      )}
      {noting && (
        <BookmarkDialog
          q={noting}
          mark={{ on: true, note: noting.note }}
          open={noteOpen}
          onClose={() => setNoteOpen(false)}
          onSaved={() => {}}
        />
      )}
      {suspending && <SuspendDialog key={suspending} id={suspending} onClose={() => setSuspending(null)} />}
      {edit && (
        <QuestionEditor
          overview={overview}
          id={edit.id}
          preset={edit.id === null ? edit.preset : undefined}
          startType={edit.id === null ? edit.type : undefined}
          onClose={() => setEdit(null)}
          onSaved={(id) => {
            toast(`Saved ${id}.`, "success");
          }}
        />
      )}
    </>
  );
}

/** Slides a block in when `bank` changes: from the right when the new tab is further right, else from the left. Put
 *  `key` on the block (so it re-mounts and the animation plays) and `cls` in its className. */
function useSlide(bank: QuestionBank) {
  const [slide, setSlide] = useState<{ bank: QuestionBank; from: "right" | "left" }>({ bank, from: "right" });
  if (slide.bank !== bank)
    setSlide({ bank, from: QUESTION_BANKS.indexOf(bank) > QUESTION_BANKS.indexOf(slide.bank) ? "right" : "left" });
  return {
    key: slide.bank,
    cls: slide.from === "right" ? "motion-safe:animate-bank-from-right" : "motion-safe:animate-bank-from-left",
  };
}
