"use client";
// Routine → Edit the routine with JSON: changes one part of the day's routine without replacing it.
// Uses the shared AiSteps component with a Part to change dropdown, Download JSON, live validation,
// preview of changes, and Undo after applying.

import { useEffect, useMemo, useRef, useState } from "react";
import { AiSteps, Button, Callout, Dialog, Dropdown, Pill, Text, useToast, type PillTone } from "@/components/ui";
import { minutesInto } from "@/components/routine/RoutineImport";
import { dayEnd, type IsoDate } from "@/lib/dates";
import { dbCall, useMutation, useQuery } from "@/lib/db/client";
import type { ResultOf } from "@/lib/db/queries";
import { downloadText } from "@/lib/download";
import { routineEditPrompt } from "@/lib/prompts/routineEditPrompt";
import { routineEditFile, type RoutineEditScope, type RoutineEditSummary } from "@/lib/routineEdit";
import { clockTime, type Routine } from "@/lib/routineFile";

type Check = ResultOf<"routine.checkEdit">;
const CLOSE_MS = 200;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

const STATE: Record<RoutineEditSummary["quests"][number]["state"], { label: string; tone: PillTone }> = {
  changed: { label: "Changed", tone: "accent" },
  added: { label: "New quest", tone: "green" },
  removed: { label: "Deleted", tone: "red" },
};

function scopeToValue(scope: RoutineEditScope): string {
  if (scope.kind === "all") return "all";
  if (scope.kind === "timeline") return "timeline";
  if (scope.kind === "quest") return `quest:${scope.quest}`;
  return `step:${scope.quest}:${scope.step}`;
}

function valueToScope(value: string, routine: Routine): RoutineEditScope {
  if (value === "timeline") return { kind: "timeline" };
  if (value.startsWith("quest:")) {
    const id = value.slice(6);
    if (routine.quests.some((quest) => quest.id === id)) return { kind: "quest", quest: id };
  }
  if (value.startsWith("step:")) {
    const parts = value.slice(5).split(":");
    const step = Number(parts.pop());
    const id = parts.join(":");
    const quest = routine.quests.find((item) => item.id === id);
    if (quest && Number.isInteger(step) && quest.steps[step]) return { kind: "step", quest: id, step };
  }
  return { kind: "all" };
}

