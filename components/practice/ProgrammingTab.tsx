"use client";
// /practice/programming: a kolam that grows as questions are solved, then every code question as a row with where you
// are with it (solved, tried, new), To do / Solved picks, and a search with the Filter pop-up behind a button. Rules: lib/practice.ts; data: the
// `practice.programming` query. A row opens the question beside the editor (/practice/code?id=).
// A suspended question stays in the list, dimmed, but isn't counted.

import { IconSearch } from "@/components/icons";
import { useMemo, useState } from "react";
import { SkyPage } from "@/components/app/SkyPage";
import { KolamFloor } from "@/components/practice/KolamFloor";
import { PlumPicks } from "@/components/practice/PlumPicks";
import { QuestionLine, type LineState } from "@/components/practice/QuestionLine";
import { Button, EmptyState, FilterMenu, Loading, Pill, SearchField, Text, type PillTone } from "@/components/ui";
import { useQuery } from "@/lib/db/client";
import {
  codeMatches,
  filterGroups,
  firstLine,
  makeMatcher,
  type CodeState,
  type CodeStatusFilter,
} from "@/lib/practice";
import type { Difficulty } from "@/types/tables";

const STATUS_TABS: { value: CodeStatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "todo", label: "To do" },
  { value: "solved", label: "Solved" },
];
const DIFFICULTY: Record<Difficulty, { label: string; tone: PillTone }> = {
  easy: { label: "Easy", tone: "green" },
  medium: { label: "Medium", tone: "amber" },
  hard: { label: "Hard", tone: "red" },
};

const STATE: Record<CodeState, { dot: LineState; word: string; say: string }> = {
  solved: { dot: "right", word: "Solved", say: "Solved" },
  tried: { dot: "wrong", word: "Tried", say: "Tried, not solved yet" },
  todo: { dot: "new", word: "New", say: "Not tried yet" },
};

export function ProgrammingTab() {
  const { data } = useQuery("practice.programming");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<CodeStatusFilter>("all");
  const [picked, setPicked] = useState<string[]>([]);
  const [finding, setFinding] = useState(false);

  const facets = useMemo(
    () =>
      (data?.questions ?? []).map((q) => ({
        topic_id: q.topic_id,
        subject_id: q.subject_id,
        difficulty: q.difficulty,
        tags: q.tags,
        n: 1,
      })),
    [data],
  );
  const filters = useMemo(() => {
    if (!data) return [];
    const uniq = (items: { id: string; name: string }[]) => [...new Map(items.map((i) => [i.id, i])).values()];
    return filterGroups(facets, {
      subjects: uniq(data.questions.map((q) => ({ id: q.subject_id, name: q.subject_name }))),
      topics: uniq(data.questions.map((q) => ({ id: q.topic_id, name: q.topic_name }))),
      tags: data.tags,
    });
  }, [data, facets]);
  if (!data) return <Loading label="Loading programming questions…" />;

  const tagName = new Map(data.tags.map((t) => [t.id, t.name]));
  const passes = makeMatcher(picked);
  const shown = data.questions.filter(
    (q, i) =>
      (status === "all" || !q.suspended) &&
      passes(facets[i]) &&
      codeMatches({ ...q, tagNames: q.tags.map((t) => tagName.get(t) ?? "") }, status, search),
  );
  const live = data.questions.filter((q) => !q.suspended);
  const solved = live.filter((q) => q.state === "solved").length;

  return (
    <SkyPage
      section="practice"
      title="Programming"
      sub={`${solved} of ${live.length} solved`}
      actions={
        <Button size="sm" href="/practice/pack?tab=upload">
          Add questions
        </Button>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
        <div className="mb-1 grid grid-cols-[minmax(0,1fr)] items-center gap-x-6 rounded-[14px] bg-brick-dark shadow-[0_5px_0_color-mix(in_srgb,var(--brick-dark)_65%,black)] min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <Text className="px-6 pt-5 text-cream! max-[899px]:pb-1 min-[900px]:py-5">
            {solved === 0
              ? "Solve one question and the first loop of the kolam is drawn."
              : solved === live.length
                ? "Every question is solved and the kolam is closed."
                : "Each question you solve takes the line round more dots. It closes when all of them are solved."}
          </Text>
          <KolamFloor solved={solved} total={live.length} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <PlumPicks label="Show" value={status} onChange={setStatus} options={STATUS_TABS} />
          <Button
            variant="ghost"
            size="sm"
            className="text-on-sky-2! hover:bg-sheet-2/60! focus-visible:bg-sheet-2/60!"
            icon={<IconSearch />}
            aria-expanded={finding}
            onClick={() => {
              setFinding(!finding);
              setSearch("");
              setPicked([]);
            }}
          >
            {finding ? "Close the search" : "Search"}
          </Button>
        </div>
        {finding && (
          <div className="flex items-center gap-2.5">
            <SearchField label="Find a question" value={search} onChange={setSearch} placeholder="Find a question" />
            <FilterMenu groups={filters} picked={picked} onChange={setPicked} />
          </div>
        )}

        {shown.length === 0 ? (
          <EmptyState icon={<IconSearch />} title="No question matches">
            Clear the search or pick another filter.
          </EmptyState>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
            {shown.map((q) => (
              <QuestionLine
                key={q.id}
                href={`/practice/code?id=${encodeURIComponent(q.id)}`}
                state={STATE[q.state].dot}
                say={STATE[q.state].say}
                title={firstLine(q.stem)}
                sub={`${q.topic_name}, ${q.marks} mark${q.marks === 1 ? "" : "s"}`}
                dim={q.suspended}
                word={STATE[q.state].word}
                pill={
                  q.suspended ? (
                    <Pill>Suspended</Pill>
                  ) : (
                    <Pill tone={DIFFICULTY[q.difficulty].tone}>{DIFFICULTY[q.difficulty].label}</Pill>
                  )
                }
              />
            ))}
          </div>
        )}
      </div>
    </SkyPage>
  );
}
