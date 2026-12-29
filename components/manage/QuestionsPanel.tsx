"use client";
// Question pack → Questions: five bank tiles with counts (Practice, Programming, Mock tests, Suspended, Bookmarked),
// search and topic/mock filters, Edit with JSON / Empty / Add question actions, a 2-column grid of question cards,
// and pagination. All existing dialogs and mutations stay unchanged.

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { PackQuestionCard, subjectEdgeClass, type QuestionRowItem } from "@/components/manage/PackQuestionCard";
import { QuestionEditDialog } from "@/components/manage/QuestionEditDialog";
import { QuestionEditor } from "@/components/manage/QuestionEditor";
import { SuspendDialog, useRestoreQuestion } from "@/components/manage/SuspendDialog";
import { BookmarkDialog } from "@/components/question/Bookmark";
import { SuspendBarsIcon } from "@/components/manage/TypeIcon";
import { IconBookmark, IconClock, IconCode, IconHelp } from "@/components/icons";
import { Button, ConfirmDialog, Dropdown, Loading, Text, TextField, useToast } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { useUndoChange } from "@/components/utils/useUndoChange";
import { useMutation, useQuery } from "@/lib/db/client";
import type { ResultOf } from "@/lib/db/queries";
import { BANK_LABEL, MANAGE_PAGE, QUESTION_BANKS, emptyPhrase, pageOf, type QuestionBank } from "@/lib/manage";
import { EDIT_BANKS, type EditBank } from "@/lib/questionEdit";
import type { QuestionType } from "@/types/tables";

export type Overview = ResultOf<"manage.overview">;

/** Which question the editor is open on: an id, a new one (starting in a bank), or none. */
type Editing =
  | { id: string }
  | { id: null; preset?: { mockId: string; sectionId: string | null }; type?: QuestionType }
  | null;

const TILE_LABEL: Record<QuestionBank, string> = {
  practice: "Practice",
  programming: "Programming",
  mock: "Mock tests",
  suspended: "Suspended",
  bookmarked: "Bookmarked",
};

const TILE_ICON: Record<QuestionBank, ReactNode> = {
  practice: <IconHelp className="size-5" />,
  programming: <IconCode className="size-5" />,
  mock: <IconClock className="size-5" />,
  suspended: <SuspendBarsIcon className="size-5" />,
  bookmarked: <IconBookmark className="size-5" />,
};