function Preview({ check }: { check: Extract<Check, { ok: true }> }) {
  const summary = check.summary;
  return (
    <div className="grid gap-3 rounded-[12px] border border-line bg-sheet-2/40 p-4 shadow-[inset_3px_0_0_var(--green)]">
      <Text className="font-semibold">What changes</Text>
      {summary.day.length > 0 && <Text variant="small">{`The day: ${summary.day.join(", ")}`}</Text>}
      {summary.quests.map((quest, index) => (
        <div key={index} className="grid gap-1.5 rounded-[10px] bg-sheet px-3.5 py-2.5">
          <span className="flex flex-wrap items-center gap-2">
            <Text as="span" className="min-w-0 font-semibold">
              {quest.title}
            </Text>
            <Pill tone={STATE[quest.state].tone}>{STATE[quest.state].label}</Pill>
          </span>
          <ul className="m-0 grid gap-0.5 pl-5">
            {quest.changes.map((change, changeIndex) => (
              <li key={changeIndex}>
                <Text as="span" variant="small">
                  {change}
                </Text>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {summary.timeline && (
        <Text variant="small">
          {`The timeline changes: ${plural(summary.timeline.slots, "time slot")} (${summary.timeline.before} before).`}
        </Text>
      )}
      {summary.ticksLost > 0 && (
        <Callout tone="caution" title={`${plural(summary.ticksLost, "ticked step")} will be taken out`}>
          The tick goes with it. The ticks on every other step stay.
        </Callout>
      )}
      {check.warnings.length > 0 && (
        <Callout tone="info" title="Check before you apply">
          <ul className="m-0 grid gap-1 pl-5">
            {check.warnings.map((warning) => (
              <li key={warning}>
                <Text as="span">{warning}</Text>
              </li>
            ))}
          </ul>
        </Callout>
      )}
    </div>
  );
}

/** Render only while open, so each opening starts fresh. */
export function RoutineEditDialog({
  date,
  today,
  routine,
  savedAt,
  initial,
  onClose,
  onPlanAgain,
}: {
  date: IsoDate;
  today: IsoDate;
  routine: Routine;
  savedAt: number;
  initial: RoutineEditScope;
  onClose: () => void;
  onPlanAgain: () => void;
}) {
  const toast = useToast();
  const { data: info } = useQuery("routine.promptData", { date });
  const apply = useMutation("routine.applyEdit");
  const undo = useMutation("routine.undoEdit");
  const [open, setOpen] = useState(true);
  const [partValue, setPartValue] = useState(() => scopeToValue(initial));
  const [text, setText] = useState("");
  const [check, setCheck] = useState<Check | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const scope = useMemo(() => valueToScope(partValue, routine), [partValue, routine]);

  const options = useMemo(() => {
    const list: { value: string; label: string }[] = [
      { value: "all", label: "Whole routine" },
      { value: "timeline", label: "Timeline" },
    ];
    for (const quest of routine.quests) {
      list.push({ value: `quest:${quest.id}`, label: `Quest: ${quest.title}` });
      quest.steps.forEach((step, index) => {
        list.push({ value: `step:${quest.id}:${index}`, label: `Step: ${step.title} (${quest.title})` });
      });
    }
    return list;
  }, [routine]);

  const close = () => {
    setOpen(false);
    setTimeout(onClose, CLOSE_MS);
  };
  const planAgain = () => {
    close();
    setTimeout(onPlanAgain, CLOSE_MS);
  };

  useEffect(() => {
    setCheck(null);
    if (!text.trim()) return;
    let live = true;
    const timer = setTimeout(() => {
      dbCall("routine.checkEdit", { text, date })
        .then((result) => live && setCheck(result))
        .catch((err) => live && setCheck({ ok: false, errors: [String(err)] }));
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [text, date, savedAt]);

  useEffect(() => {
    if (check) resultRef.current?.scrollIntoView({ block: "nearest" });
  }, [check]);

  const prompt = () =>
    info
      ? routineEditPrompt(
          { date, today, now: date === today ? clockTime(minutesInto(today)) : null, dayEnd: dayEnd(), ...info },
          scope,
        )
      : "";

  const download = () =>
    downloadText(`routine-edit-${date}.json`, JSON.stringify(routineEditFile(routine, date, savedAt, scope), null, 2));

  const submit = async () => {
    const result = await apply.run({ text, date });
    if (!result) return;
    if (!result.ok) {
      setCheck(result);
      return;
    }
    toast("Routine updated.", "success", {
      label: "Undo",
      onClick: async () => {
        const back = await undo.run({ previous: result.previous, savedAt: result.savedAt });
        if (back === false) toast("Couldn't undo: the routine has changed since.", "error");
      },
    });
    close();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      size="wide"
      title="Edit the routine with JSON"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Text variant="hint">Want a completely new routine?</Text>
            <Button variant="ghost" size="sm" disabled={apply.pending} onClick={planAgain}>
              Plan again
            </Button>
          </div>
          <div className="ml-auto flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!check?.ok || check.summary.nothing}
              loading={apply.pending}
              onClick={submit}
            >
              Apply changes
            </Button>
          </div>
        </div>
      }
    >
      <AiSteps
        giveText="Pick the part to change, then say what you want: another video, new times, one more step. Ticks stay on their steps."
        prompt={prompt}
        file={{ label: "Download JSON", onDownload: download }}
        hint='Editing by hand? Keep each step&apos;s `"was"` number: it keeps your ticks on the right steps. A new step has no `"was"`; a step you remove from the list is taken out.'
        pasteText="It is checked the moment it lands. Nothing is saved until you press Apply changes."
        value={text}
        onChange={setText}
        placeholder='{ "format": "orbit-routine-edit", "quests": [ … ] }'
        result={
          check && (
            <div ref={resultRef}>
              {!check.ok && (
                <div role="alert">
                  <Callout tone="warn" title="Can't apply this edit yet">
                    <ul className="m-0 grid gap-1 pl-5">
                      {check.errors.map((error) => (
                        <li key={error}>
                          <Text as="span">{error}</Text>
                        </li>
                      ))}
                    </ul>
                  </Callout>
                </div>
              )}
              {check.ok && check.summary.nothing && (
                <Callout tone="info" title="Nothing to change">
                  This file matches the routine as it is.
                </Callout>
              )}
              {check.ok && !check.summary.nothing && <Preview check={check} />}
            </div>
          )
        }
      >
        <Dropdown label="Part to change" value={partValue} onChange={setPartValue} options={options} />
      </AiSteps>
    </Dialog>
  );
}
