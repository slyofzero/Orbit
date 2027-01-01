"use client";
// Strict mode for every practice sitting (plan days persist warnings/submitted in DB; other sittings track them in memory).
// Starts on the start card (left of the resting moon, no MoonSeat), runs in full screen with Pause/Submit, warns once on
// leaving (`fullscreenchange`, `visibilitychange`, or `blur` with `hasFocus()` false for >300 ms), and submits on the second.
// An open dialog, picker or calculator never counts as leaving: leaving from one only pauses.

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { QuestionField } from "@/components/question/QuestionField";
import { txt } from "@/components/utils/txt";
import { Button, Callout, Dialog, Heading, StatTile, Text } from "@/components/ui";
import { IconCheck } from "@/components/icons";
import { canFullScreen, enterFullScreen, exitFullScreen, inFullScreen } from "@/components/exam/fullScreen";
import { ALLOWED_WARNINGS } from "@/lib/exam";
import { useMutation } from "@/lib/db/client";
import type { IsoDate } from "@/lib/dates";
import { useStrictWindow } from "@/lib/global";
import type { submitCounts } from "@/lib/strictDay";

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const BLUR_DELAY_MS = 350;

function hasOpenPopup(): boolean {
  if (typeof document === "undefined") return false;
  return Boolean(document.querySelector('dialog[open], [role="dialog"], [aria-modal="true"], [data-calc-open="true"]'));
}

export type StrictMode = ReturnType<typeof useStrictMode>;

/** `day` = plan day persisted in DB, or null (non-day sittings still run strict in memory when `enabled` is true). */
export function useStrictMode(day: IsoDate | null, enabled = day !== null) {
  const leftM = useMutation("question.dayLeft");
  const submitM = useMutation("question.daySubmit");
  const [started, setStarted] = useState(false);
  const [running, setRunning] = useState(false);
  const [over, setOver] = useState<null | "submitted" | "left">(null);
  const [warned, setWarned] = useState(false);
  const [localWarnings, setLocalWarnings] = useState(0);
  const [fullScreenNote, setFullScreenNote] = useState<string | null>(null);
  const watching = useRef(false);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const strict = enabled;

  // Hide the bottom dock and corner buttons only while actively running (start card shows them like the mockup).
  useStrictWindow(strict && running && !over ? "running" : "off");

  const clearBlurTimer = useCallback(() => {
    if (blurTimer.current !== null) {
      clearTimeout(blurTimer.current);
      blurTimer.current = null;
    }
  }, []);

  /** Start, Resume and Return to full screen. If full screen is refused (iPhone), run without it and say so in one line. */
  const begin = async () => {
    clearBlurTimer();
    if (canFullScreen()) {
      const error = await enterFullScreen();
      if (error) {
        setFullScreenNote("Full screen isn't available here, so this runs without it.");
      } else {
        setFullScreenNote(null);
      }
    } else {
      setFullScreenNote("Full screen isn't available here, so this runs without it.");
    }
    watching.current = true;
    setWarned(false);
    setStarted(true);
    setRunning(true);
  };

  /** Starts over after the end (practising the wrong ones again), with no warnings yet. */
  const again = () => {
    setOver(null);
    setLocalWarnings(0);
    return begin();
  };

  const pause = useCallback(() => {
    clearBlurTimer();
    watching.current = false;
    setRunning(false);
    exitFullScreen();
  }, [clearBlurTimer]);

  /** False when it could not be saved: the practice then goes on. */
  const submit = async (): Promise<boolean> => {
    clearBlurTimer();
    watching.current = false;
    if (day) {
      if (!(await submitM.run({ date: day }))) {
        watching.current = true;
        return false;
      }
    }
    setOver("submitted");
    exitFullScreen();
    return true;
  };

  const leftRun = useRef(leftM.run);
  leftRun.current = leftM.run;
  const warningsRef = useRef(localWarnings);
  warningsRef.current = localWarnings;

  const left = useCallback(async () => {
    if (!strict || !watching.current) return;
    clearBlurTimer();
    // Leaving while a dialog/picker/calculator is open only pauses, with no warning.
    if (hasOpenPopup()) {
      pause();
      return;
    }
    watching.current = false;
    if (day) {
      const result = await leftRun.current({ date: day });
      if (result?.submitted != null) {
        setOver("left");
        exitFullScreen();
      } else {
        setLocalWarnings((count) => count + 1);
        setWarned(true);
      }
      return;
    }
    const nextWarnings = warningsRef.current + 1;
    setLocalWarnings(nextWarnings);
    if (nextWarnings > ALLOWED_WARNINGS) {
      setOver("left");
      exitFullScreen();
    } else {
      setWarned(true);
    }
  }, [strict, day, pause, clearBlurTimer]);

  useEffect(() => {
    if (!running || !strict) return;
    const onFullscreen = () => {
      if (!inFullScreen()) void left();
    };
    const onHide = () => {
      if (document.hidden) void left();
    };
    const onBlur = () => {
      clearBlurTimer();
      blurTimer.current = setTimeout(() => {
        if (!document.hasFocus()) void left();
      }, BLUR_DELAY_MS);
    };
    const onFocus = () => clearBlurTimer();

    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    return () => {
      clearBlurTimer();
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
    };
  }, [running, strict, left, clearBlurTimer]);

  useEffect(() => {
    if (!strict) return;
    return () => {
      clearBlurTimer();
      watching.current = false;
      exitFullScreen();
    };
  }, [strict, clearBlurTimer]);

  return {
    strict,
    started,
    running,
    over,
    warned,
    warnings: localWarnings,
    fullScreenNote,
    begin,
    again,
    pause,
    submit,
    submitting: submitM.pending,
  };
}

