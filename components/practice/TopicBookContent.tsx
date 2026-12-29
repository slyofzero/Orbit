"use client";
// Left and right pages inside the Practice shelf's OpenBook: subject topics list, topic progress, practice picker,
// rating selector, and links to add, bulk-edit, or browse the topic's questions.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { BookPage, PageTurner, RatingDot, TopicLine } from "@/components/books";
import { IconCode, IconList, IconPlus } from "@/components/icons";
import { Button, Heading, Link, Text, TextField, useToast } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { txt } from "@/components/utils/txt";
import { useMutation } from "@/lib/db/client";
import {
  STATUS_FILTERS,
  STATUS_LABEL,
  countMatching,
  makeMatcher,
  ratingOf,
  topicMatches,
  type FacetRow,
  type PickMode as PracticeMode,
  type PracticeTopic,
  type StatusFilter,
} from "@/lib/practice";
import type { Difficulty, TopicRating } from "@/types/tables";

const RATING_WORDS: Record<TopicRating, string> = {
  know: "Know it",
  shaky: "Shaky",
  no_idea: "Not yet",
};

const RATING_ORDER: readonly TopicRating[] = ["know", "shaky", "no_idea"];
const DIFFICULTIES: readonly { value: Difficulty; label: string }[] = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];
const TOPICS_PER_PAGE = 9;
const STATUS_TAB_LABEL: Record<StatusFilter, string> = { all: "All", ...STATUS_LABEL };

function sessionHref(topicId: string, opts?: { mode: PracticeMode; count?: number; picked?: string[] }) {
  const params = new URLSearchParams({ topic: topicId });
  if (opts && opts.mode !== "all") params.set("mode", opts.mode);
  if (opts?.mode === "custom" && opts.count) params.set("count", String(opts.count));
  if (opts?.mode === "custom" && opts.picked && opts.picked.length > 0) {
    params.set("filter", opts.picked.join(","));
  }
  return `/practice/session?${params.toString()}`;
}

export function TopicBookLeft({
  subjectName,
  topics,
  selectedTopicId,
  facets,
  search,
  onSearch,
  status,
  onStatus,
  filtering,
  picked,
  onSelectTopic,
}: {
  subjectName: string;
  topics: PracticeTopic[];
  selectedTopicId: string | null;
  facets: FacetRow[];
  search: string;
  onSearch: (v: string) => void;
  status: StatusFilter;
  onStatus: (v: StatusFilter) => void;
  filtering: boolean;
  picked: string[];
  onSelectTopic: (topicId: string) => void;
}) {
  const [page, setPage] = useState(1);
  // as many topics as this page of the book has room for, then turn over for the rest
  const listRef = useRef<HTMLDivElement>(null);
  const [perPage, setPerPage] = useState(TOPICS_PER_PAGE);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const fit = () => setPerPage(Math.max(4, Math.floor(list.clientHeight / 46)));
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(list);
    return () => watch.disconnect();
  }, []);
  const matches = useMemo(() => makeMatcher(picked), [picked]);

  const filtered = useMemo(
    () =>
      topics.filter((t) => topicMatches(t, status, search) && (!filtering || countMatching(facets, matches, t.id) > 0)),
    [topics, status, search, filtering, facets, matches],
  );

  const pageCount = Math.max(1, Math.ceil(filtered.length / perPage));

  useEffect(() => {
    setPage(1);
  }, [search, status, filtering, subjectName]);

  useEffect(() => {
    if (!selectedTopicId) return;
    const idx = filtered.findIndex((t) => t.id === selectedTopicId);
    if (idx >= 0) {
      setPage(Math.floor(idx / perPage) + 1);
    }
  }, [selectedTopicId, filtered, perPage]);

  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice((safePage - 1) * perPage, safePage * perPage);

  const totalQs = topics.reduce((sum, t) => sum + t.total, 0);
  const doneQs = topics.reduce((sum, t) => sum + t.tried, 0);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Heading level={2} className="text-center text-[28px]! leading-[1.12]!">
        {subjectName}
      </Heading>
      <Text variant="muted" className="mt-1 text-center text-base!">
        {`${topics.length} ${topics.length === 1 ? "topic" : "topics"}, ${doneQs} of ${totalQs} questions done`}
      </Text>

      <input
        type="search"
        aria-label="Find a topic"
        placeholder="Find a topic"
        autoComplete="off"
        value={search}
        onChange={(event) => onSearch(event.target.value)}
        className="mt-2.5 mb-2 min-h-11 w-full flex-none border-b-[1.5px] border-line bg-transparent px-0.5 font-body text-base text-ink outline-none placeholder:text-gray focus-visible:border-accent"
      />

      {topics.length > TOPICS_PER_PAGE && (
        <div className="mb-1 flex flex-none flex-wrap gap-x-5" role="group" aria-label="Filter by rating">
          {STATUS_FILTERS.map((s) => (
            <PenChoice key={s} on={status === s} onClick={() => onStatus(s)}>
              {STATUS_TAB_LABEL[s]}
            </PenChoice>
          ))}
        </div>
      )}

      <div ref={listRef} className="flex min-h-[120px] flex-1 flex-col overflow-hidden">
        {visible.length === 0 ? (
          <Text variant="muted" className="py-6 text-center text-sm">
            No topic matches that.
          </Text>
        ) : (
          visible.map((t) => {
            const rating = ratingOf(t.rating);
            const count = filtering
              ? `${countMatching(facets, matches, t.id)} q`
              : t.total > 0
                ? `${t.tried} of ${t.total}`
                : "Suspended";
            return (
              <TopicLine
                key={t.id}
                rating={rating}
                ratingLabel={RATING_WORDS[rating]}
                name={t.name}
                count={count}
                current={t.id === selectedTopicId}
                dimmed={t.total === 0}
                onClick={() => onSelectTopic(t.id)}
              />
            );
          })
        )}
      </div>

      <PageTurner
        page={safePage}
        total={pageCount}
        onPrev={() => setPage((p) => Math.max(1, p - 1))}
        onNext={() => setPage((p) => Math.min(pageCount, p + 1))}
      />
    </div>
  );
}

