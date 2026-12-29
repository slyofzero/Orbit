"use client";
// The Practice shelf screen: pinned mock notes on a cord in the sky, the four things standing on the rooftop wall's
// top edge (Mock tests, Programming, Bookmarks, Question pack), and the bookshelf of subjects. Clicking a book opens
// its spread with topics on the left and the chosen topic's progress, practice picker, rating and actions on the right.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { OpenBook, Shelf } from "@/components/books";
import { ShelfMockLine } from "@/components/practice/ShelfMockLine";
import { TopicBookLeft, TopicBookRight } from "@/components/practice/TopicBookContent";
import { AddQuestionDialog, EditTopicJsonDialog } from "@/components/practice/TopicBookDialogs";
import { Plant, Prop, WallThings, type WallThingItem } from "@/components/rooftop";
import { Loading } from "@/components/ui";
import { bookLook } from "@/lib/books";
import { cx } from "@/components/utils/cx";
import { useQuery } from "@/lib/db/client";
import { planToday } from "@/lib/dates";
import { groupBySubject, ratingOf, type StatusFilter } from "@/lib/practice";

const WALL_ITEMS: WallThingItem[] = [
  { kind: "mocks", label: "Mock tests", href: "/practice/mocks" },
  { kind: "code", label: "Programming", href: "/practice/programming" },
  { kind: "bookmarks", label: "Bookmarks", href: "/practice/bookmarks" },
  { kind: "pack", label: "Question pack", href: "/practice/pack" },
];

function replaceParams(pathname: string, params: URLSearchParams) {
  const q = params.toString();
  window.history.replaceState(null, "", q ? `${pathname}?${q}` : pathname);
}

