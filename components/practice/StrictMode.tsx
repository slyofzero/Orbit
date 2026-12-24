"use client";
// Strict mode of a plan day's practice page (docs/PLANS.md §2d; rules in lib/strictDay.ts), the parts around the
// questions: `useStrictMode` (full screen, pause, warnings, submitting), `StrictCover` (the start and the pause screen:
// it takes the questions' place, so nothing of them can be read), `LeftDialog` (full screen was left without pausing)
// and `SubmitDialog`. The Sitting itself is components/practice/PracticeSession.tsx.
// Like a full-screen mock test: leaving full screen, switching tab or minimising warns once, and the next time ends it,
// which here means the day is submitted as it stands. A browser with no full screen at all (iPhone) runs it without.

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Callout, Card, Dialog, Heading, Rich, StatTile, Text } from "@/components/ui";
import { IconCheck, IconFullscreen, IconPause, IconPlay } from "@/components/icons";
import { canFullScreen, enterFullScreen, exitFullScreen, inFullScreen } from "@/components/exam/fullScreen";
import { ALLOWED_WARNINGS } from "@/lib/exam";
import { useMutation } from "@/lib/db/client";
import type { IsoDate } from "@/lib/dates";
import { useStrictWindow } from "@/lib/global";
import type { submitCounts } from "@/lib/strictDay";

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export type StrictMode = ReturnType<typeof useStrictMode>;

