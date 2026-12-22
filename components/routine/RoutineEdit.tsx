"use client";
// Planner → Routine → Edit with JSON (docs/PLANS.md §5f): changes one part of the day's routine without replacing it.
// Step 1: pick the part (Whole routine, Timeline or Quests; Quests asks which quest, then which step), then copy an AI prompt that carries it as an
// "orbit-routine-edit" file (lib/routineEdit.ts, lib/prompts/routineEditPrompt.ts) or download the file to change by
// hand. Step 2: paste or drop the edited file; it is checked against the saved routine as it lands
// (routine.checkEdit) and a preview lists what changes. Nothing is saved until Apply (routine.applyEdit), which moves
// every tick with its step and has Undo (routine.undoEdit). Editing with forms instead of JSON is issue #200.
// "Plan again" at the bottom closes this and opens RoutinePlanAgain, which replaces the whole routine.

import { useEffect, useRef, useState } from "react";
import {
  Button,
  Callout,
  CopyButton,
  Dialog,
  Dropdown,
  FileInput,
  Pill,
  Segmented,
  Text,
  TextArea,
  useToast,
  type PillTone,
  type Segment,
} from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { Step } from "@/components/dashboard/PlanOnboarding";
import { minutesInto } from "@/components/routine/RoutineImport";
import { dayEnd, type IsoDate } from "@/lib/dates";
import { dbCall, useMutation, useQuery } from "@/lib/db/client";
import type { ResultOf } from "@/lib/db/queries";
import { downloadText } from "@/lib/download";
import { routineEditPrompt } from "@/lib/prompts/routineEditPrompt";
import { routineEditFile, type RoutineEditScope, type RoutineEditSummary } from "@/lib/routineEdit";
import { clockTime, type Routine } from "@/lib/routineFile";

type Check = ResultOf<"routine.checkEdit">;
const CLOSE_MS = 200; // Dialog's fade-out
// The dialog keeps one height whatever is picked: this part scrolls, the title and the buttons stay in place. The
// px taken off the window's height are the title, the buttons (two rows on a phone) and the dialog's margins.
const BODY_HEIGHT = "h-[min(560px,calc(100vh-270px))] min-[600px]:h-[min(560px,calc(100vh-220px))]";
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

type Area = "all" | "timeline" | "quests";
const AREAS: Segment<Area>[] = [
  { value: "all", label: "Whole routine" },
  { value: "timeline", label: "Timeline" },
  { value: "quests", label: "Quests" },
];
const WHOLE = "whole"; // the step dropdown's "The whole quest"; its other values are step indexes

const STATE: Record<RoutineEditSummary["quests"][number]["state"], { label: string; tone: PillTone }> = {
  changed: { label: "Changed", tone: "accent" },
  added: { label: "New quest", tone: "green" },
  removed: { label: "Deleted", tone: "red" },
};

