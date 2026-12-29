"use client";
import { useState } from "react";
import { SectionNav } from "@/components/app/SectionNav";
import { StoryBox } from "@/components/manage/StoryBox";
import { KolamFloor } from "@/components/practice/KolamFloor";
import { TigerGrass } from "@/components/practice/TigerGrass";
import { NumberFlower } from "@/components/question/NumberFlower";
import { Card, Heading, Segmented, Tabs, Text } from "@/components/ui";

type Place = "days" | "left" | "mistakes";
type Solved = "0" | "18" | "36" | "48";

/** The pieces the redrawn pages are made of, and the picture each Practice page has. */
export function PagePiecesDemo() {
  const [place, setPlace] = useState<Place>("days");
  const [solved, setSolved] = useState<Solved>("18");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <Heading level={2}>Page pieces and pictures</Heading>
      <Card
        title="Section bar and sky tabs"
        subtitle="`SectionNav` holds the pages of one section, at the top right. `Tabs` with `shape='sky'` switches views inside a page."
      >
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 rounded-xl bg-[var(--sky-1)] p-4">
          <SectionNav section="practice" at="/practice/mocks" />
          <Tabs
            shape="sky"
            label="Sample views"
            value={place}
            onChange={setPlace}
            tabs={[
              { value: "days", label: "Day" },
              { value: "left", label: "Left over", count: 12 },
              { value: "mistakes", label: "Mistakes on $P(A \\mid B)$", count: 3 },
            ]}
          />
        </div>
      </Card>
      <Card title="Kolam floor" subtitle="Programming: the line grows with every solved question.">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <Segmented
            label="Solved"
            value={solved}
            onChange={setSolved}
            segments={[
              { value: "0", label: "None" },
              { value: "18", label: "18 of 48" },
              { value: "36", label: "36 of 48" },
              { value: "48", label: "All" },
            ]}
          />
          <KolamFloor solved={Number(solved)} total={48} className="rounded-xl bg-brick-dark" />
        </div>
      </Card>
      <Card title="Tiger in the grass" subtitle="Bookmarks: it keeps the questions you marked.">
        <TigerGrass />
      </Card>
      <Card title="Story box" subtitle="Question pack: a painted folding box with a Dasara procession.">
        <StoryBox />
      </Card>
      <Card title="Question number" subtitle="The flower round a question's number in practice.">
        <div className="flex flex-wrap items-center gap-4">
          {[1, 12, 128].map((n) => (
            <NumberFlower key={n} number={n} />
          ))}
          <Text variant="small">Up to three digits fit.</Text>
        </div>
      </Card>
    </div>
  );
}