/** The start and pause card. No MoonSeat: on wide screens it sits left of the resting moon (moonRest). */
export function StrictCover({
  mode,
  title,
  subtitle,
  done,
  total,
  back,
  warnings,
  onLeave,
}: {
  mode: StrictMode;
  warnings: number;
  title: string;
  subtitle?: string;
  done: number;
  total: number;
  back: { href: string; label: string };
  onLeave?: () => void;
}) {
  const router = useRouter();
  const paused = mode.started;
  const usedWarning = warnings >= ALLOWED_WARNINGS || mode.warnings >= ALLOWED_WARNINGS;
  const lead = paused
    ? `${done} of ${total} answered. The questions are hidden and the clock is stopped. Take your time.`
    : `${plural(total, "question")}${subtitle ? `, ${subtitle}` : ""}, in strict mode.`;

  return (
    <div className="mt-[calc(max(0px,38dvh-230px)+48px)] px-4 pb-10 max-[899px]:mt-12">
      <section className="night-card relative mx-auto w-full max-w-[680px] overflow-hidden rounded-[22px] bg-sheet/93 px-[42px] pt-9 pb-8 shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--ink)_13%,transparent),0_14px_26px_#0000002e] max-[899px]:rounded-[18px] max-[899px]:px-5 max-[899px]:pt-[26px] max-[899px]:pb-6">
        <QuestionField />
        <div className="relative">
          <div>
            <Heading level={1} className="text-[28px]! leading-[1.12]! text-ink">
              {paused ? "Practice paused" : title}
            </Heading>
            <Text className="mt-2 mb-4 text-gray!">{lead}</Text>
          </div>

          <ul className="my-3.5 grid list-disc gap-1.5 pl-5 text-base leading-[1.5] text-ink">
            <li>It runs in full screen, with the music and the rooftop turned down.</li>
            <li>
              {txt(
                usedWarning
                  ? "Leaving without **Pause** (Escape, another tab or another window) gives you no more warnings. The practice is submitted as it stands."
                  : "Leaving without **Pause** (Escape, another tab or another window) gives you one warning. After that, the practice is submitted as it stands.",
              )}
            </li>
            <li>
              You can still edit, fix, suspend and bookmark questions. Leaving from one of those pop-ups only pauses.
            </li>
          </ul>

          {mode.fullScreenNote && (
            <Text variant="small" className="text-gray">
              {mode.fullScreenNote}
            </Text>
          )}

          <div className="mt-[22px] flex flex-wrap gap-2.5">
            <Button variant="primary" onClick={mode.begin}>
              {paused ? "Resume practice" : done > 0 ? "Continue practice" : "Start practice"}
            </Button>
            {paused && onLeave ? (
              <Button
                variant="soft"
                onClick={() => {
                  onLeave();
                  router.push(back.href);
                }}
                className="shadow-none!"
              >
                Leave for now
              </Button>
            ) : (
              <Button variant="soft" href={back.href} className="shadow-none!">
                {paused ? "Leave for now" : `Back to ${back.label.toLowerCase()}`}
              </Button>
            )}
          </div>

          {paused && (
            <Text variant="small" className="mt-[18px]">
              Leaving keeps your checked answers. Questions you opened without answering are marked as skipped and
              locked when you come back.
            </Text>
          )}
        </div>
      </section>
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
      <Callout tone="caution" title="That was your only warning.">
        If you leave like that once more, this practice is **submitted as it stands**. To step away, press **Pause**
        first.
      </Callout>
      <Text>The clock of the question on screen is still running.</Text>
    </Dialog>
  );
}

export function SubmitDialog({
  open,
  onClose,
  mode,
  counts,
  isDay = true,
  onJump,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  mode: StrictMode;
  counts: ReturnType<typeof submitCounts>;
  isDay?: boolean;
  onJump: (index: number) => void;
  onSubmit: () => void;
}) {
  const next = counts.unopened[0];
  const unopened = counts.unopened.length;
  const answered = counts.right + counts.wrong;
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
          <Button variant="primary" icon={<IconCheck />} loading={mode.submitting} onClick={onSubmit}>
            Submit practice
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-3 gap-3 max-[420px]:gap-2">
        <StatTile value={answered} label="answered" tone="green" />
        <StatTile value={counts.skipped} label="skipped" tone="amber" />
        <StatTile value={unopened} label="not seen yet" tone="accent" />
      </div>
      {answered > 0 && <Text>{`Of the ones you answered, ${counts.right} right and ${counts.wrong} wrong.`}</Text>}
      {unopened > 0 && (
        <Text>
          {`**Submitting marks the ${plural(unopened, "question")} you haven't seen as skipped too.** They don't count against your accuracy or your average time.`}
        </Text>
      )}
      <Text>
        {isDay && counts.skipped + unopened > 0
          ? "Skipped questions stay pending on the day, and show up in Mistakes."
          : "This ends the practice."}
      </Text>
    </Dialog>
  );
}
