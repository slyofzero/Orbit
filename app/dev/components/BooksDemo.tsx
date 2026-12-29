"use client";
import { useMemo, useState } from "react";
import {
  BookPage,
  OpenBook,
  PageTurner,
  RatingDot,
  Shelf,
  TopicLine,
  type Rating,
  type ShelfBook,
} from "@/components/books";
import { Button, Code, Heading, ProgressBar, Text } from "@/components/ui";
import { bookLook } from "@/lib/books";

const SEVEN_BOOKS: ShelfBook[] = [
  { id: "b1", name: "Linear Algebra" },
  { id: "b2", name: "Probability and Statistics" },
  { id: "b3", name: "Calculus" },
  { id: "b4", name: "Algorithms" },
  { id: "b5", name: "Data Structures" },
  { id: "b6", name: "Databases" },
  { id: "b7", name: "Machine Learning" },
];

const TWENTY_THREE_BOOKS: ShelfBook[] = Array.from({ length: 23 }, (_, i) => ({
  id: `m-${i + 1}`,
  name: SEVEN_BOOKS[i % SEVEN_BOOKS.length].name + ` ${Math.floor(i / SEVEN_BOOKS.length) + 1}`,
}));

// ids of their own, so only the pressed shelf shows a gap
const PHONE_BOOKS: ShelfBook[] = SEVEN_BOOKS.map((b) => ({ ...b, id: `p-${b.id}` }));

type SampleTopic = {
  id: string;
  name: string;
  rating: Rating;
  ratingLabel: string;
  done: number;
  total: number;
};

const SAMPLE_TOPICS: SampleTopic[] = [
  { id: "t1", name: "Vectors & Norms $\\|x\\|$", rating: "know", ratingLabel: "Know it", done: 18, total: 18 },
  { id: "t2", name: "Matrix Rank", rating: "know", ratingLabel: "Know it", done: 14, total: 16 },
  {
    id: "t3",
    name: "Eigenvalues and Eigenvectors of Symmetric Matrices",
    rating: "shaky",
    ratingLabel: "Shaky",
    done: 9,
    total: 24,
  },
  { id: "t4", name: "Determinants", rating: "know", ratingLabel: "Know it", done: 12, total: 12 },
  { id: "t5", name: "Singular Value Decomposition", rating: "no_idea", ratingLabel: "Not yet", done: 2, total: 20 },
  { id: "t6", name: "Orthogonal Projections", rating: "shaky", ratingLabel: "Shaky", done: 5, total: 15 },
  { id: "t7", name: "Positive Definite Forms", rating: "no_idea", ratingLabel: "Not yet", done: 0, total: 0 },
  { id: "t8", name: "Inner Product Spaces", rating: "shaky", ratingLabel: "Shaky", done: 4, total: 10 },
  { id: "t9", name: "Change of Basis", rating: "know", ratingLabel: "Know it", done: 8, total: 8 },
];

const TOPICS_PER_PAGE = 5;

