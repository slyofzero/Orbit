"use client";
// /practice/bookmarks: a tiger in tall grass keeps every question you bookmarked (the ribbon at the top right of a
// question), newest first, with why you bookmarked it, where you are with it, a search box and Practise all. A row opens the bookmarks sitting on
// that question (/practice/session?bookmarks=1&q=). Rules: lib/bookmarks.ts; data: the `bookmark.list` query.
// A suspended question stays in the list, dimmed.

import { useState } from "react";
import { SkyPage } from "@/components/app/SkyPage";
import { QuestionLine, type LineState } from "@/components/practice/QuestionLine";
import { TigerGrass } from "@/components/practice/TigerGrass";
import { Button, Card, EmptyState, Heading, Loading, Pill, Text, TextField } from "@/components/ui";
import { IconSearch } from "@/components/icons";
import { TYPE_LABEL } from "@/components/question";
import { useQuery } from "@/lib/db/client";
import { bookmarkHref, bookmarkMatches, type BookmarkItem } from "@/lib/bookmarks";
import { firstLine } from "@/lib/practice";

const STATE: Record<"correct" | "incorrect" | "new", { dot: LineState; say: string }> = {
  correct: { dot: "right", say: "Right last time" },
  incorrect: { dot: "wrong", say: "Wrong last time" },
  new: { dot: "new", say: "Not answered yet" },
};

const from = (b: BookmarkItem) => `${b.subject_name}, ${b.topic_name}${b.pool === "mock" ? " (mock)" : ""}`;

export function BookmarksTab() {
  const { data } = useQuery("bookmark.list");
  const [search, setSearch] = useState("");
  if (!data) return <Loading label="Loading your bookmarks…" />;
  const shown = data.filter((b) => bookmarkMatches(b, search));
  const none = data.length === 0;
  return (
    <SkyPage
      section="practice"
      title="Bookmarks"
      sub={none ? "Nothing kept yet" : `${data.length} bookmarked question${data.length === 1 ? "" : "s"}`}
      actions={
        !none && (
          <Button variant="primary" size="sm" href={bookmarkHref()}>
            Practise all
          </Button>
        )
      }
    >
      <TigerGrass className="h-[clamp(116px,15vw,190px)]" />
      {none ? (
        <Card className="mt-4 p-6 text-center">
          <Heading level={3}>The tiger has nothing to guard yet</Heading>
          <Text variant="muted" className="mx-auto mt-2 max-w-[52ch]">
            Press the bookmark at the top right of any question, and say why if you like. It is kept here, and your note
            shows above the question every time it comes up again.
          </Text>
        </Card>
      ) : (
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4">
          <TextField
            aria-label="Find a bookmark"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search questions, notes and topics"
          />
          {shown.length === 0 ? (
            <EmptyState icon={<IconSearch />} title="No bookmark matches">
              Clear the search: it looks in the question, your note, the topic and the subject.
            </EmptyState>
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
              {shown.map((b) => (
                <QuestionLine
                  key={b.id}
                  href={bookmarkHref(b.id)}
                  state={STATE[b.latest ?? "new"].dot}
                  say={STATE[b.latest ?? "new"].say}
                  title={firstLine(b.stem, 110, `${TYPE_LABEL[b.type]} question (shown as a picture)`)}
                  sub={from(b)}
                  note={b.note ? firstLine(b.note, 110, "(a picture)") : undefined}
                  dim={b.suspended}
                  pill={b.suspended ? <Pill>Suspended</Pill> : undefined}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </SkyPage>
  );
}
