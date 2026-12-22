"use client";
// Getting a day routine into Orbit (docs/PLANS.md §6): copy the AI prompt (lib/prompts/routinePrompt.ts, built from
// the day's tasks, linked questions and mistakes due, and the routine already saved if any), then drop the AI's file
// or paste its reply. Every prompt also carries the user's study style (Study style in the Planner's header). It is checked the moment it lands (`routine.check`: the file's rules, lib/routineFile.ts, and
// which question ids are in the bank), previewed, and saved with `routine.save`, which checks it again.
// Used inline on a day without a routine, and in a dialog to plan a day again (RoutinePlanAgain).

import { useEffect, useState } from "react";
import { Step } from "@/components/dashboard/PlanOnboarding";
import {
  Button,
  Callout,
  CopyButton,
  Dialog,
  FileInput,
  ImportProblems,
  Stat,
  Text,
  TextArea,
  useToast,
} from "@/components/ui";
import { dbCall, useMutation, useQuery } from "@/lib/db/client";
import { dayEnd, type IsoDate } from "@/lib/dates";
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
  replacing: boolean; // a routine is saved on this date already
  onSaved: () => void;
  onCancel?: () => void; // shows a Cancel button (the dialog)
}) {
  const toast = useToast();
  const save = useMutation("routine.save");
  const { data: info } = useQuery("routine.promptData", { date });
  const [files, setFiles] = useState<File[]>([]);
  const [pasted, setPasted] = useState("");
  const [text, setText] = useState("");
  const [check, setCheck] = useState<RoutineParse | null>(null);

  // read the dropped file, or take the pasted text
  useEffect(() => {
    const f = files[0];
    if (!f) return setText(pasted);
    let live = true;
    f.text().then((t) => live && setText(t));
    return () => {
      live = false;
    };
  }, [files, pasted]);

  // check it as soon as it lands (a moment after the last keystroke when pasting)
  useEffect(() => {
    if (!text.trim()) return setCheck(null);
    let live = true;
    const t = setTimeout(() => {
      dbCall("routine.check", { text, date })
        .then((r) => live && setCheck(r))
        .catch((e) => live && setCheck({ routine: null, errors: [String(e)], warnings: [] }));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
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
  const go = async () => {
    const r = await save.run({ text, date });
    if (!r) return;
    if (!r.ok) return setCheck({ routine: null, errors: [r.error], warnings: [] });
    toast(
      replacing
        ? `Routine replaced${r.kept ? `: ${plural(r.kept, "ticked step")} kept` : ""}.`
        : `Routine saved: **${routine?.title}**.`,
      "special",
    );
    setFiles([]);
    setPasted("");
    onSaved();
  };

  const useSample = async () => {
    const sample = await import("@/samples/routines/sample-routine.json");
    setFiles([]);
    setPasted(JSON.stringify({ ...sample.default, date }, null, 2));
  };

  return (
    <div className="grid gap-4">
      <ol className="m-0 grid list-none gap-6 p-0">
        <Step n={1} title={replacing ? "Ask an AI to change it" : "Ask an AI to plan the day"} delay={0} bare>
          <Text variant="muted">
            {replacing
              ? "Copy this prompt into any AI chat and say what changed (you started late, a class was cancelled…). It carries the routine you have now, so the AI moves things around instead of starting over."
              : "Copy this prompt into any AI chat. It carries your plan, the day's tasks, questions and mistakes due. The AI asks a few things about your day first, then writes the routine."}
          </Text>
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton
              text={prompt}
              label="Copy the AI prompt"
              copiedLabel="Copied. Paste it into your AI chat"
              variant="primary"
            />
            {process.env.NODE_ENV === "development" && (
              <Button variant="ghost" size="sm" onClick={useSample}>
                DEV: use the sample routine
              </Button>
            )}
          </div>
          <Text variant="hint">
            **Orbit only knows your study plan.** When the AI asks, tell it the rest of your day too (classes, work,
            chores…), so the timeline fits. Your **study style** from the top of the Planner goes in too.
          </Text>
        </Step>
        <Step n={2} title="Drop the AI's file here, or paste its reply" delay={0} bare>
          <FileInput
            accept=".json,application/json"
            files={files}
            onChange={setFiles}
            title="Drop the routine file here"
            description="Any .json file · checked the moment it lands"
            buttonLabel="Choose the file"
          />
          {!files.length && (
            <TextArea
              aria-label="Or paste the AI's reply here"
              spellCheck={false}
              rows={5}
              className="font-mono text-xs"
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              placeholder='…or paste the reply: { "format": "orbit-routine", "title": "…", "quests": [ … ] }'
            />
          )}
        </Step>
      </ol>

      {check && !routine && <ImportProblems kind="routine" errors={check.errors} fileName={files[0]?.name} />}

      {routine && sum && (
        <div className="grid gap-3.5 rounded-lg border border-line p-4">
          <div>
            <Text className="font-bold">{routine.title}</Text>
            {routine.intro && <Text variant="muted">{routine.intro}</Text>}
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-4">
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
                {check!.warnings.map((w) => (
                  <li key={w}>
                    <Text as="span">{w}</Text>
                  </li>
                ))}
              </ul>
            </Callout>
          )}
          {replacing && (
            <Text variant="hint">
              This replaces the day's routine. Ticks stay on the steps that are still there (same quest id, same step
              number).
            </Text>
          )}
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button variant="primary" disabled={!routine} loading={save.pending} onClick={go}>
          {replacing ? "Replace the routine" : "Save the routine"}
        </Button>
      </div>
    </div>
  );
}

/** "Plan again" (in the Edit with JSON dialog): the same steps in a dialog, for a day that has a routine. */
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
