"use client";
import { useState } from "react";
import { HubDrawing } from "@/components/hub/HubGood";
import { PackCrate } from "@/components/hub/PackCrate";
import { AttemptStub, MockSheet } from "@/components/mocks";
import { RopeRow } from "@/components/rooftop/RopeRow";
import { RoutineHills } from "@/components/routine/RoutineHills";
import { Button, Card, Heading, Text } from "@/components/ui";
import { HUB_STALLS, type HubStallKey } from "@/lib/hubShelves";
import { currentStepPoint, type RoutineHillQuest, type RoutineHillRest } from "@/lib/routineHills";

const SAMPLE_QUESTS: RoutineHillQuest[] = [
  {
    id: "bayes",
    name: "Bayes' theorem, once more",
    tone: "red",
    steps: [
      { id: "b1", name: "Revise your notes", time: "17:00", done: true },
      { id: "b2", name: "Practise conditional probability", time: "17:45", done: true },
    ],
  },
  {
    id: "eigen",
    name: "Meet the eigenvalues",
    tone: "blue",
    steps: [
      { id: "e1", name: "Watch and take notes on $\\det(A - \\lambda I) = 0$", time: "19:00", done: false },
      { id: "e2", name: "Questions on eigenvalues", time: "19:45", done: false },
    ],
  },
  {
    id: "cleanup",
    name: "Clean up",
    tone: "leaf",
    steps: [{ id: "c1", name: "Redo the mistakes due", time: "21:30", done: false }],
  },
];

const SAMPLE_RESTS: RoutineHillRest[] = [
  { id: "tea", questId: "eigen", beforeStepId: "e1", label: "Tea with everyone", time: "18:30" },
  { id: "brk", questId: "eigen", beforeStepId: "e2", label: "Break", time: "19:35" },
];

const SINGLE_QUEST: RoutineHillQuest[] = [
  {
    id: "only",
    name: "A very long single quest name that checks wrapping cleanly on narrow screens",
    tone: "plum",
    steps: [{ id: "o1", name: "One calm revision session with $\\sum_{i=1}^n x_i$", time: "08:00", done: false }],
  },
];

const TWELVE_QUESTS: RoutineHillQuest[] = Array.from({ length: 12 }, (_, q) => ({
  id: `q-${q}`,
  name: q % 3 === 0 ? `Long quest title ${q + 1}: Probability and stochastic processes` : `Quest ${q + 1}`,
  tone: ["red", "blue", "leaf", "plum"][q % 4],
  steps: [
    { id: `q-${q}-1`, name: `Warm-up ${q + 1}`, time: `${String(8 + q).padStart(2, "0")}:00`, done: q < 4 },
    { id: `q-${q}-2`, name: `Practice ${q + 1}`, time: `${String(8 + q).padStart(2, "0")}:30`, done: q < 3 },
  ],
}));