export function BooksDemo() {
  const [openBook, setOpenBook] = useState<{ id: string; name: string; index: number; from: HTMLElement } | null>(null);
  const [isBookOpen, setIsBookOpen] = useState(false);
  const [topicIndex, setTopicIndex] = useState(2);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [topicPage, setTopicPage] = useState(1);
  const [side, setSide] = useState<"left" | "right">("left");

  const pageCount = Math.ceil(SAMPLE_TOPICS.length / TOPICS_PER_PAGE);
  const visibleTopics = useMemo(
    () => SAMPLE_TOPICS.slice((topicPage - 1) * TOPICS_PER_PAGE, topicPage * TOPICS_PER_PAGE),
    [topicPage],
  );

  const selectedTopic = SAMPLE_TOPICS[topicIndex] ?? SAMPLE_TOPICS[0];

  const handleOpen = (list: ShelfBook[], id: string, spine: HTMLElement) => {
    const idx = list.findIndex((b) => b.id === id);
    if (idx < 0) return;
    setOpenBook({ id, name: list[idx].name, index: idx, from: spine });
    setSide("left");
    setIsBookOpen(true);
  };

  const handleSelectTopic = (nextIdx: number) => {
    setDirection(nextIdx >= topicIndex ? "forward" : "back");
    setTopicIndex(nextIdx);
    setSide("right");
  };

  const look = bookLook(openBook?.index ?? 0);

  return (
    <section id="books" className="grid min-w-0 scroll-mt-20 grid-cols-[minmax(0,1fr)] gap-4">
      <header className="grid gap-1 border-b-2 border-ink pb-2">
        <Heading level={2}>Bookshelf &amp; open book</Heading>
        <Code>components/books/* · lib/books.ts · styles/animations/books.css</Code>
        <Text variant="muted" className="text-sm">
          {
            "Press any spine to fly the book open. Cream pages stay readable in both light and dark themes ($\\ge 4.5{:}1$)."
          }
        </Text>
      </header>

      <div className="grid gap-3 rounded-lg border border-line bg-sheet p-5">
        <Text variant="caption" as="span">
          {"Rating dots (14px): every state"}
        </Text>
        <div className="flex flex-wrap items-center gap-6">
          <span className="inline-flex items-center gap-2 text-sm text-ink">
            <RatingDot rating="know" label="Know it" />
            <span>Know it</span>
          </span>
          <span className="inline-flex items-center gap-2 text-sm text-ink">
            <RatingDot rating="shaky" label="Shaky" />
            <span>Shaky</span>
          </span>
          <span className="inline-flex items-center gap-2 text-sm text-ink">
            <RatingDot rating="no_idea" label="Not yet" />
            <span>Not yet</span>
          </span>
        </div>
      </div>

      <div className="grid gap-3 rounded-lg border border-line bg-sky-2 p-5">
        <Text variant="caption" as="span" className="text-on-sky">
          {"Shelf with $7$ books"}
        </Text>
        <Shelf
          label="Shelf with 7 books"
          books={SEVEN_BOOKS}
          openId={openBook?.id ?? null}
          onOpen={(id, spine) => handleOpen(SEVEN_BOOKS, id, spine)}
        />
      </div>

      <div className="grid gap-3 rounded-lg border border-line bg-sky-2 p-5">
        <Text variant="caption" as="span" className="text-on-sky">
          {"Shelf with $23$ books (snap paging)"}
        </Text>
        <Shelf
          label="Shelf with 23 books"
          books={TWENTY_THREE_BOOKS}
          openId={openBook?.id ?? null}
          onOpen={(id, spine) => handleOpen(TWENTY_THREE_BOOKS, id, spine)}
        />
      </div>

      <div className="grid gap-3 rounded-lg border border-line bg-sheet p-5">
        <Text variant="caption" as="span">
          {"Phone-sized frame ($360$ px wide)"}
        </Text>
        <div className="w-full max-w-[360px] overflow-hidden rounded-lg border border-line bg-sky-2 p-3">
          <Shelf
            label="Phone shelf"
            books={PHONE_BOOKS}
            openId={openBook?.id ?? null}
            onOpen={(id, spine) => handleOpen(PHONE_BOOKS, id, spine)}
          />
        </div>
      </div>

      {openBook && (
        <OpenBook
          open={isBookOpen}
          label={openBook.name}
          colour={look.colour}
          from={openBook.from}
          side={side}
          onClose={() => setIsBookOpen(false)}
          onClosed={() => setOpenBook(null)}
          left={
            <div className="flex h-full flex-col">
              <Heading level={2} className="text-center text-xl">
                {openBook.name}
              </Heading>
              <Text variant="muted" className="mt-1 text-center text-sm">
                {"9 topics, 72 of 121 questions done"}
              </Text>
              <div className="mt-4 flex flex-1 flex-col">
                {visibleTopics.map((topic) => {
                  const realIndex = SAMPLE_TOPICS.findIndex((t) => t.id === topic.id);
                  return (
                    <TopicLine
                      key={topic.id}
                      rating={topic.rating}
                      ratingLabel={topic.ratingLabel}
                      name={topic.name}
                      count={topic.total ? `${topic.done} of ${topic.total}` : "Empty"}
                      current={realIndex === topicIndex}
                      onClick={() => handleSelectTopic(realIndex)}
                    />
                  );
                })}
              </div>
              <PageTurner
                page={topicPage}
                total={pageCount}
                onPrev={() => setTopicPage((p) => Math.max(1, p - 1))}
                onNext={() => setTopicPage((p) => Math.min(pageCount, p + 1))}
              />
            </div>
          }
          right={
            <BookPage pageKey={selectedTopic.id} direction={direction}>
              <div className="flex h-full flex-col gap-4 pt-6 min-[900px]:pt-2">
                <div className="min-[900px]:hidden">
                  <Button variant="ghost" size="sm" onClick={() => setSide("left")}>
                    Back to topics
                  </Button>
                </div>
                <Heading level={2} className="pr-24 text-xl">
                  {selectedTopic.name}
                </Heading>
                <Text variant="muted" className="text-sm">
                  {selectedTopic.total
                    ? `${selectedTopic.done} of ${selectedTopic.total} questions done`
                    : "No questions in this topic yet."}
                </Text>
                <ProgressBar
                  value={selectedTopic.done}
                  max={Math.max(1, selectedTopic.total)}
                  label="Topic progress"
                  tone="green"
                />
                <div className="mt-auto flex flex-wrap gap-3 pt-4">
                  <Button variant="primary" size="md">
                    Start practice
                  </Button>
                  <Button variant="secondary" size="md">
                    View mistakes
                  </Button>
                </div>
              </div>
            </BookPage>
          }
        />
      )}
    </section>
  );
}
