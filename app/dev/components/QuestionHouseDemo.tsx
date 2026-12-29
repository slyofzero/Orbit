"use client";
import { useMemo, useState } from "react";
import { QuestionTimer } from "@/components/practice/QuestionTimer";
import { QuestionHouse } from "@/components/question/QuestionHouse";
import { Card } from "@/components/ui/Card";
import { ExamTimer } from "@/components/ui/ExamTimer";
import { Heading } from "@/components/ui/Heading";
import { Text } from "@/components/ui/Text";
import type { HouseGroup, HouseQuestionState, HouseWindowState } from "@/lib/questionHouse";

const STATE_CYCLE: readonly HouseWindowState[] = ["right", "wrong", "opened", "skipped", "review", "new"];

function buildStates(count: number, dimEvery = 0): HouseQuestionState[] {
  return Array.from({ length: count }, (_, index) => ({
    state: STATE_CYCLE[index % STATE_CYCLE.length],
    dimmed: dimEvery > 0 && index % dimEvery === 0,
  }));
}

function buildManyGroups(): { groups: HouseGroup[]; states: HouseQuestionState[] } {
  const groups: HouseGroup[] = [];
  let start = 0;
  for (let index = 0; index < 40; index++) {
    const count = index < 20 ? 8 : 7;
    const section = `Section ${Math.floor(index / 8) + 1}`;
    groups.push({
      name: `Set ${index + 1}: topic with $\\lambda_{${index + 1}}$`,
      start,
      count,
      section,
    });
    start += count;
  }
  return { groups, states: buildStates(300, 11) };
}

export function QuestionHouseDemo() {
  const [soloCurrent, setSoloCurrent] = useState(0);
  const [singleCurrent, setSingleCurrent] = useState(24);
  const [manyCurrent, setManyCurrent] = useState(112);

  const soloStates = useMemo<HouseQuestionState[]>(() => [{ state: "opened" }], []);
  const singleGroups = useMemo<HouseGroup[]>(() => [{ name: "Mixed Practice", start: 0, count: 65 }], []);
  const singleStates = useMemo(() => buildStates(65), []);
  const many = useMemo(() => buildManyGroups(), []);

  const [timerBase] = useState(() => Date.now());

  return (
    <div className="grid gap-6">
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="1 question">
          <QuestionHouse
            groups={[{ name: "Warm-up", start: 0, count: 1 }]}
            states={soloStates}
            current={soloCurrent}
            onOpen={setSoloCurrent}
          />
          <Text variant="muted" className="mt-3 text-sm">
            {`Open: Question ${soloCurrent + 1}`}
          </Text>
        </Card>

        <Card title="65 questions, 1 group">
          <QuestionHouse
            groups={singleGroups}
            states={singleStates}
            current={singleCurrent}
            onOpen={setSingleCurrent}
          />
          <Text variant="muted" className="mt-3 text-sm">
            {`Open: Question ${singleCurrent + 1}`}
          </Text>
        </Card>

        <Card title="300 questions, 40 groups">
          <QuestionHouse groups={many.groups} states={many.states} current={manyCurrent} onOpen={setManyCurrent} />
          <Text variant="muted" className="mt-3 text-sm">
            {`Open: Question ${manyCurrent + 1}`}
          </Text>
        </Card>
      </div>

      <Card title="Timers">
        <div className="grid gap-5">
          <div className="grid gap-2">
            <Heading level={3} className="text-base font-semibold">
              ExamTimer
            </Heading>
            <div className="flex flex-wrap gap-3">
              <ExamTimer endsAt={timerBase + 75 * 60_000} label="Normal" />
              <ExamTimer endsAt={timerBase + 8 * 60_000} label="Low" />
              <ExamTimer endsAt={timerBase + 90_000} label="Critical" />
            </div>
          </div>

          <div className="grid gap-3">
            <Heading level={3} className="text-base font-semibold">
              QuestionTimer
            </Heading>
            <QuestionTimer id="demo-new" timeOf={() => 18_000} />
            <QuestionTimer id="demo-under" timeOf={() => 35_000} visits={4} timeMs={240_000} right={3} wrong={1} />
            <QuestionTimer id="demo-over" timeOf={() => 92_000} visits={5} timeMs={300_000} right={2} wrong={3} />
            <QuestionTimer
              id="demo-done"
              answered
              timeOf={() => 45_000}
              visits={3}
              timeMs={150_000}
              right={2}
              wrong={1}
            />
          </div>
        </div>
      </Card>
    </div>
  );
}
