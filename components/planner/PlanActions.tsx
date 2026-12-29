"use client";
// Manage plan's title-row actions (v1's planner header): Link questions (v1 "Improve plan": copy an AI prompt with
// the plan and the bank, paste its reply back, apply), Unlink questions, Export plan and Upload plan (replace the
// plan with a new file). Locked days (past days, and today after the lock hour) keep their links throughout.
// Queries: lib/db/queries/planEdit.ts (plan.*) and plan.import; the prompt and the reply check: lib/planLinks.ts.

import { useEffect, useState } from "react";
import { Step } from "@/components/dashboard/PlanOnboarding";
import { IconUnlink } from "@/components/icons";
import {
  AiSteps,
  Button,
  Callout,
  CopyButton,
  Dialog,
  ImportProblems,
  Pill,
  Spinner,
  Stat,
  Text,
  TextArea,
  useToast,
} from "@/components/ui";
import { dbCall, useMutation, useQuery } from "@/lib/db/client";
import { useUndoChange } from "@/components/utils/useUndoChange";
import type { ResultOf } from "@/lib/db/queries";
import { lockedDaysText } from "@/lib/dashboard";
import { formatLong, type IsoDate } from "@/lib/dates";
import { downloadText } from "@/lib/download";
import { fileNameOf } from "@/lib/manage";
import { parsePlanFile, planSummary, type PlanParse } from "@/lib/planFile";
import { ADD_DEFAULT, addBackupPrompt, addPrompt, addRoom, isTooLong, linkFiles, linkPrompt } from "@/lib/planLinks";
import { planPrompt } from "@/lib/prompts/planPrompt";

export type Clock = { today: IsoDate; hour: number };
/** Set when Edit plan closes, read (and cleared) by Manage plan to slide in from the left: the way back. Lives in
 *  memory, so it only spans an in-app navigation, never a reload. */
export const pageNav = { leftEdit: false };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Read when shown, so it follows the lock hour picked in Settings. */
const locked = () => `${lockedDaysText()} and keep their links.`;

/** True while `open`, and for a moment after, so a dialog's body stays put while it fades out. */
function useMounted(open: boolean) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) return setMounted(true);
    const t = setTimeout(() => setMounted(false), 250);
    return () => clearTimeout(t);
  }, [open]);
  return mounted;
}

function Notes({ warnings }: { warnings: string[] }) {
  if (!warnings.length) return null;
  return (
    <Callout tone="info" title="Good to know">
      <ul className="m-0 grid gap-1 pl-5">
        {warnings.map((w) => (
          <li key={w}>
            <Text as="span">{w}</Text>
          </li>
        ))}
      </ul>
    </Callout>
  );
}

