"use client";
// The Bookmarks tab: every question you bookmarked (the ribbon at the top right of a question), newest first, with
// why you bookmarked it, where you are with it, a search box and Practise all. A row opens the bookmarks sitting on
// that question (/practice/session?bookmarks=1&q=). Rules: lib/bookmarks.ts; data: the `bookmark.list` query.
// A suspended question stays in the list, dimmed.

import { useState } from "react";
import { ActionRow, Button, EmptyState, Loading, Pill, SearchField, Text } from "@/components/ui";
import { IconArrowRight, IconBookmark, IconSearch } from "@/components/icons";
import { DIFFICULTY_LABEL, DIFFICULTY_TONE, TYPE_LABEL } from "@/components/question";
import { useQuery } from "@/lib/db/client";
import { bookmarkHref, bookmarkMatches, type BookmarkItem } from "@/lib/bookmarks";
import { firstLine } from "@/lib/practice";

const LEAD: Record<"correct" | "incorrect" | "new", { big: string; small: string }> = {
  correct: { big: "✓", small: "right" },
  incorrect: { big: "•", small: "wrong" },
  new: { big: "○", small: "new" },
};

/** The row's second line: why it was bookmarked (its first line), then where the question is from. */
function sub(b: BookmarkItem): string {
  const from = `${b.subject_name}: ${b.topic_name}${b.pool === "mock" ? " (mock)" : ""}`;
  return b.note ? `**Why:** ${firstLine(b.note, 110, "(a picture)")} · ${from}` : from;
}

export function BookmarksTab() {
  const { data } = useQuery("bookmark.list");
  const [search, setSearch] = useState("");
  if (!data) return <Loading label="Loading your bookmarks…" />;
  if (data.length === 0)
    return (
      <EmptyState icon={<IconBookmark className="size-8 text-amber" />} title="No bookmarks yet">
        Press the bookmark at the top right of any question, and say why if you like. It shows up here, and your note
        shows above the question every time it comes up again.
      </EmptyState>
    );

  const shown = data.filter((b) => bookmarkMatches(b, search));
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <SearchField label="Find a bookmark" value={search} onChange={setSearch} placeholder="Find a bookmark" />
        <Text variant="small" className="text-gray">
          {`${data.length} bookmarked question${data.length === 1 ? "" : "s"}`}
        </Text>
        <Button variant="primary" className="ml-auto" iconAfter={<IconArrowRight />} href={bookmarkHref()}>
          Practise all
        </Button>
      </div>

      {shown.length === 0 ? (
        <EmptyState icon={<IconSearch className="size-8 text-gray" />} title="No bookmark matches">
          Clear the search: it looks in the question, your note, the topic and the subject.
        </EmptyState>
      ) : (
        <div className="grid gap-1 rounded-lg border border-line glass-card p-2">
          {shown.map((b, i) => (
            // a short stagger, capped so a long list doesn't make the last rows wait
            <div
              key={b.id}
              className="animate-card-in [animation-fill-mode:both]"
              style={{ animationDelay: `${Math.min(i, 12) * 35}ms` }}
            >
              <div className={b.suspended ? "opacity-50" : undefined}>
                <ActionRow
                  lead={b.suspended ? { big: "–", small: "suspended" } : LEAD[b.latest ?? "new"]}
                  title={firstLine(b.stem, 110, `${TYPE_LABEL[b.type]} question (shown as a picture)`)}
                  sub={sub(b)}
                  end={
                    <>
                      <Pill tone="blue">{TYPE_LABEL[b.type]}</Pill>
                      <Pill tone={DIFFICULTY_TONE[b.difficulty]}>{DIFFICULTY_LABEL[b.difficulty]}</Pill>
                    </>
                  }
                  href={bookmarkHref(b.id)}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