export function PapersDemo() {
  const [lastAction, setLastAction] = useState("Click any sheet, crate button, stub or lamp.");
  const [showTimes, setShowTimes] = useState(true);
  const [current, setCurrent] = useState({ questId: "eigen", stepId: "e1" });

  const catSpot = currentStepPoint(SAMPLE_QUESTS, 960, {
    rests: SAMPLE_RESTS,
    current,
    showTimes,
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading level={2}>Papers, covers, crates & hills</Heading>
        <Text variant="small" className="text-gray">
          {lastAction}
        </Text>
      </div>

      <Card title="Hub goods" subtitle="One drawing per stall, each at three sizes.">
        <div className="grid grid-cols-3 gap-4 sm:grid-cols-6">
          {(Object.keys(HUB_STALLS) as HubStallKey[]).flatMap((kind) =>
            [6, 60, 600].map((n, index) => (
              <div key={`${kind}-${n}`} className="space-y-1.5">
                <HubDrawing kind={kind} n={n} look={index} className="h-[126px] w-full" />
                <Text variant="small">{`${HUB_STALLS[kind]}, ${n}`}</Text>
              </div>
            )),
          )}
        </div>
      </Card>

      <Card title="Mock sheets on a line" subtitle="Normal, next, later, scored and long-name sheets.">
        <RopeRow columns={4}>
          <MockSheet
            name="Mock 6"
            score={55}
            outOf={100}
            when="20 Dec"
            detail="3 h"
            state="done"
            tilt={-0.8}
            paletteIndex={0}
            onOpen={() => setLastAction("Opened Mock 6 (55 of 100)")}
          />
          <MockSheet
            name="Mock 7"
            when="Sat 2 Jan"
            detail="3 h"
            state="next"
            tilt={0.8}
            paletteIndex={1}
            onOpen={() => setLastAction("Opened Mock 7 (next)")}
          />
          <MockSheet
            name="Mock 8"
            when="Sun 10 Jan"
            detail="3 h"
            state="later"
            tilt={-0.6}
            paletteIndex={2}
            onOpen={() => setLastAction("Opened Mock 8 (later)")}
          />
          <MockSheet
            name="Mock 9: Full syllabus linear algebra and calculus revision paper"
            score={88}
            outOf={100}
            when="14 Jan"
            detail={"3 h, $\\frac{88}{100}$"}
            state="done"
            tilt={1.2}
            paletteIndex={3}
            onOpen={() => setLastAction("Opened Mock 9 (long name)")}
          />
        </RopeRow>
      </Card>

      <Card title="Attempt stubs" subtitle="Scored, unscored (quit/failed) and empty actions.">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <AttemptStub name="Mock 6" date="20 Dec" time="2 h 41 min" score={55} outOf={100} delta={6} paletteIndex={0}>
            <Button size="sm" onClick={() => setLastAction("Reviewed Mock 6 attempt")}>
              Review
            </Button>
          </AttemptStub>
          <AttemptStub name="Mock 4" date="5 Dec" time="42 min" score={null} outOf={100} status="Quit" paletteIndex={1}>
            <Button size="sm" onClick={() => setLastAction("Reviewed Mock 4 (unscored)")}>
              Review
            </Button>
          </AttemptStub>
        </div>
      </Card>

      <Card title="Pack crates" subtitle="Question count, 0 items and long pack names.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <PackCrate name="Eigenvalues extra" count={12} colour="pond">
            <Button size="sm" onClick={() => setLastAction("Renamed Eigenvalues extra")}>
              Rename
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setLastAction("Exported Eigenvalues extra")}>
              Export
            </Button>
          </PackCrate>
          <PackCrate
            name="An unusually long empty pack name for checking wrapping on small screens"
            count={0}
            colour="plum"
          >
            <Button size="sm" onClick={() => setLastAction("Added questions to empty pack")}>
              Add questions
            </Button>
          </PackCrate>
        </div>
      </Card>

      <Card
        title="Routine hills"
        subtitle={
          catSpot
            ? `Current cat anchor point: (${catSpot.x}, ${catSpot.y}). Toggle times or scroll the 12-quest walk.`
            : "Every quest a hill, every step a lamp."
        }
        actions={
          <Button size="sm" onClick={() => setShowTimes((prev) => !prev)}>
            {showTimes ? "Hide times" : "Show times"}
          </Button>
        }
      >
        <div className="space-y-8">
          <div>
            <Text variant="caption" className="mb-2">
              Normal (3 quests with breaks)
            </Text>
            <RoutineHills
              quests={SAMPLE_QUESTS}
              rests={SAMPLE_RESTS}
              current={current}
              showTimes={showTimes}
              onOpen={(questId, stepId) => {
                setCurrent({ questId, stepId });
                setLastAction(`Opened step ${stepId} in quest ${questId}`);
              }}
            />
          </div>

          <div>
            <Text variant="caption" className="mb-2">
              Single quest (long name)
            </Text>
            <RoutineHills
              quests={SINGLE_QUEST}
              current={{ questId: "only", stepId: "o1" }}
              showTimes={showTimes}
              onOpen={(questId, stepId) => setLastAction(`Opened ${questId}/${stepId}`)}
            />
          </div>

          <div>
            <Text variant="caption" className="mb-2">
              12 quests (scrolls sideways with arrows)
            </Text>
            <RoutineHills
              quests={TWELVE_QUESTS}
              current={{ questId: "q-4", stepId: "q-4-1" }}
              showTimes={showTimes}
              onOpen={(questId, stepId) => setLastAction(`Opened ${questId}/${stepId}`)}
            />
          </div>
        </div>
      </Card>
    </div>
  );
}