/** Export plan: the active plan as an orbit-plan file. */
export function useExportPlan() {
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const run = async () => {
    setPending(true);
    try {
      const r = await dbCall("plan.export");
      if (!r) return toast("There is no plan to export.", "error");
      const name = fileNameOf(`${r.name} plan`);
      downloadText(name, JSON.stringify(r.file, null, 2));
      toast(
        `Exported ${plural(r.days, "day")}, ${plural(r.tasks, "task")} and ${plural(r.links, "linked question")} to **${name}**. Ticks aren't in it: **Export progress** in Settings keeps those.`,
        "success",
      );
    } catch (e) {
      toast(`Export failed: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      setPending(false);
    }
  };
  return { run, pending };
}

/** Unlink questions: a CAUTION, then every open day loses its links. */
export function UnlinkQuestions({ open, onClose, clock }: { open: boolean; onClose: () => void; clock: Clock }) {
  const toast = useToast();
  const undoChange = useUndoChange();
  const unlink = useMutation("plan.unlinkAll");
  const go = async () => {
    const r = await unlink.run(clock);
    if (!r) return;
    toast(
      r.days
        ? `Unlinked ${plural(r.links, "question")} from ${plural(r.days, "day")}.${r.kept ? ` ${plural(r.kept, "locked day")} kept ${r.kept === 1 ? "its" : "their"} links.` : ""}`
        : `Nothing to unlink: only locked days have links, and they keep them.`,
      r.days ? "success" : "neutral",
      r.days ? await undoChange() : undefined,
    );
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Unlink questions?"
      footer={
        <>
          <Button variant="soft" onClick={onClose}>
            Keep them
          </Button>
          <Button variant="danger" icon={<IconUnlink />} loading={unlink.pending} onClick={go}>
            Unlink questions
          </Button>
        </>
      }
    >
      <Callout tone="caution" title="this removes linked questions">
        <Text>{`This removes the linked questions from **every open day** of your plan. ${locked()} Your questions, answers, tasks and ticks all stay. You can link again any time with **Link questions**.`}</Text>
      </Callout>
    </Dialog>
  );
}

/** Link questions: the AI prompt (or two files when it is too long), the reply pasted back, checked, applied. */
export function LinkQuestions({ open, onClose, clock }: { open: boolean; onClose: () => void; clock: Clock }) {
  const mounted = useMounted(open);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="wide"
      title="Link questions with AI"
      footer={
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
      }
    >
      {mounted && <LinkBody clock={clock} onDone={onClose} />}
    </Dialog>
  );
}

type Check = NonNullable<ResultOf<"plan.checkLinks">>;

function LinkBody({ clock, onDone }: { clock: Clock; onDone: () => void }) {
  const toast = useToast();
  const { data } = useQuery("plan.linkInput", clock);
  const undoChange = useUndoChange();
  const apply = useMutation("plan.applyLinks");
  const linkSample = useMutation("dev.linkSample");
  const [text, setText] = useState("");
  const [check, setCheck] = useState<Check | null>(null);

  // check the pasted reply against the plan and the bank, a moment after typing stops
  useEffect(() => {
    if (!text.trim()) return setCheck(null);
    let live = true;
    const t = setTimeout(async () => {
      const r = await dbCall("plan.checkLinks", { ...clock, text }).catch(() => null);
      if (live) setCheck(r);
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [text, clock]);

  if (data === undefined) return <Spinner label="Reading your plan and questions" />;
  if (data === null) return <Text variant="muted">There is no plan yet. Upload one first.</Text>;
  const { input, open, linkedOpen } = data;
  if (!input.questions.length)
    return (
      <div className="grid justify-items-start gap-3">
        <Text>Your question bank is empty, so there is nothing to link yet. Load a question pack first.</Text>
        <Button variant="primary" href="/practice">
          Go to practice
        </Button>
      </div>
    );
  if (!open) return <Text>{`Every day of your plan is locked, so there is nothing left to link. ${locked()}`}</Text>;

  const prompt = linkPrompt(input);
  const tooLong = isTooLong(prompt);
  const files = () => {
    const f = linkFiles(input);
    downloadText("plan.json", JSON.stringify(f.plan, null, 2));
    setTimeout(() => downloadText("question-bank.json", JSON.stringify(f.bank, null, 2)), 400); // two downloads in a row
    toast("Saved **plan.json** and **question-bank.json**. Attach both to your AI chat.", "success");
  };
  const go = async () => {
    const r = await apply.run({ ...clock, text });
    if (!r) return;
    if (!r.ok) return setCheck({ errors: r.errors, warnings: [], days: 0, questions: 0, groups: 0 });
    toast(
      `Linked ${plural(r.questions, "different question")} to ${plural(r.days, "day")}${r.groups ? `, in ${plural(r.groups, "group")}` : ""}.${r.cleared ? ` ${plural(r.cleared, "day")} the AI left out lost ${r.cleared === 1 ? "its" : "their"} old links.` : ""}`,
      "success",
      await undoChange(),
    );
    onDone();
  };
  // DEV only: links the bank's questions to the plan's days without an AI (dev.linkSample)
  const linkSampleNow = async () => {
    const r = await linkSample.run({ today: clock.today });
    if (!r) return;
    toast(
      r.links ? `Linked **${plural(r.links, "question")}** to ${plural(r.days, "day")}.` : "Nothing to link.",
      r.links ? "success" : "neutral",
    );
    if (r.links) onDone();
  };

  return (
    <div className="grid gap-4">
      <AiSteps
        giveText="Your plan says what to study. An AI can add exactly which questions to practise each day. They tick themselves as you answer."
        prompt={() => (tooLong ? linkFiles(input).prompt : prompt)}
        copyLabel={tooLong ? "Copy the short prompt" : "Copy the AI prompt"}
        copiedLabel={tooLong ? "Copied. Paste it with the files" : "Copied. Paste it into your AI chat"}
        file={{ label: "Save it as two files", onDownload: files }}
        hint={
          tooLong
            ? `Your bank is too big to paste in one go (${Math.round(prompt.length / 1000)}k characters). Save the two files, attach both, and paste the short prompt.`
            : "A big bank won't fit in one message. Then save the two files, attach both, and paste the short prompt."
        }
        pasteText="It is checked the moment it lands. Nothing is saved until you press Apply links."
        value={text}
        onChange={setText}
        placeholder='{ "days": [ { "date": "2026-11-08", "groups": [ { "name": "Bayes rule basics", "questions": ["q_ab12cd34ef56"] } ] } ] }'
        result={
          !check ? (
            <Text variant="muted">{`Your days fill with real questions. ${locked()}`}</Text>
          ) : check.errors.length ? (
            <Callout tone="caution" title="Fix this first">
              <ul className="m-0 grid gap-1 pl-5">
                {check.errors.map((e) => (
                  <li key={e}>
                    <Text as="span">{e}</Text>
                  </li>
                ))}
              </ul>
            </Callout>
          ) : (
            <div className="grid gap-3">
              <div className="flex flex-wrap gap-2">
                <Pill tone="green">{plural(check.days, "day")}</Pill>
                <Pill tone="blue">{plural(check.questions, "different question")}</Pill>
                {check.groups > 0 && <Pill tone="amber">{plural(check.groups, "group")}</Pill>}
              </div>
              <Notes warnings={check.warnings} />
              {linkedOpen > 0 && (
                <Callout tone="caution" title="this replaces links">
                  <Text>{`Applying this **replaces** the links of every open day (${plural(linkedOpen, "day")} linked now): an open day the answer leaves out loses its links. ${locked()} Your tasks, ticks and answers are kept.`}</Text>
                </Callout>
              )}
              <div>
                <Button variant="primary" loading={apply.pending} onClick={go}>
                  Apply links
                </Button>
              </div>
            </div>
          )
        }
      >
        {process.env.NODE_ENV === "development" && (
          <div className="flex flex-wrap items-center gap-2.5">
            <Pill tone="amber">DEV</Pill>
            <Button size="sm" variant="ghost" loading={linkSample.pending} onClick={() => void linkSampleNow()}>
              Skip the AI: link the sample questions
            </Button>
          </div>
        )}
      </AiSteps>
    </div>
  );
}

/** Add questions (planner Practice card, issue #203): a locked day keeps its links, but an AI can pick more
 *  questions to add after them. The prompt (short, for a chat with the backup; or full), the reply pasted back,
 *  checked, appended. */
export function AddQuestions({
  open,
  onClose,
  clock,
  date,
}: {
  open: boolean;
  onClose: () => void;
  clock: Clock;
  date: IsoDate;
}) {
  const mounted = useMounted(open);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="wide"
      title={`Add more questions to ${formatLong(date)}`}
      footer={
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
      }
    >
      {mounted && <AddBody clock={clock} date={date} onDone={onClose} />}
    </Dialog>
  );
}

type AddCheckResult = NonNullable<ResultOf<"plan.checkAdd">>;

function AddBody({ clock, date, onDone }: { clock: Clock; date: IsoDate; onDone: () => void }) {
  const toast = useToast();
  const { data } = useQuery("plan.addInput", { ...clock, date });
  const add = useMutation("plan.addLinks");
  const [text, setText] = useState("");
  const [check, setCheck] = useState<AddCheckResult | null>(null);

  useEffect(() => {
    if (!text.trim()) return setCheck(null);
    let live = true;
    const t = setTimeout(async () => {
      const r = await dbCall("plan.checkAdd", { ...clock, date, text }).catch(() => null);
      if (live) setCheck(r);
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [text, clock, date]);

  if (data === undefined) return <Spinner label="Reading your plan and questions" />;
  if (data === null) return <Text variant="muted">This day isn't in your plan any more.</Text>;
  const { input, links } = data;
  const have = links.questions;
  if (!data.locked)
    return <Text>This day is still open. Change its questions with **Link questions** or **Edit plan**.</Text>;
  const room = addRoom(have.length);
  const pool = input.questions.length - have.length;
  if (!room)
    return <Text>{`This day already holds ${plural(have.length, "question")}, the most a day can hold.`}</Text>;
  if (pool <= 0)
    return <Text>Every practice question in your bank is already on this day. Load a question pack first.</Text>;

  const prompt = addPrompt(input, date);
  const tooLong = isTooLong(prompt);
  const go = async () => {
    const r = await add.run({ ...clock, date, text });
    if (!r) return;
    if (!r.ok) return setCheck({ errors: r.errors, warnings: [], questions: 0, groups: 0 });
    toast(`Added ${plural(r.added, "question")} to ${formatLong(date)}.`, "success");
    onDone();
  };

  return (
    <div className="grid gap-4">
      <Text variant="muted">
        {`This day is locked, so its ${plural(have.length, "linked question")} stay as they are. An AI can pick more questions for the same day; they are added after the ones it has.`}
      </Text>
      <ol className="m-0 grid list-none gap-6 p-0">
        <Step n={1} title="Give this to an AI" delay={0} bare>
          <Text variant="muted">
            {`Use a chat that already has your Orbit backup (the zip from **Settings → Daily backup**), or attach it first. The AI finds this day and your questions there; the prompt only adds the date and the ${plural(have.length, "question")} on it now. To get a different number than about ${Math.min(ADD_DEFAULT, room)}, say so in the chat.`}
          </Text>
          <div className="flex flex-wrap gap-2">
            <CopyButton
              variant="primary"
              text={() => addBackupPrompt(links)}
              label="Copy the AI prompt"
              copiedLabel="Copied. Paste it into the chat with your backup"
            />
            {!tooLong && (
              <CopyButton
                variant="soft"
                text={() => prompt}
                label="No backup? Copy the full prompt"
                copiedLabel="Copied. Paste it into any AI chat"
              />
            )}
          </div>
        </Step>
        <Step n={2} title="Paste its answer" delay={0} bare>
          <Text variant="muted">The AI replies with a short block of JSON. Paste all of it here.</Text>
          <TextArea
            aria-label="The AI's answer"
            spellCheck={false}
            rows={7}
            className="font-mono text-sm"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`{ "days": [ { "date": "${date}", "groups": [ { "name": "Bayes rule basics", "questions": ["q_ab12cd34ef56"] } ] } ] }`}
          />
        </Step>
        <Step n={3} title="Add them" delay={0} bare>
          {!check ? (
            <Text variant="muted">The new questions join this day after the ones it has. Nothing else changes.</Text>
          ) : check.errors.length ? (
            <Callout tone="caution" title="Fix this first">
              <ul className="m-0 grid gap-1 pl-5">
                {check.errors.map((e) => (
                  <li key={e}>
                    <Text as="span">{e}</Text>
                  </li>
                ))}
              </ul>
            </Callout>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <Pill tone="green">{`${plural(check.questions, "new question")}`}</Pill>
                {check.groups > 0 && <Pill tone="amber">{plural(check.groups, "group")}</Pill>}
              </div>
              <Notes warnings={check.warnings} />
              <div>
                <Button variant="primary" loading={add.pending} onClick={go}>
                  Add questions
                </Button>
              </div>
            </>
          )}
        </Step>
      </ol>
    </div>
  );
}

/** Upload plan: a new plan file replaces the active plan, after a CAUTION. */
export function UploadPlan({
  open,
  onClose,
  clock,
  current,
}: {
  open: boolean;
  onClose: () => void;
  clock: Clock;
  current: string | null; // the active plan's name (null = none)
}) {
  const toast = useToast();
  const undoChange = useUndoChange();
  const launch = useMutation("plan.import");
  const [text, setText] = useState("");
  const [check, setCheck] = useState<PlanParse | null>(null);

  useEffect(() => {
    setCheck(text.trim() ? parsePlanFile(text) : null);
  }, [text]);

  const close = () => {
    setText("");
    onClose();
  };
  const plan = check?.plan ?? null;
  const sum = plan ? planSummary(plan) : null;
  const go = async () => {
    const r = await launch.run({ text });
    if (!r) return;
    if (!r.ok) return setCheck({ plan: null, errors: r.errors, warnings: r.warnings });
    toast(
      `**${r.name}** is your plan now: ${plural(r.days, "day")}, ${plural(r.tasks, "task")}${r.links ? `, ${plural(r.links, "linked question")}` : ""}.`,
      "special",
      current ? await undoChange() : undefined,
    );
    close();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      size="wide"
      title="Upload a new plan"
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="danger" disabled={!plan} loading={launch.pending} onClick={go}>
            {current ? "Replace my plan" : "Use this plan"}
          </Button>
        </>
      }
    >
      <AiSteps
        giveTitle="Ask an AI to write it"
        giveText="Paste it into any AI chat. It asks about your goal, your dates and your free time, then writes the whole plan."
        prompt={() => planPrompt(clock.today)}
        pasteText={
          current
            ? "It is checked the moment it lands. Nothing is saved until you press Replace my plan."
            : "It is checked the moment it lands. Nothing is saved until you press Use this plan."
        }
        value={text}
        onChange={setText}
        placeholder='{ "format": "orbit-plan", "name": "…", "days": [ … ] }'
        result={
          <>
            {check && !plan && <ImportProblems kind="plan" errors={check.errors} />}
            {plan && sum && (
              <div className="grid gap-3.5 rounded-lg border border-line p-4">
                <div>
                  <Text className="font-bold">{plan.name}</Text>
                  <Text variant="muted">{`${formatLong(plan.starts_on)} → ${formatLong(plan.ends_on)}`}</Text>
                </div>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-4">
                  <Stat value={sum.span} label="days in all" />
                  <Stat value={sum.days} label="planned days" />
                  <Stat value={sum.tasks} label="tasks" />
                  <Stat value={sum.milestones} label="milestones" />
                </div>
                <Notes warnings={check!.warnings} />
                {current && (
                  <Callout tone="caution" title="this replaces your plan">
                    <div className="grid gap-2">
                      <Text>{`This **replaces** your plan **${current}**: its days, tasks, ticks, linked questions, milestones and **Mistake log** stop showing. Your questions and answers stay.`}</Text>
                      <Text>
                        {sum.questions
                          ? `The new file lists **${plural(sum.questions, "question")}** to link. Those in your question bank are linked for you; any others are left out.`
                          : "The new file has **no linked questions**. Use **Link questions** afterwards to add them."}
                      </Text>
                      <Text>
                        To be able to go back, use **Export progress** in Settings (the gear button) first. Export plan
                        is not enough: it doesn't save your ticks or Mistake log. To change only some days, use **Change
                        days with JSON** instead.
                      </Text>
                    </div>
                  </Callout>
                )}
              </div>
            )}
          </>
        }
      />
    </Dialog>
  );
}
