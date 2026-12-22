"use client";
// What a Hub item is, opened by a click on its card: what it holds, where it came from, its tags, and the button that
// adds it.

import { useEffect, useState } from "react";
import { HubCover, type HubTone } from "@/components/hub/HubCover";
import { IconCheck, IconPlus } from "@/components/icons";
import { Button, Dialog, Pill, Text } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { hubFacts, hubShelf, hubSize, hubSubjects, type HubEntry } from "@/lib/hub";

export function HubDetails({
  entry,
  all,
  tone,
  have,
  loading,
  onClose,
  onAdd,
}: {
  entry: HubEntry | null; // null = closed
  all: HubEntry[];
  tone: (e: HubEntry) => HubTone;
  have: (e: HubEntry) => boolean;
  loading: boolean;
  onClose: () => void;
  onAdd: (e: HubEntry) => void;
}) {
  // keeps the last one while the dialog fades out
  const [shown, setShown] = useState(entry);
  useEffect(() => {
    if (entry) setShown(entry);
  }, [entry]);
  const e = entry ?? shown;
  const subjects = e ? hubSubjects(e, all) : [];
  const plan = e?.kind === "plan";
  return (
    <Dialog
      open={entry !== null}
      onClose={onClose}
      title={e?.name ?? "Details"}
      footer={
        e &&
        (have(e) ? (
          <>
            <span className="mr-auto self-center">
              <Pill tone="green">
                <IconCheck className="size-3.5" />
                {plan ? "Your plan now" : "In your Orbit"}
              </Pill>
            </span>
            <Button variant="primary" href={plan ? "/planner" : "/practice"}>
              {plan ? "Open Planner" : "Open Practice"}
            </Button>
          </>
        ) : (
          <>
            <Text variant="hint" className="mr-auto self-center">
              {hubSize(e.bytes)}
            </Text>
            <Button variant="primary" icon={<IconPlus />} loading={loading} onClick={() => onAdd(e)}>
              {plan ? "Use this plan" : "Add to my Orbit"}
            </Button>
          </>
        ))
      }
    >
      {e && (
        <div className="grid gap-4">
          <HubCover shelf={hubShelf(e)} tone={tone(e)} className="h-[120px]" />
          <div className="flex flex-wrap gap-1.5">
            {e.tags.map((t) => (
              <Pill key={t} tone="accent">
                {t}
              </Pill>
            ))}
            {hubFacts(e).map((f) => (
              <Pill key={f}>{f}</Pill>
            ))}
          </div>
          {e.description && <Text block>{e.description}</Text>}
          {e.origin && (
            <div>
              <Text variant="caption">Where it came from</Text>
              <Text block>{e.origin}</Text>
            </div>
          )}
          {subjects.length > 0 && (
            <div>
              <Text variant="caption">Subjects</Text>
              <Text>{subjects.join(" · ")}</Text>
            </div>
          )}
          {e.kind === "plan" && e.uses.length > 0 && (
            <Text variant="muted">
              {`It uses ${e.uses.length} question banks and mock tests from the Hub. You choose which of them to add with it.`}
            </Text>
          )}
          <Text variant="hint">{`In the Hub since ${formatDate(e.added)}`}</Text>
        </div>
      )}
    </Dialog>
  );
}