export function TopicBookRight({
  topic,
  topicIndex,
  topicCount,
  direction,
  facets,
  tags,
  onBackToTopics,
  onAddQuestion,
  onEditJson,
}: {
  topic: PracticeTopic | null;
  topicIndex: number;
  topicCount: number;
  direction: "forward" | "back";
  facets: FacetRow[];
  tags: { id: string; name: string }[];
  onBackToTopics: () => void;
  onAddQuestion: () => void;
  onEditJson: (topicId: string) => void;
}) {
  const toast = useToast();
  const rateTopic = useMutation("manage.rateTopic");
  const [mode, setMode] = useState<PracticeMode>("new");
  const [customCount, setCustomCount] = useState("10");
  const [customPicked, setCustomPicked] = useState<string[]>([]);

  useEffect(() => {
    setMode("new");
    setCustomPicked([]);
  }, [topic?.id]);

  const topicFacets = useMemo(() => (topic ? facets.filter((f) => f.topic_id === topic.id) : []), [facets, topic]);
  const availableTags = useMemo(() => {
    const ids = new Set<string>();
    for (const f of topicFacets) for (const id of f.tags) ids.add(id);
    return tags.filter((t) => ids.has(t.id));
  }, [topicFacets, tags]);

  if (!topic) {
    return (
      <div className="flex h-full flex-col justify-center gap-3 p-4 text-center">
        <Heading level={2} className="text-xl">
          Pick a topic
        </Heading>
        <Text variant="muted" className="text-sm">
          Choose a topic on the left page to see your progress and start practising.
        </Text>
      </div>
    );
  }

  const wrongCount = Math.max(0, topic.tried - topic.correct);
  const newCount = Math.max(0, topic.total - topic.tried);
  const rightPct = topic.total > 0 ? (topic.correct / topic.total) * 100 : 0;
  const wrongPct = topic.total > 0 ? (wrongCount / topic.total) * 100 : 0;

  const activeMode: PracticeMode =
    mode === "new" && newCount === 0
      ? wrongCount > 0
        ? "wrong"
        : "all"
      : mode === "wrong" && wrongCount === 0
        ? newCount > 0
          ? "new"
          : "all"
        : mode;

  const customMatcher = makeMatcher(customPicked);
  const customMatched = customPicked.length > 0 ? countMatching(topicFacets, customMatcher, topic.id) : topic.total;
  const parsedCount = Math.max(1, Math.min(Math.max(1, customMatched), Math.floor(Number(customCount) || 1)));

  const startCount =
    activeMode === "new"
      ? newCount
      : activeMode === "wrong"
        ? wrongCount
        : activeMode === "custom"
          ? Math.min(parsedCount, customMatched)
          : topic.total;

  const currentRating = ratingOf(topic.rating);

  const toggleCustom = (value: string) => {
    setCustomPicked((prev) => (prev.includes(value) ? prev.filter((x) => x !== value) : [...prev, value]));
  };

  const handleRate = async (rating: TopicRating) => {
    const ok = await rateTopic.run({ id: topic.id, rating });
    if (ok) toast(`Marked ${topic.name} as ${RATING_WORDS[rating]}.`, "success");
  };

  const modeChoices: { key: PracticeMode; label: string; count?: number; disabled?: boolean }[] = [
    { key: "new", label: `New, ${newCount}`, count: newCount, disabled: newCount === 0 },
    { key: "wrong", label: `Got wrong, ${wrongCount}`, count: wrongCount, disabled: wrongCount === 0 },
    { key: "all", label: `All, ${topic.total}`, count: topic.total, disabled: topic.total === 0 },
    ...(topic.total > 1 ? [{ key: "custom" as const, label: "Custom" }] : []),
  ];

  const practiceLabel = startCount === 1 ? "Practise 1 question" : `Practise ${startCount} questions`;

  return (
    <BookPage pageKey={topic.id} direction={direction}>
      <div className="flex h-full flex-col">
        <div className="min-[900px]:hidden">
          <Button
            variant="ghost"
            size="sm"
            onClick={onBackToTopics}
            className="min-h-11! px-0! text-base! font-semibold! text-accent!"
          >
            All topics
          </Button>
        </div>

        <div>
          <Text variant="muted" className="text-sm">
            {`Topic ${topicIndex + 1} of ${topicCount}`}
          </Text>
          <Heading level={2} className="pr-24 text-[28px]! leading-[1.12]!">
            {topic.name}
          </Heading>
        </div>

        {topic.total > 0 ? (
          <>
            <div>
              <div
                role="img"
                aria-label={`${topic.correct} right, ${wrongCount} wrong, ${newCount} still to do`}
                className="mt-3 mb-1.5 flex h-3 w-full overflow-hidden rounded-[2px] border-[1.5px] border-gray bg-[repeating-linear-gradient(115deg,color-mix(in_srgb,var(--gray)_45%,transparent)_0_1.5px,transparent_1.5px_6px)]"
              >
                {rightPct > 0 && <div className="h-full bg-book-leaf" style={{ width: `${rightPct}%` }} />}
                {wrongPct > 0 && <div className="h-full bg-book-red" style={{ width: `${wrongPct}%` }} />}
              </div>
              <Text className="text-base! text-gray!">
                {topic.tried > 0
                  ? `${topic.correct} right, ${wrongCount} wrong, ${newCount} still to do`
                  : `${topic.total} ${topic.total === 1 ? "question" : "questions"}, none done yet`}
              </Text>
            </div>

            <div>
              <BookHeading>Practise</BookHeading>
              <div className="flex flex-wrap gap-x-5 gap-y-0.5" role="radiogroup" aria-label="What to practise">
                {modeChoices.map((choice) => (
                  <PenChoice
                    key={choice.key}
                    radio
                    on={activeMode === choice.key}
                    disabled={choice.disabled}
                    onClick={() => setMode(choice.key)}
                  >
                    {choice.label}
                  </PenChoice>
                ))}
              </div>

              {activeMode === "custom" && (
                <div className="grid gap-2.5 rounded-[8px] border border-book-line/80 bg-sheet-2/60 p-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <TextField
                      label="How many?"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={Math.max(1, customMatched)}
                      value={customCount}
                      onChange={(e) => setCustomCount(e.target.value)}
                      className="w-[100px]"
                    />
                    <Text variant="muted" className="text-sm">
                      {`of ${customMatched}. New ones come first, then ones you got wrong.`}
                    </Text>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5" aria-label="Difficulty filter">
                    {DIFFICULTIES.map((d) => {
                      const val = `difficulty:${d.value}`;
                      const on = customPicked.includes(val);
                      return (
                        <button
                          key={val}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggleCustom(val)}
                          className={cx(
                            "min-h-[34px] cursor-pointer rounded-[6px] border px-2.5 text-sm font-medium transition-colors focus-visible:outline-none",
                            on
                              ? "border-book-leaf bg-book-leaf/20 text-book-leaf"
                              : "border-book-line bg-sheet text-ink hover:bg-sheet-2",
                          )}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                    {availableTags.slice(0, 8).map((tag) => {
                      const val = `tag:${tag.id}`;
                      const on = customPicked.includes(val);
                      return (
                        <button
                          key={val}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggleCustom(val)}
                          className={cx(
                            "min-h-[34px] cursor-pointer rounded-[6px] border px-2.5 text-sm font-medium transition-colors focus-visible:outline-none",
                            on
                              ? "border-book-leaf bg-book-leaf/20 text-book-leaf"
                              : "border-book-line bg-sheet text-ink hover:bg-sheet-2",
                          )}
                        >
                          {txt(tag.name)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="mt-2.5">
                <Button
                  variant="ghost"
                  className="h-auto! min-h-11! rounded-[4px]! border-[2.5px]! border-accent! bg-transparent! px-[22px]! py-2! font-display! text-xl! leading-[1.3]! font-semibold! text-accent! shadow-[inset_0_0_0_3px_var(--sheet),inset_0_0_0_4px_var(--accent)]! hover:bg-accent! hover:text-on-accent! focus-visible:bg-accent! focus-visible:text-on-accent!"
                  disabled={startCount === 0}
                  href={
                    startCount > 0
                      ? sessionHref(topic.id, {
                          mode: activeMode,
                          count: activeMode === "custom" ? parsedCount : undefined,
                          picked: activeMode === "custom" ? customPicked : undefined,
                        })
                      : undefined
                  }
                >
                  {practiceLabel}
                </Button>
              </div>
            </div>
          </>
        ) : (
          <div className="grid gap-3 rounded-[8px] border border-book-line/80 bg-sheet-2/60 p-4">
            <Text variant="muted" className="text-sm">
              Nothing is written here yet. Add a question yourself, or load a question pack.
            </Text>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" onClick={onAddQuestion}>
                Add a question
              </Button>
              <Button variant="secondary" size="sm" href="/practice/pack?tab=upload">
                Load a pack
              </Button>
            </div>
          </div>
        )}

        <div>
          <BookHeading>How well do you know it?</BookHeading>
          <div className="flex flex-wrap gap-x-5 gap-y-0.5" role="group" aria-label="How well do you know it?">
            {RATING_ORDER.map((rating) => (
              <PenChoice
                key={rating}
                on={currentRating === rating}
                disabled={rateTopic.pending}
                onClick={() => void handleRate(rating)}
              >
                <RatingDot rating={rating} label={RATING_WORDS[rating]} />
                {RATING_WORDS[rating]}
              </PenChoice>
            ))}
          </div>
        </div>

        {topic.total > 0 && (
          <div>
            <BookHeading>Its questions</BookHeading>
            <div className="mt-1 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={onAddQuestion}
                className={TOOL}
                style={{ "--k": "var(--leaf-dark)" } as CSSProperties}
              >
                <span className={TOOL_ICON}>
                  <IconPlus className="size-5" />
                </span>
                <span>Add a question</span>
              </button>
              <button
                type="button"
                onClick={() => onEditJson(topic.id)}
                className={TOOL}
                style={{ "--k": "var(--indigo)" } as CSSProperties}
              >
                <span className={TOOL_ICON}>
                  <IconCode className="size-5" />
                </span>
                <span>Edit with JSON</span>
              </button>
              <span className="contents" style={{ "--k": "var(--pond)" } as CSSProperties}>
                <Link
                  href={`/practice/pack?tab=questions&topic=${encodeURIComponent(topic.id)}`}
                  className={cx(TOOL, "text-ink! no-underline!")}
                >
                  <span className={TOOL_ICON}>
                    <IconList className="size-5" />
                  </span>
                  <span>{txt(`See all ${topic.total}`)}</span>
                </Link>
              </span>
            </div>
          </div>
        )}
      </div>
    </BookPage>
  );
}

const TOOL =
  "grid min-h-[84px] cursor-pointer content-center justify-items-center gap-1.5 rounded-[12px] border-[1.5px] border-[color-mix(in_srgb,var(--k)_60%,transparent)] bg-[color-mix(in_srgb,var(--k)_15%,transparent)] px-1 py-2 text-center text-base leading-[1.2] font-semibold text-ink transition-[translate,background-color] duration-150 hover:-translate-y-0.5 hover:bg-[color-mix(in_srgb,var(--k)_28%,transparent)] focus-visible:-translate-y-0.5 focus-visible:bg-[color-mix(in_srgb,var(--k)_28%,transparent)] focus-visible:outline-none";
const TOOL_ICON = "grid size-[34px] place-items-center rounded-[9px] bg-(--k) text-[#fff8ea]";

function BookHeading({ children }: { children: string }) {
  return (
    <Heading level={3} className="mt-[11px] mb-[5px] text-base! leading-[1.12]!">
      {children}
    </Heading>
  );
}

/** A choice written on the page: the picked one is underlined with a marker pen. `radio` draws its little circle. */
function PenChoice({
  on,
  radio = false,
  disabled,
  onClick,
  children,
}: {
  on: boolean;
  radio?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role={radio ? "radio" : undefined}
      aria-checked={radio ? on : undefined}
      aria-pressed={radio ? undefined : on}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        "inline-flex min-h-11 cursor-pointer items-center gap-2 px-0.5 py-1 text-base underline-offset-[5px] hover:underline focus-visible:underline focus-visible:outline-none disabled:cursor-default disabled:no-underline disabled:opacity-45",
        on
          ? "bg-[linear-gradient(transparent_58%,color-mix(in_srgb,var(--amber)_55%,transparent)_58%_80%,transparent_80%)] font-semibold text-accent"
          : "font-medium text-ink",
      )}
    >
      {radio && (
        <span
          aria-hidden="true"
          className={cx(
            "size-[13px] flex-none rounded-full border-[1.8px]",
            on ? "border-accent bg-[radial-gradient(var(--accent)_0_3.8px,transparent_4.4px)]" : "border-ink",
          )}
        />
      )}
      {typeof children === "string" ? txt(children) : children}
    </button>
  );
}
