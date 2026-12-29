"use client";
import { useState } from "react";
import { FocusClock } from "@/components/planner/FocusClock";
import { Cassette } from "@/components/rooftop/Cassette";
import { WallThings } from "@/components/rooftop/WallThings";
import { Button, Calendar, Card, Heading, SoundTile, Text, type CalendarDay } from "@/components/ui";
import type { IsoDate } from "@/lib/dates";

const SAMPLE_TODAY: IsoDate = "2026-12-27";

const SAMPLE_MONTH_DAYS: Record<IsoDate, CalendarDay> = {
  "2026-12-21": { tone: "blue", done: true, label: "Vectors" },
  "2026-12-22": { tone: "green", done: true, label: "Matrices" },
  "2026-12-23": { tone: "blue", done: true, label: "Databases" },
  "2026-12-24": { tone: "red", tag: "1 left", label: "Bayes" },
  "2026-12-25": { tone: "red", label: "Review missed" },
  "2026-12-27": { tone: "accent", label: "Eigenvalues" },
  "2026-12-28": { tone: "neutral", label: "Linear algebra" },
  "2026-12-30": { tone: "amber", tag: "Mock", label: "Timed mock" },
  "2027-01-03": { tone: "red", tag: "Final", label: "Checkpoint" },
};

const STATE_STRIP: { label: string; day: IsoDate; days: Record<IsoDate, CalendarDay>; today: IsoDate }[] = [
  {
    label: "Done",
    day: "2026-12-23",
    today: "2026-12-27",
    days: { "2026-12-23": { tone: "blue", done: true, label: "Databases" } },
  },
  {
    label: "Work left",
    day: "2026-12-24",
    today: "2026-12-27",
    days: { "2026-12-24": { tone: "red", tag: "1 left", label: "Bayes" } },
  },
  {
    label: "Today",
    day: "2026-12-27",
    today: "2026-12-27",
    days: { "2026-12-27": { tone: "accent", label: "Eigenvalues" } },
  },
  {
    label: "Milestone",
    day: "2026-12-30",
    today: "2026-12-27",
    days: { "2026-12-30": { tone: "red", tag: "Test", label: "Full review" } },
  },
];

export function WallDemo() {
  const [selectedDate, setSelectedDate] = useState<IsoDate>(SAMPLE_TODAY);
  const [playingTape, setPlayingTape] = useState<string | null>(null);
  const [playingSound, setPlayingSound] = useState<string | null>("rain");
  const [clockRunning, setClockRunning] = useState(true);
  const [lastAction, setLastAction] = useState("Click any day, cassette, sound, wall item or clock button.");

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading level={2}>Calendar, cassettes, sounds, wall & focus clock</Heading>
        <Text variant="small" className="text-gray">
          {lastAction}
        </Text>
      </div>

      <Card
        title="Calendar"
        subtitle="Full month with done, work left, today, upcoming, milestone and outside-month states."
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {STATE_STRIP.map((sample) => (
              <Button
                key={sample.label}
                size="sm"
                variant={selectedDate === sample.day ? "primary" : "soft"}
                onClick={() => {
                  setSelectedDate(sample.day);
                  setLastAction(`Selected ${sample.label} (${sample.day})`);
                }}
              >
                {sample.label}
              </Button>
            ))}
          </div>
          <Calendar
            today={SAMPLE_TODAY}
            selected={selectedDate}
            onSelect={(date) => {
              setSelectedDate(date);
              setLastAction(`Selected ${date}`);
            }}
            days={SAMPLE_MONTH_DAYS}
            legend={[
              { tone: "green", label: "Finished" },
              { tone: "red", label: "Work left" },
              { tone: "accent", label: "Today" },
              { tone: "amber", label: "Mock test" },
            ]}
          />
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Cassettes" subtitle="Toggle to play or stop; both reels turn while playing.">
          <div className="grid gap-2.5">
            <Cassette
              name="Night train loop"
              colour="pond"
              playing={playingTape === "train"}
              onToggle={() => {
                setPlayingTape((prev) => (prev === "train" ? null : "train"));
                setLastAction(playingTape === "train" ? "Stopped Night train loop" : "Playing Night train loop");
              }}
            />
            <Cassette
              name="Rooftop tea with $\text{lo-fi}$ chords"
              colour="plum"
              playing={playingTape === "tea"}
              onToggle={() => {
                setPlayingTape((prev) => (prev === "tea" ? null : "tea"));
                setLastAction(playingTape === "tea" ? "Stopped Rooftop tea" : "Playing Rooftop tea");
              }}
            />
          </div>
        </Card>

        <Card title="Sound tiles" subtitle="Solid paper look: no glass, no glow, no dashed line.">
          <div className="grid gap-2.5">
            <SoundTile
              name="Light rain"
              about="Soft drops on the terrace awning."
              playing={playingSound === "rain"}
              onClick={() => {
                setPlayingSound((prev) => (prev === "rain" ? null : "rain"));
                setLastAction(playingSound === "rain" ? "Stopped Light rain" : "Playing Light rain");
              }}
            />
            <SoundTile
              name="Crickets"
              about="Evening field chorus."
              playing={playingSound === "crickets"}
              onClick={() => {
                setPlayingSound((prev) => (prev === "crickets" ? null : "crickets"));
                setLastAction(playingSound === "crickets" ? "Stopped Crickets" : "Playing Crickets");
              }}
            />
          </div>
        </Card>
      </div>

      <Card title="Things on the wall" subtitle="Each item lifts on hover or keyboard focus; clock bells ring.">
        <WallThings
          items={[
            { kind: "mocks", label: "Mock tests", onOpen: () => setLastAction("Opened Mock tests") },
            { kind: "code", label: "Programming", onOpen: () => setLastAction("Opened Programming") },
            { kind: "bookmarks", label: "Bookmarks", onOpen: () => setLastAction("Opened Bookmarks") },
            { kind: "pack", label: "Question pack", onOpen: () => setLastAction("Opened Question pack") },
          ]}
        />
      </Card>

      <Card title="Focus clock" subtitle="Switch between running and finished states.">
        <FocusClock
          task={clockRunning ? "Revise eigenvalues: $\\det(A - \\lambda I) = 0$" : "Session complete"}
          time={clockRunning ? "24:18" : "00:00"}
          note={
            clockRunning ? "The sky settles behind the town as the time runs out." : "Done. Stretch, drink some water."
          }
          actions={
            <>
              <Button onClick={() => setClockRunning((prev) => !prev)}>
                {clockRunning ? "Show finished" : "Show running"}
              </Button>
              <Button variant="soft" onClick={() => setLastAction("Paused timer")}>
                Pause
              </Button>
            </>
          }
        />
      </Card>
    </div>
  );
}
