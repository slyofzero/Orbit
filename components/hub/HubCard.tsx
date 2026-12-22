"use client";
// The small card of a Hub item: a drawn cover (one drawing per shelf, one colour per source), its name, who it is from
// and one number. A click opens its details (HubDetails); the round button on the cover adds it straight away.

import { IconCheck, IconPlus } from "@/components/icons";
import { HubCover, type HubTone } from "@/components/hub/HubCover";
import { Card, IconButton, Spinner, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import { hubCount, hubShelf, type HubEntry } from "@/lib/hub";

export function HubCard({
  entry: e,
  tone,
  have,
  loading,
  disabled,
  onOpen,
  onAdd,
  className,
}: {
  entry: HubEntry;
  tone: HubTone;
  have: boolean; // it is already in this Orbit
  loading: boolean;
  disabled: boolean;
  onOpen: () => void;
  onAdd: () => void;
  className?: string;
}) {
  return (
    <div className={cx("relative grid", className)}>
      <Card className="flex flex-col gap-2 p-2.5!" onClick={onOpen} label={`${e.name}: see details`}>
        <HubCover shelf={hubShelf(e)} tone={tone} className="h-[104px]" />
        <div className="grid gap-0.5 px-1 pb-1">
          <Text className="line-clamp-2 leading-snug font-bold">{e.name}</Text>
          <Text variant="hint">{hubCount(e)}</Text>
          {e.group && <Text variant="hint">{e.group}</Text>}
        </div>
      </Card>
      {have ? (
        <span
          role="img"
          aria-label={e.kind === "plan" ? "Your plan now" : "In your Orbit"}
          title={e.kind === "plan" ? "Your plan now" : "In your Orbit"}
          className="absolute top-4 right-4 grid size-[26px] place-items-center rounded-full bg-green text-sheet [&_svg]:size-4"
        >
          <IconCheck />
        </span>
      ) : (
        <IconButton
          label={e.kind === "plan" ? `Use ${e.name}` : `Add ${e.name} to my Orbit`}
          size="sm"
          className="absolute top-4 right-4 bg-sheet!"
          disabled={disabled}
          onClick={onAdd}
        >
          {loading ? <Spinner /> : <IconPlus />}
        </IconButton>
      )}
    </div>
  );
}
