"use client";
// "Change days with JSON" dialog: uses AiSteps with the app's patchPrompt, plan.checkPatch and plan.applyPatch.
// Only the dates in the reply change; every other day stays untouched.

import { useEffect, useState } from "react";
import type { Clock } from "@/components/planner/PlanActions";
import { AiSteps, Button, Callout, Dialog, Spinner, Text, useToast } from "@/components/ui";
import { useUndoChange } from "@/components/utils/useUndoChange";
import { formatShort } from "@/lib/dates";
import { dbCall, useMutation, useQuery } from "@/lib/db/client";
import type { ResultOf } from "@/lib/db/queries";
import { catchUpLine } from "@/lib/planEdit";
import { patchPrompt } from "@/lib/prompts/patchPrompt";

type PatchCheck = ResultOf<"plan.checkPatch">;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function ChangeDaysDialog({ open, onClose, clock }: { open: boolean; onClose: () => void; clock: Clock }) {
  const [text, setText] = useState("");
  const [check, setCheck] = useState<PatchCheck>(null);
  const apply = useMutation("plan.applyPatch");
  const toast = useToast();
  const undoChange = useUndoChange();

  useEffect(() => {
    if (!open) {
      setText("");
      setCheck(null);
      return;
    }
    if (!text.trim()) {
      setCheck(null);
      return;
    }
    let live = true;
    const t = setTimeout(async () => {
      const r = await dbCall("plan.checkPatch", { ...clock, text }).catch(() => null);
      if (live) setCheck(r);
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [open, text, clock]);

  const ready = !!check && check.errors.length === 0;

  const handleApply = async () => {
    const r = await apply.run({ ...clock, text });
    if (!r) return;
    if (!r.ok) {
      return setCheck({ errors: r.errors, warnings: [], updated: 0, added: 0, links: [], catchUp: [] });
    }
    const links = [
      r.linked ? `linked ${plural(r.linked, "question")}` : "",
      r.unlinked ? `unlinked ${r.unlinked}` : "",
      r.mistakes.added ? `${plural(r.mistakes.added, "mistake")} scheduled` : "",
      r.mistakes.removed ? `${r.mistakes.removed} taken off a day` : "",
      r.pending.added ? `${plural(r.pending.added, "pending question")} placed` : "",
      r.pending.removed ? `${r.pending.removed} taken off a day` : "",
    ]
      .filter(Boolean)
      .join(", ");
    toast(
      `Updated **${plural(r.updated, "day")}**${r.added ? ` and added ${plural(r.added, "day")}` : ""} (${plural(r.tasks, "task")}${links ? `; ${links}` : ""}). Every other day is unchanged.`,
      "success",
      await undoChange(),
    );
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="wide"
      title="Change days with JSON"
      footer={
        <>
          <Button variant="soft" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!ready} loading={apply.pending} onClick={() => void handleApply()}>
            Apply to these days
          </Button>
        </>
      }
    >
      {open && <ChangeDaysBody clock={clock} text={text} onChange={setText} check={check} />}
    </Dialog>
  );
}

function ChangeDaysBody({
  clock,
  text,
  onChange,
  check,
}: {
  clock: Clock;
  text: string;
  onChange: (value: string) => void;
  check: PatchCheck;
}) {
  const { data: input } = useQuery("plan.patchInput", clock);
  if (input === undefined) return <Spinner label="Reading your plan" />;
  if (!input) return <Text variant="muted">There is no plan yet. Upload one first.</Text>;

  const ready = !!check && check.errors.length === 0;

  return (
    <AiSteps
      giveText="Say what to change: move a topic, add a rest day, make a week lighter. Only the dates in the reply change."
      prompt={() => patchPrompt(clock.today, input)}
      pasteText="It is checked the moment it lands. Nothing is saved until you press Apply to these days."
      value={text}
      onChange={onChange}
      placeholder='{ "days": [ { "date": "2026-12-01", "title": "…", "tasks": ["…"] } ] }'
      result={
        check && check.errors.length > 0 ? (
          <Callout tone="caution" title="Fix this first">
            <ul className="m-0 grid gap-1 pl-5">
              {check.errors.map((e) => (
                <li key={e}>
                  <Text as="span">{e}</Text>
                </li>
              ))}
            </ul>
          </Callout>
        ) : ready ? (
          <div className="grid gap-2">
            <Text>{`This will update **${plural(check.updated, "day")}**${check.added ? ` and add **${plural(check.added, "day")}**` : ""}.`}</Text>
            {check.warnings.length > 0 && (
              <ul className="m-0 grid gap-1 pl-5">
                {check.warnings.map((w) => (
                  <li key={w}>
                    <Text as="span" variant="small">
                      {w}
                    </Text>
                  </li>
                ))}
              </ul>
            )}
            {check.links.length > 0 && (
              <ul className="m-0 grid gap-1 pl-5">
                {check.links.map((l) => (
                  <li key={l.date}>
                    <Text as="span" variant="small">
                      {`**${formatShort(l.date)}**: ${[l.added ? `${l.added} added` : "", l.removed ? `${l.removed} unlinked` : "", l.regrouped ? `${l.regrouped} moved to another group` : ""].filter(Boolean).join(", ")}`}
                    </Text>
                  </li>
                ))}
              </ul>
            )}
            {check.catchUp.length > 0 && (
              <ul className="m-0 grid gap-1 pl-5">
                {check.catchUp.map((c) => (
                  <li key={c.date}>
                    <Text as="span" variant="small">
                      {`**${formatShort(c.date)}**: ${catchUpLine(c)}`}
                    </Text>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null
      }
    />
  );
}
