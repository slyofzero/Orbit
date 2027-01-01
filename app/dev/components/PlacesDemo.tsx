"use client";
import { useState } from "react";
import { HubStall } from "@/components/hub/HubStall";
import { SleepingCat } from "@/components/manage/SleepingCat";
import { CardHeap, InlandLetter, PostCard } from "@/components/planner/PostCard";
import { PostRack } from "@/components/planner/PostRack";
import { CLOTHS, QuiltFold, QuiltPatch, QuiltSquare } from "@/components/planner/Quilt";
import { Card, Heading, Text } from "@/components/ui";
import type { Patch, Pile } from "@/lib/mistakes";
import type { PostHole } from "@/lib/postOffice";

const HOLES: PostHole[] = [
  { key: "a", name: "28 to 31 Dec", days: [], left: 101 },
  { key: "b", name: "21 to 27 Dec", days: [], left: 40 },
  { key: "c", name: "14 to 20 Dec", days: [], left: 3 },
];

const patch = (id: string, stem: string, skipped = false): Patch => ({
  id,
  stem,
  topic: "Eigenvalues",
  subject: "Linear algebra",
  revisit_on: "2027-01-02",
  skipped,
  from: "2026-12-30",
});
const PATCHES = [
  patch("one", "Find the eigenvalues of $\\begin{pmatrix}2 & 1\\\\1 & 2\\end{pmatrix}$."),
  patch("two", "A bag holds 4 red and 3 blue balls. What is $P(\\text{red})$?", true),
];
const PILES: Pile[] = [
  { key: "due", name: "Due today", patches: Array.from({ length: 9 }, () => PATCHES[0]), late: 4 },
  { key: "week", name: "Within a week", patches: PATCHES, late: 0 },
];

export function PlacesDemo() {
  const [hole, setHole] = useState("a");
  const [pile, setPile] = useState("due");
  const [stamped, setStamped] = useState(false);
  const [said, setSaid] = useState("Press anything.");
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading level={2}>Left over, Mistakes, Hub</Heading>
        <Text variant="small" className="text-gray">
          {said}
        </Text>
      </div>

      <Card title="Left over" subtitle="The rack, a postcard, a heap and an inland letter.">
        <div className="space-y-5">
          <PostRack holes={HOLES} open={hole} onOpen={setHole} />
          <div className="grid gap-4 md:grid-cols-2">
            <PostCard
              body="Write five lines on $\nabla f$"
              from="Calculus"
              index={0}
              tilt={0}
              stamped={stamped}
              onStamp={() => setStamped(true)}
            />
            <CardHeap count={6} onOpen={() => setSaid("Turned the heap over")} />
          </div>
          <InlandLetter
            date="2026-12-31"
            questions={PATCHES.map((p) => ({ id: p.id, text: p.stem }))}
            index={1}
            shown={1}
            onMore={() => setSaid("Showed the rest of the letter")}
          />
        </div>
      </Card>

      <Card title="Mistakes" subtitle="Patches (wrong, skipped), squares and folded piles.">
        <div className="grid gap-3 min-[701px]:grid-cols-6">
          {PATCHES.map((p, i) => (
            <QuiltPatch
              key={p.id}
              patch={p}
              index={i}
              span={3}
              colour={CLOTHS[i]}
              onOpen={() => setSaid(`Opened ${p.id}`)}
            />
          ))}
        </div>
        <div className="mt-4 flex">
          {PATCHES.map((p, i) => (
            <QuiltSquare key={p.id} patch={p} colour={CLOTHS[i + 2]} onPress={() => setSaid(`Brought up ${p.id}`)} />
          ))}
        </div>
        <div className="mt-4 max-w-[280px]">
          {PILES.map((p, i) => (
            <QuiltFold key={p.key} pile={p} index={i} most={9} open={pile === p.key} onOpen={() => setPile(p.key)} />
          ))}
        </div>
      </Card>

      <Card title="Hub stall" subtitle="An awning with its sign and a counter. Goods are under Hub goods.">
        <div className="pt-20">
          <HubStall
            title="Question banks"
            kind="bank"
            cat
            counter={{ label: "See all 43 question banks", onClick: () => setSaid("Went inside the stall") }}
          >
            <Text className="col-span-full p-6 text-cream!">The goods stand here.</Text>
          </HubStall>
        </div>
      </Card>

      <Card title="Suspended" subtitle="The cat that sleeps on a suspended question's card.">
        <SleepingCat />
      </Card>
    </div>
  );
}