const openHref = (r: QuestionRowItem) =>
  r.pool === "mock"
    ? null
    : r.type === "code"
      ? `/practice/code?id=${encodeURIComponent(r.id)}`
      : `/practice/session?q=${encodeURIComponent(r.id)}`;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function QuestionsPanel({ overview }: { overview: Overview }) {
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const focusId = params.get("q");
  const [bank, setBank] = useState<QuestionBank>("practice");
  const [needle, setNeedle] = useState(focusId ?? "");
  const [mockId, setMockId] = useState("");
  const [topic, setTopic] = useState(params.get("topic") ?? ""); // the shelf's See all opens one topic
  const [page, setPage] = useState(0);
  const [edit, setEdit] = useState<Editing>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [emptying, setEmptying] = useState(false);
  const [bulk, setBulk] = useState(false);
  const [noting, setNoting] = useState<{ id: string; note: string | null } | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [suspending, setSuspending] = useState<string | null>(null);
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

  const shown: QuestionBank = dataFor?.bank ?? bank;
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
  const subjectIndex = new Map(overview.subjects.map((s, i) => [s.name, i]));

  useEffect(() => {
    if (focusId) setEdit({ id: focusId });
  }, [focusId]);

  useEffect(() => {
    if (data && page > 0 && page !== pager.page) setPage(pager.page);
  }, [data, page, pager.page]);

  const reset = () => setPage(0);

  const del = async (id: string) => {
    const r = await remove.run({ id });
    setConfirm(null);
    if (r) toast(r.retired ? `Deleted ${id}. Your past answers to it are kept in your stats.` : `Deleted ${id}.`);
  };

  const addNew = () => {
    if (bank === "programming") return setEdit({ id: null, type: "code" });
    const m = bank === "mock" ? (overview.mocks.find((x) => x.id === mockId) ?? overview.mocks[0]) : undefined;
    setEdit({ id: null, preset: m ? { mockId: m.id, sectionId: m.sections[0]?.id ?? null } : undefined });
  };

  const emptyIt = async () => {
    const r = await empty.run({ bank });
    if (!r) return false;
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

  return (
    <div className="grid gap-4">
      <div
        role="tablist"
        aria-label="Question banks"
        className="grid grid-cols-2 gap-2.5 max-[900px]:gap-2 min-[760px]:grid-cols-3 min-[1060px]:grid-cols-5"
      >
        {QUESTION_BANKS.map((b) => {
          const on = bank === b;
          return (
            <button
              key={b}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => {
                setBank(b);
                setConfirm(null);
                reset();
              }}
              className={cx(
                "flex min-h-[64px] cursor-pointer items-center gap-3 rounded-[13px] border-2 px-[13px] py-2.5 text-left leading-tight transition-colors duration-150 focus-visible:outline-none max-[900px]:gap-2 max-[900px]:p-2 max-[420px]:gap-1.5 max-[420px]:px-1.5",
                on
                  ? "border-[color-mix(in_srgb,#1f566f_60%,#fff)] bg-[#1f566f] text-[#fff8ea]"
                  : "border-line bg-sheet-2 text-ink hover:border-gray focus-visible:border-gray",
              )}
            >
              <span
                className={cx(
                  "grid size-[42px] shrink-0 place-items-center rounded-[11px] max-[900px]:size-9 max-[420px]:size-8",
                  on ? "bg-[#fff8ea] text-[#1f566f]" : "bg-line text-ink",
                )}
              >
                {TILE_ICON[b]}
              </span>
              <span className="min-w-0">
                <span
                  className={cx(
                    "block truncate font-body text-base font-semibold leading-tight",
                    on ? "text-[#fff8ea]" : "text-ink",
                  )}
                >
                  {TILE_LABEL[b]}
                </span>
                <span className={cx("block truncate text-sm leading-tight", on ? "text-[#fff8eadd]" : "text-gray")}>
                  {plural(counts[b], "question")}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-[9px]">
        <TextField
          aria-label="Find a question"
          className="min-w-[200px] flex-[1_1_230px]"
          value={needle}
          onChange={(e) => {
            setNeedle(e.target.value);
            reset();
          }}
          placeholder="Find by ID or text"
        />
        {bank === "mock" && (
          <div className="w-[200px] max-[520px]:w-full">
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
        <div className="w-[220px] max-[520px]:w-full">
          <Dropdown
            searchable
            value={topic}
            onChange={(v) => {
              setTopic(v);
              reset();
            }}
            options={[
              { value: "", label: "Every topic" },
              ...overview.topics.map((t) => ({ value: t.id, label: t.name, group: t.subject_name })),
            ]}
          />
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {editBank && (
            <Button variant="soft" size="sm" disabled={counts[bank] === 0} onClick={() => setBulk(true)}>
              Edit with JSON
            </Button>
          )}
          <Button variant="soft" size="sm" disabled={inBank === 0} onClick={() => setEmptying(true)}>
            {`Empty ${TILE_LABEL[bank].toLowerCase()}`}
          </Button>
          <Button variant="primary" size="sm" disabled={overview.topics.length === 0} onClick={addNew}>
            Add question
          </Button>
        </div>
      </div>

      {overview.topics.length === 0 && (
        <Text className="text-on-sky-2!">Add a topic first (Topics tab). Every question needs one.</Text>
      )}

      <div className={cx("grid gap-3 transition-opacity duration-200", shown !== bank && "opacity-60")}>
        {!data && <Loading size="inline" label="Loading questions…" />}
        {data && data.rows.length === 0 && (
          <div className="rounded-[12px] bg-sheet p-6 text-center text-gray">
            <Text variant="muted">
              {data.total > 0
                ? "No question matches."
                : shown === "suspended"
                  ? "No suspended questions."
                  : shown === "bookmarked"
                    ? "No bookmarked questions. Bookmark one with the ribbon at the top right of any question."
                    : "No question matches."}
            </Text>
          </div>
        )}
        {data && data.rows.length > 0 && (
          <div className="grid grid-cols-1 gap-[14px] min-[900px]:grid-cols-2">
            {data.rows.map((row) => (
              <PackQuestionCard
                key={row.id}
                row={row}
                bank={shown}
                edgeClass={subjectEdgeClass(subjectIndex.get(row.subject_name) ?? 0)}
                confirming={confirm === row.id}
                removing={remove.pending}
                restoring={restore.pending}
                onOpen={() => {
                  const href = openHref(row);
                  if (href) router.push(href);
                  else setEdit({ id: row.id });
                }}
                onEdit={() => setEdit({ id: row.id })}
                onNote={() => {
                  setNoting({ id: row.id, note: row.bookmark_note });
                  setNoteOpen(true);
                }}
                onSuspend={() => setSuspending(row.id)}
                onRestore={() => void restore.run(row.id)}
                onAskDelete={() => setConfirm(row.id)}
                onCancelDelete={() => setConfirm(null)}
                onConfirmDelete={() => void del(row.id)}
              />
            ))}
          </div>
        )}

        {data && pager.pages > 1 && (
          <nav aria-label="Pages of questions" className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <Button variant="soft" size="sm" disabled={pager.page === 0} onClick={() => setPage(pager.page - 1)}>
              Previous
            </Button>
            <Text as="span" className="text-base text-on-sky!">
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
    </div>
  );
}