/** What the file would change, before anything is saved. */
function Preview({ check }: { check: Extract<Check, { ok: true }> }) {
  const s = check.summary;
  return (
    <div className="grid gap-3.5 rounded-lg border border-line glass-card p-4 shadow-[inset_3px_0_0_var(--green)]">
      <Text className="font-bold">What changes</Text>
      {s.day.length > 0 && <Text variant="small">{`The day: ${s.day.join(", ")}`}</Text>}
      {s.quests.map((q, i) => (
        <div key={i} className="grid gap-1.5 rounded-[14px] bg-sheet px-3.5 py-2.5">
          <span className="flex flex-wrap items-center gap-2">
            <Text as="span" className="min-w-0 font-bold">
              {q.title}
            </Text>
            <Pill tone={STATE[q.state].tone}>{STATE[q.state].label}</Pill>
          </span>
          <ul className="m-0 grid gap-0.5 pl-5">
            {q.changes.map((c, j) => (
              <li key={j}>
                <Text as="span" variant="small">
                  {c}
                </Text>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {s.timeline && (
        <Text variant="small">
          {`The timeline changes: ${plural(s.timeline.slots, "time slot")} (${s.timeline.before} before).`}
        </Text>
      )}
      {s.ticksLost > 0 && (
        <Callout tone="caution" title={`${plural(s.ticksLost, "ticked step")} will be taken out`}>
          The tick goes with it. The ticks on every other step stay.
        </Callout>
      )}
      {check.warnings.length > 0 && (
        <Callout tone="info" title="Check before you apply">
          <ul className="m-0 grid gap-1 pl-5">
            {check.warnings.map((w) => (
              <li key={w}>
                <Text as="span">{w}</Text>
              </li>
            ))}
          </ul>
        </Callout>
      )}
    </div>
  );
}

/** Render it only while open, so each opening starts fresh. */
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
  initial: RoutineEditScope; // the part picked when it opens
  onClose: () => void; // the dialog has faded out
  onPlanAgain: () => void; // replace the whole routine instead; called once this dialog has faded out
}) {
  const toast = useToast();
  const { data: info } = useQuery("routine.promptData", { date });
  const apply = useMutation("routine.applyEdit");
  const undo = useMutation("routine.undoEdit");
  const [open, setOpen] = useState(true);
  const [area, setArea] = useState<Area>(
    initial.kind === "all" || initial.kind === "timeline" ? initial.kind : "quests",
  );
  const [questId, setQuestId] = useState<string | null>("quest" in initial ? initial.quest : null);
  const [stepPick, setStepPick] = useState(initial.kind === "step" ? String(initial.step) : WHOLE);
  const [files, setFiles] = useState<File[]>([]);
  const [pasted, setPasted] = useState("");
  const [text, setText] = useState(""); // the text being checked (pasted, or the dropped file's)
  const [check, setCheck] = useState<Check | null>(null);
  const result = useRef<HTMLDivElement>(null);
  const close = () => {
    setOpen(false);
    setTimeout(onClose, CLOSE_MS);
  };
  const planAgain = () => {
    close();
    setTimeout(onPlanAgain, CLOSE_MS);
  };

  // the file to check: a dropped file wins over pasted text
  useEffect(() => {
    let live = true;
    if (files[0]) void files[0].text().then((t) => live && setText(t));
    else setText(pasted);
    return () => {
      live = false;
    };
  }, [files, pasted]);

  // check it as it lands (a short pause while typing)
  useEffect(() => {
    setCheck(null); // never leave Apply on for a text that hasn't been checked
    if (!text.trim()) return;
    let live = true;
    const t = setTimeout(() => {
      dbCall("routine.checkEdit", { text, date })
        .then((r) => live && setCheck(r))
        .catch((e) => live && setCheck({ ok: false, errors: [String(e)] }));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [text, date, savedAt]);

  // bring the result into view when it lands: it is below the fold, while Apply is always in reach
  useEffect(() => {
    if (check) result.current?.scrollIntoView({ block: "nearest" });
  }, [check]);

  const quest = routine.quests.find((q) => q.id === questId);
  const step = stepPick !== WHOLE && quest?.steps[Number(stepPick)] ? Number(stepPick) : null;
  // null: Quests is on, but no quest is picked yet
  const scope: RoutineEditScope | null =
    area !== "quests"
      ? { kind: area }
      : !quest
        ? null
        : step === null
          ? { kind: "quest", quest: quest.id }
          : { kind: "step", quest: quest.id, step };
  const prompt = () =>
    info && scope
      ? routineEditPrompt(
          { date, today, now: date === today ? clockTime(minutesInto(today)) : null, dayEnd: dayEnd(), ...info },
          scope,
        )
      : "";
  const download = () =>
    scope &&
    downloadText(`routine-edit-${date}.json`, JSON.stringify(routineEditFile(routine, date, savedAt, scope), null, 2));

  const go = async () => {
    const r = await apply.run({ text, date });
    if (!r) return; // the hook already showed the error
    if (!r.ok) return setCheck(r);
    toast("Routine updated.", "success", {
      label: "Undo",
      onClick: async () => {
        const back = await undo.run({ previous: r.previous, savedAt: r.savedAt });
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
              onClick={go}
            >
              Apply changes
            </Button>
          </div>
        </div>
      }
    >
      <div className={cx("-mx-5 grid content-start gap-4 overflow-y-auto px-5 py-1", BODY_HEIGHT)}>
        <ol className="m-0 grid list-none gap-6 p-0">
          <Step n={1} title="Pick the part to change" delay={0} bare>
            <Text variant="muted">
              Copy the prompt into any AI chat and say what to change (add a quest or a step, swap a video, new key
              ideas or self-checks, other times), or download the JSON and edit it yourself. Everything you don't change
              stays as it is.
            </Text>
            <div>
              <Segmented label="Part of the routine" segments={AREAS} value={area} onChange={setArea} />
            </div>
            {area === "quests" && (
              <Dropdown
                label="Which quest do you want to edit?"
                placeholder="Choose a quest…"
                value={quest?.id ?? null}
                onChange={(id) => {
                  setQuestId(id);
                  if (id !== questId) setStepPick(WHOLE);
                }}
                options={routine.quests.map((q, i) => ({ value: q.id, label: `${i + 1}. ${q.title}` }))}
              />
            )}
            {area === "quests" && quest && (
              <Dropdown
                label="Which step?"
                value={step === null ? WHOLE : String(step)}
                onChange={setStepPick}
                options={[
                  { value: WHOLE, label: "The whole quest" },
                  ...quest.steps.map((s, i) => ({ value: String(i), label: `Step ${i + 1}: ${s.title}` })),
                ]}
              />
            )}
            {scope && (
              <>
                <div className="flex flex-wrap gap-2">
                  <CopyButton
                    variant="primary"
                    text={prompt}
                    label="Copy the AI prompt"
                    copiedLabel="Copied. Paste it into your AI chat"
                  />
                  <Button variant="soft" onClick={download}>
                    Download JSON
                  </Button>
                </div>
                <Text variant="hint">
                  Editing by hand? Keep each step's `"was"` number: it keeps your ticks on the right steps. A new step
                  has no `"was"`; a step you remove from the list is taken out.
                </Text>
              </>
            )}
          </Step>
          <Step n={2} title="Drop the edited JSON here, or paste it" delay={0} bare>
            <FileInput
              accept=".json,application/json"
              files={files}
              onChange={setFiles}
              title="Drop the edited file here"
              description="Checked the moment it lands · nothing is saved until you press Apply"
              buttonLabel="Choose the file"
            />
            {!files.length && (
              <TextArea
                aria-label="Or paste the edited JSON here"
                spellCheck={false}
                rows={6}
                className="font-mono text-xs"
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                placeholder='…or paste it: { "format": "orbit-routine-edit", "quests": [ … ] }'
              />
            )}
          </Step>
        </ol>

        {check && (
          <div ref={result}>
            {!check.ok && (
              <div role="alert">
                <Callout tone="warn" title="Can't apply this edit yet">
                  <ul className="m-0 grid gap-1 pl-5">
                    {check.errors.map((e) => (
                      <li key={e}>
                        <Text as="span">{e}</Text>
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
        )}
      </div>
    </Dialog>
  );
}