/** `day` = the plan day practised strictly, or null (every other sitting: nothing here does anything). */
export function useStrictMode(day: IsoDate | null) {
  const leftM = useMutation("question.dayLeft");
  const submitM = useMutation("question.daySubmit");
  const [started, setStarted] = useState(false);
  const [running, setRunning] = useState(false);
  const [over, setOver] = useState<null | "submitted" | "left">(null); // "left" = submitted by leaving full screen again
  const [warned, setWarned] = useState(false); // the "You left full screen" dialog shows
  const [problem, setProblem] = useState<string | null>(null);
  const watching = useRef(false); // false while paused, submitting or already warned, set before full screen changes
  const strict = day !== null;
  useStrictWindow(!strict || over ? "off" : running ? "running" : started ? "paused" : "held");

  /** Start, Resume and Return to full screen: must run inside a click. */
  const begin = async () => {
    if (canFullScreen()) {
      const error = await enterFullScreen();
      setProblem(error);
      if (error) return;
    }
    watching.current = true;
    setWarned(false);
    setStarted(true);
    setRunning(true);
  };
  const pause = () => {
    watching.current = false;
    setRunning(false);
    exitFullScreen();
  };
  const submit = async () => {
    if (!day) return;
    watching.current = false;
    if (!(await submitM.run({ date: day }))) {
      watching.current = true; // it wasn't saved (a toast says so): still running
      return;
    }
    setOver("submitted");
    exitFullScreen();
  };

  const leftRun = useRef(leftM.run);
  leftRun.current = leftM.run;
  const left = useCallback(async () => {
    if (!day || !watching.current) return;
    watching.current = false;
    const r = await leftRun.current({ date: day });
    if (r?.submitted != null) {
      setOver("left");
      exitFullScreen();
    } else setWarned(true);
  }, [day]);
  useEffect(() => {
    if (!running) return;
    const onChange = () => {
      if (!inFullScreen()) void left();
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") void left();
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [running, left]);

  // Going to another page (the browser's Back button) mustn't leave the app in full screen.
  useEffect(() => {
    if (!strict) return;
    return () => {
      watching.current = false;
      exitFullScreen();
    };
  }, [strict]);

  return { strict, started, running, over, warned, problem, begin, pause, submit, submitting: submitM.pending };
}

const RULES = `- It runs in **full screen**. Leaving it any other way than **Pause** (Esc, another tab or window) gives you ${plural(ALLOWED_WARNINGS, "warning")}; the next time, the practice is **submitted as it stands**.
- **Pause** whenever you need to: the clock stops and the questions are hidden until you resume.
- **Submit** when you are done, even with questions left. After that you can go through them freely, with **Show answer** on the ones without an answer.`;

/** The start screen, and the pause screen once it has started. */
export function StrictCover({
  mode,
  title,
  done,
  total,
  back,
  warnings,
}: {
  mode: StrictMode;
  /** warnings this day already had */
  warnings: number;
  title: string;
  done: number;
  total: number;
  back: { href: string; label: string };
}) {
  const paused = mode.started;
  return (
    <div className="grid min-h-[calc(100dvh-134px)] place-items-center min-[761px]:-mb-[46px] min-[761px]:min-h-[calc(100dvh-68px)]">
      <Card className="w-full max-w-[640px]">
        <div className="grid gap-4 p-1">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent [&>svg]:size-6">
              {paused ? <IconPause /> : <IconFullscreen />}
            </span>
            <div>
              <Heading level={1} className="text-[1.5rem]">
                {paused ? "Practice paused" : title}
              </Heading>
              <Text variant="hint">{`${paused ? `${title} · ` : ""}${done} of ${total} answered`}</Text>
            </div>
          </div>
          {paused ? (
            <Text>
              {
                "The questions are hidden and the clock is stopped. Take your time, then **resume** to go back to full screen, right where you were."
              }
            </Text>
          ) : (
            <Rich block text={RULES} />
          )}
          {!paused && warnings >= ALLOWED_WARNINGS && (
            <Callout tone="caution" title="you have already used this day's warning.">
              Leave full screen once more without pausing and the practice is **submitted as it stands**.
            </Callout>
          )}
          {mode.problem && <Text variant="error">{mode.problem}</Text>}
          <div className="flex flex-wrap gap-2.5">
            <Button variant="primary" icon={<IconPlay />} onClick={mode.begin}>
              {paused ? "Resume practice" : done > 0 ? "Continue practice" : "Start practice"}
            </Button>
            <Button variant="soft" href={back.href}>
              {paused ? `Leave for now, to ${back.label}` : `Back to ${back.label}`}
            </Button>
          </div>
          {paused && (
            <Text variant="small">
              Leaving keeps your answers. The day stays unsubmitted, so its questions open in strict mode again.
            </Text>
          )}
        </div>
      </Card>
    </div>
  );
}

export function LeftDialog({ mode }: { mode: StrictMode }) {
  return (
    <Dialog
      open={mode.warned && !mode.over}
      shake
      onClose={mode.begin}
      title="You left full screen"
      footer={
        <Button variant="danger" onClick={mode.begin}>
          Return to full screen now
        </Button>
      }
    >
      <Callout tone="caution" title="this was your last warning.">
        {
          "Leave full screen like that once more and this practice is **submitted as it stands**. To step away, press **Pause** first."
        }
      </Callout>
      <Text>The clock of the question on screen is still running.</Text>
      {mode.problem && <Text variant="error">{mode.problem}</Text>}
    </Dialog>
  );
}

export function SubmitDialog({
  open,
  onClose,
  mode,
  counts,
  onJump,
}: {
  open: boolean;
  onClose: () => void;
  mode: StrictMode;
  counts: ReturnType<typeof submitCounts>;
  onJump: (index: number) => void;
}) {
  const next = counts.unopened[0];
  const unopened = counts.unopened.length;
  const left = counts.skipped + unopened;
  return (
    <Dialog
      open={open && !mode.over}
      onClose={onClose}
      title="Submit this practice?"
      footer={
        <>
          {next === undefined ? (
            <Button variant="ghost" onClick={onClose}>
              Keep practising
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => onJump(next)}>
              {`Go to question ${next + 1}`}
            </Button>
          )}
          <Button variant="primary" icon={<IconCheck />} loading={mode.submitting} onClick={mode.submit}>
            Submit practice
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-[repeat(auto-fit,minmax(100px,1fr))] gap-3">
        <StatTile value={counts.right} label="right" tone="green" />
        <StatTile value={counts.wrong} label="wrong" tone="amber" />
        <StatTile value={counts.skipped} label="skipped" />
        {unopened > 0 && <StatTile value={unopened} label="not opened" tone="accent" />}
      </div>
      {unopened > 0 && (
        <Text>{`**You haven't opened ${plural(unopened, "question")} yet.** You can still submit.`}</Text>
      )}
      <Text>
        {left
          ? "This ends strict mode. The questions without an answer stay pending on the day; you can see their answers, or come back and answer them."
          : "This ends strict mode. You can then go through the questions freely."}
      </Text>
    </Dialog>
  );
}
