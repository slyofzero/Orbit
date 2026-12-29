"use client";
// Asked before a Hub plan is added: its first day, which linked question banks and mock tests come with it, and a
// caution callout before replacing the plan currently in Orbit.

import { useEffect, useState } from "react";
import { Button, Callout, Checkbox, DatePicker, Dialog, Heading, Text } from "@/components/ui";
import { addDays, formatLong, type IsoDate } from "@/lib/dates";
import { hubSize, type HubEntry, type HubPlan, type HubQuestions } from "@/lib/hub";

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function PlanDialog({
  plan,
  current: now,
  start,
  onStart,
  pieces,
  have,
  pending,
  step,
  onClose,
  onAdd,
}: {
  plan: HubPlan | null;
  current: string | null;
  start: IsoDate;
  onStart: (date: IsoDate) => void;
  pieces: HubQuestions[];
  have: (entry: HubEntry) => boolean;
  pending: boolean;
  step: string | null;
  onClose: () => void;
  onAdd: (pieces: HubQuestions[]) => void;
}) {
  // keeps the last plan while the dialog fades out
  const [shown, setShown] = useState(plan);
  useEffect(() => {
    if (plan) setShown(plan);
  }, [plan]);
  const active = plan ?? shown;
  const [excluded, setExcluded] = useState<string[]>([]);
  // the plan it replaces, as it was on opening: once added, the new one must not warn about itself during the fade
  const [current, setCurrent] = useState(now);
  useEffect(() => {
    if (!plan) return;
    setExcluded([]);
    setCurrent(now);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan]);

  const uses = (active?.uses ?? []).flatMap((use) => {
    const entry = pieces.find((item) => item.file === use.file);
    return entry ? [{ entry, questions: use.questions, here: have(entry) }] : [];
  });
  const adding = uses.filter((use) => !use.here && !excluded.includes(use.entry.file)).map((use) => use.entry);

  return (
    <Dialog
      open={plan !== null}
      onClose={onClose}
      title={active?.name ?? "Plan"}
      className="[@media(min-height:700px)]:overflow-visible"
      footer={
        <>
          <Button variant="ghost" disabled={pending} onClick={onClose}>
            Cancel
          </Button>
          <Button variant={current ? "danger" : "primary"} loading={pending} onClick={() => onAdd(adding)}>
            {current ? "Replace my plan" : "Use this plan"}
          </Button>
        </>
      }
    >
      {active && (
        <div className="grid gap-4">
          {active.dates === "any" ? (
            <>
              <DatePicker label="First day" value={start} onChange={(date) => date && onStart(date)} />
              <Text variant="muted">{`It runs for ${plural(active.span, "day")}, up to **${formatLong(addDays(start, active.span - 1))}**.`}</Text>
            </>
          ) : (
            <Text variant="muted">{`${formatLong(active.starts_on)} → ${formatLong(active.ends_on)}`}</Text>
          )}
          {uses.length > 0 && (
            <div className="grid gap-2.5">
              <div>
                <Heading level={3}>What comes with it</Heading>
                <Text variant="small">
                  {step ??
                    (adding.length
                      ? `The plan links questions from these. ${plural(adding.length, "piece")} to add, ${hubSize(adding.reduce((sum, entry) => sum + entry.bytes, 0))}. Days lose the questions of a bank you leave out.`
                      : "The plan links questions from these. Nothing will be added.")}
                </Text>
              </div>
              <div className="grid max-h-[30vh] gap-2.5 overflow-y-auto pr-1">
                {uses.map(({ entry, questions, here }) => (
                  <Checkbox
                    key={entry.file}
                    checked={here || !excluded.includes(entry.file)}
                    disabled={here || pending}
                    onChange={(checked) =>
                      setExcluded((prev) =>
                        checked ? prev.filter((file) => file !== entry.file) : [...prev, entry.file],
                      )
                    }
                    label={entry.name}
                    description={[
                      entry.shelf === "mock"
                        ? "Mock test"
                        : `${questions.toLocaleString("en-IN")} of its ${(entry.practice + entry.programming).toLocaleString("en-IN")} questions are in the plan`,
                      entry.group,
                      here ? "already in your Orbit" : hubSize(entry.bytes),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  />
                ))}
              </div>
            </div>
          )}
          {current && (
            <Callout tone="caution" title="This replaces your plan">
              {`Your plan **${current}** stops showing: its days, tasks, ticks, linked questions, milestones and **Mistake log**. Your questions and answers stay. You can press **Undo** right after, or roll back later in Settings.`}
            </Callout>
          )}
        </div>
      )}
    </Dialog>
  );
}
