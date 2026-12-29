"use client";
import { useState } from "react";
import { Moment } from "@/components/app/Moment";
import { UpgradeDialog } from "@/components/app/UpgradeDialog";
import { LaunchWarp } from "@/components/background/LaunchWarp";
import { ImportCelebration } from "@/components/practice/ImportCelebration";
import { Button, Card, Heading, Loading, Text } from "@/components/ui";
import type { UpgradeState } from "@/lib/db/protocol";

const SAMPLE_STEPS = ["Making a copy", "Moving your answers", "Checking everything"];

const DEMO_ASK: UpgradeState = {
  phase: "ask",
  steps: SAMPLE_STEPS,
  step: 0,
  detail: "",
  done: 0,
  moved: null,
};

const DEMO_RUNNING: UpgradeState = {
  phase: "running",
  steps: SAMPLE_STEPS,
  step: 1,
  detail: "240 of 500",
  done: 0.48,
  moved: null,
};

const DEMO_DONE: UpgradeState = {
  phase: "done",
  steps: SAMPLE_STEPS,
  step: 3,
  detail: "",
  done: 1,
  moved: { questions: 420, answers: 185, points: 12, skipped: 0, oldDeleted: true },
};

const DEMO_FAILED: UpgradeState = {
  phase: "failed",
  steps: SAMPLE_STEPS,
  step: 1,
  detail: "",
  done: 0.32,
  moved: null,
};

const DEMO_WAITING: UpgradeState = {
  phase: "waiting",
  steps: SAMPLE_STEPS,
  step: 0,
  detail: "",
  done: 0,
  moved: null,
};

export function MomentsDemo() {
  const [playLaunch, setPlayLaunch] = useState(0);
  const [playCelebrate, setPlayCelebrate] = useState(0);
  const [upgradeNote, setUpgradeNote] = useState("Each card below uses made-up props and never touches the database.");

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading level={2}>Whole-screen moments</Heading>
        <Text variant="small" className="text-gray">
          {upgradeNote}
        </Text>
      </div>

      <Card
        title="Opening your rooftop (Loading)"
        subtitle="Moment with the cutting-chai glass loader. Also shows Loading inline and panel below."
      >
        <div className="relative h-[640px] w-full overflow-hidden rounded-[12px] border border-line">
          <Moment
            contained
            role="status"
            art={
              <div className="w-[44px]">
                <Loading size="inline" label="" className="py-0" />
              </div>
            }
            title="Opening your rooftop"
            subtitle="This takes a moment the first time."
          />
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-[12px] border border-line bg-sheet p-4">
            <Loading size="inline" label="Loading questions…" />
          </div>
          <div className="rounded-[12px] border border-line bg-sheet p-4">
            <Loading size="panel" label="Loading your plan…" className="min-h-[140px]" />
          </div>
        </div>
      </Card>

      <Card title="First visit (no plan yet)" subtitle="Moment frame with welcome copy and actions.">
        <div className="relative h-[640px] w-full overflow-hidden rounded-[12px] border border-line">
          <Moment
            contained
            title="Welcome to your rooftop"
            subtitle="Import a study plan or explore a sample pack to get started."
            actions={
              <>
                <Button
                  variant="primary"
                  className="max-sm:min-h-11"
                  onClick={() => setUpgradeNote("Clicked: Set up my plan")}
                >
                  Set up my plan
                </Button>
                <Button
                  variant="soft"
                  className="max-sm:min-h-11"
                  onClick={() => setUpgradeNote("Clicked: Browse Hub")}
                >
                  Browse Hub
                </Button>
              </>
            }
          >
            <Text>{"Everything you do stays in this browser. Nothing is sent to a server."}</Text>
          </Moment>
        </div>
      </Card>

      <Card
        title="Orbit can't save in this window (StorageGate look)"
        subtitle="Shown through Moment because StorageGate itself reads useDbStatus() from the database."
      >
        <div className="relative h-[640px] w-full overflow-hidden rounded-[12px] border border-line">
          <Moment
            contained
            role="alert"
            title="Orbit can't save in this window"
            subtitle="Orbit keeps everything you do inside your browser, and this browser said no."
            actions={
              <Button
                variant="primary"
                className="max-sm:min-h-11"
                onClick={() => setUpgradeNote("Clicked: Reload (demo)")}
              >
                Reload
              </Button>
            }
          >
            <Text>{"This usually means one of two things:"}</Text>
            <Text block>
              {
                "- You are in a **private or incognito window**. Some browsers (Firefox, for one) don't let sites store files there. Open Orbit in a normal window.\n- Your browser **blocks site data** for this site, or deletes it when it closes. Allow cookies and site data for this site, then reload."
              }
            </Text>
            <Text variant="small" className="text-gray">
              {"What the browser said: Security error when calling GetDirectory"}
            </Text>
          </Moment>
        </div>
      </Card>

      <Card
        title="Database upgrade states (UpgradeDialog look)"
        subtitle="The real pop-up with made-up props. In the app it covers the whole window and can't be closed until it is finished."
      >
        <div className="space-y-6">
          {[
            { label: "Ask", state: DEMO_ASK },
            { label: "Running", state: DEMO_RUNNING },
            { label: "Done", state: DEMO_DONE },
            { label: "Failed", state: DEMO_FAILED },
            { label: "Waiting for other tabs", state: DEMO_WAITING },
          ].map(({ label, state }) => (
            <div key={label} className="space-y-2">
              <Text variant="caption">{label}</Text>
              <div className="relative h-[640px] w-full overflow-hidden rounded-[12px] border border-line [transform:translateZ(0)]">
                <UpgradeDialog
                  contained
                  state={state}
                  error={state.phase === "failed" ? "Not enough free space on this device." : null}
                  onStart={() => setUpgradeNote("Demo: Proceed clicked")}
                  onDone={() => setUpgradeNote("Demo: Open Orbit clicked")}
                  onRetry={() => setUpgradeNote("Demo: Try again clicked")}
                />
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card
        title="Plan imported (LaunchWarp)"
        subtitle="Rooftop sky with a single kite rising, then it fades into the page."
        actions={
          <Button size="sm" onClick={() => setPlayLaunch((n) => n + 1)}>
            Play
          </Button>
        }
      >
        <div className="relative h-[640px] w-full overflow-hidden rounded-[12px] border border-line [transform:translateZ(0)]">
          <div className="grid h-full place-items-center bg-sheet-2 p-6 text-center">
            <Text className="text-gray">{"Press Play to see the kite rise."}</Text>
          </div>
          {playLaunch > 0 && (
            <LaunchWarp key={`launch-${playLaunch}`} title="My study plan" onDone={() => setPlayLaunch(0)} />
          )}
        </div>
      </Card>

      <Card
        title="Pack loaded (ImportCelebration)"
        subtitle="Rooftop sky with rising paper lanterns, then it fades into the page."
        actions={
          <Button size="sm" onClick={() => setPlayCelebrate((n) => n + 1)}>
            Play
          </Button>
        }
      >
        <div className="relative h-[640px] w-full overflow-hidden rounded-[12px] border border-line [transform:translateZ(0)]">
          <div className="grid h-full place-items-center bg-sheet-2 p-6 text-center">
            <Text className="text-gray">{"Press Play to see the lanterns rise."}</Text>
          </div>
          {playCelebrate > 0 && (
            <ImportCelebration
              key={`celebrate-${playCelebrate}`}
              summary={{ questions: 42, mocks: 2 }}
              onDone={() => setPlayCelebrate(0)}
            />
          )}
        </div>
      </Card>
    </div>
  );
}