export function PracticeShelf() {
  const today = useMemo(() => planToday(), []);
  const { data } = useQuery("practice.topics", { today });
  const sp = useSearchParams();
  const pathname = usePathname();

  const [openSubjectId, setOpenSubjectId] = useState<string | null>(null);
  const [isBookOpen, setIsBookOpen] = useState(false);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [side, setSide] = useState<"left" | "right">("left");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [addingQuestion, setAddingQuestion] = useState(false);
  const [editingJsonTopic, setEditingJsonTopic] = useState<string | null>(null);
  const spineRefs = useRef<Map<string, HTMLElement>>(new Map());

  const groups = useMemo(() => groupBySubject(data?.topics ?? []), [data]);

  const urlSubject = sp.get("subject");
  const urlTopic = sp.get("topic");

  // Sync open book state from URL (?subject=<id>&topic=<id>) so links open the book directly.
  useEffect(() => {
    if (!groups.length) return;
    if (urlSubject) {
      const group = groups.find((g) => g.id === urlSubject);
      if (!group) return;
      const fallback = group.topics.find((t) => ratingOf(t.rating) !== "know") ?? group.topics[0] ?? null;
      const topicMatch = urlTopic ? group.topics.find((t) => t.id === urlTopic) : null;
      setOpenSubjectId(group.id);
      setSelectedTopicId(topicMatch?.id ?? fallback?.id ?? null);
      setSide(topicMatch ? "right" : "left");
      setIsBookOpen(true);
    } else if (isBookOpen) {
      setIsBookOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSubject, urlTopic, groups.length]);

  const handleOpenBook = useCallback(
    (subjectId: string, spine: HTMLElement) => {
      spineRefs.current.set(subjectId, spine);
      const group = groups.find((g) => g.id === subjectId);
      if (!group) return;
      const firstTopic = group.topics.find((t) => ratingOf(t.rating) !== "know") ?? group.topics[0] ?? null;
      setOpenSubjectId(subjectId);
      setSelectedTopicId(firstTopic?.id ?? null);
      setSearch("");
      setStatus("all");
      setSide("left");
      setIsBookOpen(true);
      const next = new URLSearchParams(sp.toString());
      next.set("subject", subjectId);
      if (firstTopic) next.set("topic", firstTopic.id);
      else next.delete("topic");
      replaceParams(pathname, next);
    },
    [groups, pathname, sp],
  );

  const handleCloseBook = useCallback(() => {
    setIsBookOpen(false);
    const next = new URLSearchParams(sp.toString());
    next.delete("subject");
    next.delete("topic");
    replaceParams(pathname, next);
  }, [pathname, sp]);

  const handleSelectTopic = useCallback(
    (topicId: string) => {
      if (!openSubjectId) return;
      const group = groups.find((g) => g.id === openSubjectId);
      if (!group) return;
      const prevIdx = group.topics.findIndex((t) => t.id === selectedTopicId);
      const nextIdx = group.topics.findIndex((t) => t.id === topicId);
      setDirection(nextIdx >= prevIdx ? "forward" : "back");
      setSelectedTopicId(topicId);
      setSide("right");
      const next = new URLSearchParams(sp.toString());
      next.set("subject", openSubjectId);
      next.set("topic", topicId);
      replaceParams(pathname, next);
    },
    [groups, openSubjectId, pathname, selectedTopicId, sp],
  );

  if (!data) return <Loading label="Loading subjects…" />;

  const shelfBooks = groups.map((g) => ({ id: g.id, name: g.name }));
  const openGroupIndex = openSubjectId ? groups.findIndex((g) => g.id === openSubjectId) : -1;
  const openGroup = openGroupIndex >= 0 ? groups[openGroupIndex] : null;
  const selectedTopicIndex = openGroup ? openGroup.topics.findIndex((t) => t.id === selectedTopicId) : -1;
  const selectedTopic = openGroup && selectedTopicIndex >= 0 ? openGroup.topics[selectedTopicIndex] : null;
  const look = bookLook(Math.max(0, openGroupIndex));

  return (
    <>
      <div
        className={cx(
          "relative flex min-h-[max(500px,calc(100dvh-124px-env(safe-area-inset-bottom,0px)))] w-full flex-col justify-between overflow-x-clip px-[clamp(16px,6vw,96px)] pt-[50px] pb-1.5 max-[899px]:pb-0",
          "transition-opacity duration-400 motion-reduce:transition-none",
          isBookOpen && "opacity-25",
        )}
      >
        <ShelfMockLine />

        {/* standing on the top edge of the rooftop's wall (46% down the window, 44% on phones: lib/rooftopPlaces.ts) */}
        <div className="absolute inset-x-1 bottom-[calc(54dvh-100px)] max-[899px]:top-[calc(44dvh-94px)] max-[899px]:bottom-auto">
          <WallThings items={WALL_ITEMS} />
        </div>

        <Shelf
          label="Subjects"
          books={shelfBooks}
          openId={openSubjectId}
          onOpen={handleOpenBook}
          end={
            <Prop viewBox="-30 -90 60 95" className="h-[92px] w-auto max-[899px]:hidden">
              <Plant kind={6} growth={0.85} />
            </Prop>
          }
        />
      </div>

      {openGroup && (
        <OpenBook
          open={isBookOpen}
          label={openGroup.name}
          colour={look.colour}
          from={spineRefs.current.get(openGroup.id) ?? null}
          side={side}
          onClose={handleCloseBook}
          onClosed={() => setOpenSubjectId(null)}
          left={
            <TopicBookLeft
              subjectName={openGroup.name}
              topics={openGroup.topics}
              selectedTopicId={selectedTopicId}
              facets={data.facets}
              search={search}
              onSearch={setSearch}
              status={status}
              onStatus={setStatus}
              filtering={false}
              picked={[]}
              onSelectTopic={handleSelectTopic}
            />
          }
          right={
            <TopicBookRight
              topic={selectedTopic}
              topicIndex={Math.max(0, selectedTopicIndex)}
              topicCount={openGroup.topics.length}
              direction={direction}
              facets={data.facets}
              tags={data.tags}
              onBackToTopics={() => setSide("left")}
              onAddQuestion={() => setAddingQuestion(true)}
              onEditJson={(topicId) => setEditingJsonTopic(topicId)}
            />
          }
        />
      )}

      {addingQuestion && <AddQuestionDialog onClose={() => setAddingQuestion(false)} />}
      {editingJsonTopic && <EditTopicJsonDialog topicId={editingJsonTopic} onClose={() => setEditingJsonTopic(null)} />}
    </>
  );
}
