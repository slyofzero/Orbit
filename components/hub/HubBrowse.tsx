"use client";
// Browse rows on the Hub (by source, subject or exam/type), rendered cleanly on the open sky below the shelves.

import { SkyHeading } from "@/components/app/SkyHeading";
import { Card, ScrollRow, Text } from "@/components/ui";
import { cx } from "@/components/utils/cx";
import type { HubFacet } from "@/lib/hub";

const TILE_TONES = ["bg-accent-soft!", "bg-blue-soft!", "bg-amber-soft!", "bg-red-soft!", "bg-green-soft!"];
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function HubBrowse({
  title,
  facets,
  onPick,
}: {
  title: string;
  facets: HubFacet[];
  onPick: (value: string) => void;
}) {
  if (!facets.length) return null;
  return (
    <section className="grid gap-3">
      <SkyHeading>{title}</SkyHeading>
      <ScrollRow title="">
        {facets.map((facet, index) => (
          <Card
            key={facet.value}
            onClick={() => onPick(facet.value)}
            label={`${facet.label}: ${plural(facet.count, "item")}`}
            className={cx("w-[190px] px-4! py-3!", TILE_TONES[index % TILE_TONES.length])}
          >
            <Text className="leading-snug font-semibold">{facet.label}</Text>
            <Text variant="hint">{plural(facet.count, "item")}</Text>
          </Card>
        ))}
      </ScrollRow>
    </section>
  );
}
