"use client";
// What a Hub item is, opened by a click on its good: a paper bill with what it holds, where it came from, its tags,
// and the button that adds it.

import { useEffect, useState } from "react";
import { HubGood } from "@/components/hub/HubGood";
import { IconCheck, IconPlus } from "@/components/icons";
import { Button, Dialog, Pill, Text } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { hubFacts, hubSize, hubSubjects, type HubEntry } from "@/lib/hub";

export function HubDetails({
  entry,
  all,
  lookOf,
  have,
  loading,
  onClose,
  onAdd,
}: {
  entry: HubEntry | null; // null = closed
  all: HubEntry[];
  lookOf: (e: HubEntry) => number;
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
      className="bazaar-bill"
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
            <Button variant="primary" href={plan ? "/today" : "/practice"}>
              {plan ? "Open Today" : "Open Practice"}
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
          <HubGood entry={e} look={lookOf(e)} className="mx-auto h-[130px]" />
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
