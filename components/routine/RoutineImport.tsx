"use client";
// Getting a day routine into Orbit (docs/PLANS.md §6) using the shared AiSteps flow: copy the AI prompt
// (lib/prompts/routinePrompt.ts), paste its reply or choose a .json file, preview it, and save with `routine.save`.
// Used inside RoutineEmpty's dialog and RoutinePlanAgain.

import { useEffect, useState } from "react";
import { AiSteps, Button, Callout, Dialog, ImportProblems, Stat, Text, useToast } from "@/components/ui";
import { dbCall, useMutation, useQuery } from "@/lib/db/client";
import { dayEnd, type IsoDate } from "@/lib/dates";
import { downloadText } from "@/lib/download";
import { routinePrompt } from "@/lib/prompts/routinePrompt";
import { clockTime, hoursMinutes, routineSummary, type RoutineParse } from "@/lib/routineFile";

/** Minutes since `today`'s midnight IST; keeps counting past midnight, like the plan's day (1 AM = 25:00). */
export function minutesInto(today: IsoDate): number {
  return Math.floor((Date.now() - Date.parse(`${today}T00:00:00+05:30`)) / 60_000);
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function RoutineImport({
  date,
  today,
  replacing,
  onSaved,
  onCancel,
}: {
  date: IsoDate;
  today: IsoDate;
  replacing: boolean;
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const toast = useToast();
  const save = useMutation("routine.save");
  const { data: info } = useQuery("routine.promptData", { date });
  const [text, setText] = useState("");
  const [check, setCheck] = useState<RoutineParse | null>(null);

  useEffect(() => {
    if (!text.trim()) {
      setCheck(null);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      dbCall("routine.check", { text, date })
        .then((result) => live && setCheck(result))
        .catch((err) => live && setCheck({ routine: null, errors: [String(err)], warnings: [] }));
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [text, date]);

  const prompt = () =>
    info
      ? routinePrompt({
          date,
          today,
          now: date === today ? clockTime(minutesInto(today)) : null,
          dayEnd: dayEnd(),
          ...info,
        })
      : "";

  const routine = check?.routine ?? null;
  const sum = routine ? routineSummary(routine) : null;

  const submit = async () => {
    const result = await save.run({ text, date });
    if (!result) return;
    if (!result.ok) {
      setCheck({ routine: null, errors: [result.error], warnings: [] });
      return;
    }
    toast(
      replacing
        ? `Routine replaced${result.kept ? `: ${plural(result.kept, "ticked step")} kept` : ""}.`
        : `Routine saved: **${routine?.title}**.`,
      "special",
    );
    setText("");
    onSaved();
  };

  const useSample = async () => {
    const sample = await import("@/samples/routines/sample-routine.json");
    setText(JSON.stringify({ ...sample.default, date }, null, 2));
  };

  const downloadPrompt = () => {
    const body = prompt();
    if (body) downloadText(`routine-prompt-${date}.txt`, body);
  };

  return (
    <div className="grid gap-5">
      <AiSteps
        giveText={
          replacing
            ? "Paste it into any AI chat and say what changed: you started late, a class was cancelled. It carries the routine you have now."
            : "Paste it into any AI chat. It carries the day's tasks, questions, mistakes due and your study style. The AI asks about your day, then writes the routine."
        }
        prompt={prompt}
        file={replacing ? { label: "Download prompt", onDownload: downloadPrompt } : undefined}
        hint="**Orbit only knows your study plan.** When the AI asks, tell it the rest of your day too (classes, work, chores…), so the timeline fits. Your **study style** goes in too."
        pasteText={
          replacing
            ? "It is checked the moment it lands. Nothing is saved until you press Replace the routine."
            : "It is checked the moment it lands. Nothing is saved until you press Save the routine."
        }
        value={text}
        onChange={setText}
        placeholder='{ "format": "orbit-routine", "title": "…", "quests": [ … ] }'
        result={
          <div className="grid gap-3">
            {process.env.NODE_ENV === "development" && (
              <div>
                <Button variant="ghost" size="sm" onClick={useSample}>
                  DEV: use the sample routine
                </Button>
              </div>
            )}

            {check && !routine && <ImportProblems kind="routine" errors={check.errors} />}

            {routine && sum && (
              <div className="grid gap-3.5 rounded-[12px] border border-line bg-sheet-2/40 p-4">
                <div>
                  <Text className="font-semibold">{routine.title}</Text>
                  {routine.intro && <Text variant="muted">{routine.intro}</Text>}
                </div>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(100px,1fr))] gap-4">
                  <Stat value={sum.quests} label="quests" />
                  <Stat value={sum.steps} label="steps" />
                  <Stat value={sum.questions} label="questions" />
                  <Stat value={hoursMinutes(sum.minutes)} label="planned work" />
                  {sum.extra > 0 && <Stat value={hoursMinutes(sum.extra)} label="extra work" />}
                  <Stat value={sum.slots} label="time slots" />
                </div>
                {check!.warnings.length > 0 && (
                  <Callout tone="info" title="Good to know">
                    <ul className="m-0 grid gap-1 pl-5">
                      {check!.warnings.map((warning) => (
                        <li key={warning}>
                          <Text as="span">{warning}</Text>
                        </li>
                      ))}
                    </ul>
                  </Callout>
                )}
                {replacing && (
                  <Text variant="hint">
                    This replaces the day's routine. Ticks stay on the steps that are still there (same quest id, same
                    step number).
                  </Text>
                )}
              </div>
            )}
          </div>
        }
      />

      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button variant="primary" disabled={!routine} loading={save.pending} onClick={submit}>
          {replacing ? "Replace the routine" : "Save the routine"}
        </Button>
      </div>
    </div>
  );
}

/** "Plan the day again": the same AiSteps flow inside a dialog, for a day that already has a routine. */
export function RoutinePlanAgain({
  open,
  onClose,
  date,
  today,
}: {
  open: boolean;
  onClose: () => void;
  date: IsoDate;
  today: IsoDate;
}) {
  return (
    <Dialog open={open} onClose={onClose} size="wide" title="Plan the day again">
      {open && <RoutineImport date={date} today={today} replacing onSaved={onClose} onCancel={onClose} />}
    </Dialog>
  );
}
