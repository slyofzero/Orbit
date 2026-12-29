"use client";
import { useState } from "react";
import {
  Cat,
  Chai,
  City,
  Kettle,
  Kite,
  Lantern,
  Moon,
  Mural,
  Plant,
  Pot,
  Prop,
  Radio,
  Sky,
  SkyLanterns,
  StringLights,
  Telescope,
  Wall,
} from "@/components/rooftop";
import { Button, Code, Heading, Text } from "@/components/ui";
import { POT_FINISHES } from "@/lib/rooftop";

const SAMPLE_LIGHTS = [true, true, true, false, true, false, false];
const SAMPLE_DAYS = [
  { label: "Mon", hours: 3 },
  { label: "Tue", hours: 5 },
  { label: "Wed", hours: 0 },
  { label: "Thu", hours: 4 },
  { label: "Fri", hours: 6 },
  { label: "Sat", hours: 2 },
  { label: "Sun", hours: 4, today: true },
];

export function RooftopDemo() {
  const [playing, setPlaying] = useState(true);

  return (
    <section id="rooftop" className="grid scroll-mt-20 gap-4">
      <header className="grid gap-1 border-b-2 border-ink pb-2">
        <Heading level={2}>Rooftop scene</Heading>
        <Code>components/rooftop/* · lib/rooftop.ts · styles/animations/rooftop.css</Code>
        <Text variant="muted" className="text-sm">
          {"Drawn rooftop scene pieces. Toggle the theme in the top bar to see day and night crossfade ($0.9$ s)."}
        </Text>
      </header>

      <div className="grid gap-3 rounded-lg border-2 border-line bg-sheet p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Text className="font-semibold">{"Combined scene ($900 \\times 420$)"}</Text>
          <Button variant="secondary" size="sm" onClick={() => setPlaying((p) => !p)}>
            {playing ? "Pause radio" : "Play radio"}
          </Button>
        </div>
        <div className="w-full overflow-hidden rounded-md border-2 border-line bg-sky-1">
          <svg
            viewBox="0 0 900 420"
            className="block h-auto w-full"
            role="img"
            aria-label="Rooftop study scene with sky, moon, city, wall, string lights, cat, telescope and radio"
          >
            <Sky width={900} height={360} />
            <g transform="translate(720 120)">
              <Moon scale={0.55} />
            </g>
            <g transform="translate(-225 40)">
              <City width={900} height={380} />
            </g>
            <Wall width={900} height={420} />
            <StringLights lit={SAMPLE_LIGHTS} width={900} />
            <g transform="translate(150 356) scale(0.75)">
              <Telescope />
            </g>
            <g transform="translate(780 250) scale(0.72)">
              <Cat />
            </g>
            <g transform="translate(650 382) scale(0.55)">
              <Radio playing={playing} />
            </g>
          </svg>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
        <div className="grid gap-2 rounded-lg border-2 border-line bg-sheet p-3">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-md bg-sky-2">
            <Prop viewBox="-100 -180 200 200" label="Cat" className="h-full w-full">
              <Cat />
            </Prop>
          </div>
          <Text variant="small" className="font-medium">
            Cat
          </Text>
        </div>

        <div className="grid gap-2 rounded-lg border-2 border-line bg-sheet p-3">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-md bg-sky-2">
            <Prop viewBox="-130 -230 260 250" label="Telescope" className="h-full w-full">
              <Telescope />
            </Prop>
          </div>
          <Text variant="small" className="font-medium">
            Telescope
          </Text>
        </div>

        <div className="grid gap-2 rounded-lg border-2 border-line bg-sheet p-3">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-md bg-wall">
            <Prop viewBox="-140 -180 280 200" label="Radio" className="h-full w-full">
              <Radio playing={playing} />
            </Prop>
          </div>
          <Text variant="small" className="font-medium">
            Radio
          </Text>
        </div>

        <div className="grid gap-2 rounded-lg border-2 border-line bg-sheet p-3">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-md bg-wall">
            <Prop viewBox="-55 -155 110 175" label="Chai" className="h-full w-full">
              <Chai />
            </Prop>
          </div>
          <Text variant="small" className="font-medium">
            Chai
          </Text>
        </div>

        <div className="grid gap-2 rounded-lg border-2 border-line bg-sheet p-3">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-md bg-wall">
            <Prop viewBox="-70 -125 170 140" label="Kettle" className="h-full w-full">
              <Kettle />
            </Prop>
          </div>
          <Text variant="small" className="font-medium">
            Kettle
          </Text>
        </div>

        <div className="grid gap-2 rounded-lg border-2 border-line bg-sheet p-3">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-md bg-sky-2">
            <Prop viewBox="-70 -65 140 160" label="Lantern" className="h-full w-full">
              <Lantern />
            </Prop>
          </div>
          <Text variant="small" className="font-medium">
            Lantern
          </Text>
        </div>

        <div className="grid gap-2 rounded-lg border-2 border-line bg-sheet p-3">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-md bg-sky-2">
            <Prop viewBox="-50 -50 100 130" label="Kite" className="h-full w-full">
              <Kite />
            </Prop>
          </div>
          <Text variant="small" className="font-medium">
            Kite
          </Text>
        </div>

        <div className="grid gap-2 rounded-lg border-2 border-line bg-sheet p-3">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-md bg-sky-1">
            <Prop viewBox="-120 -120 240 240" label="Moon and sun" className="h-full w-full">
              <Moon />
            </Prop>
          </div>
          <Text variant="small" className="font-medium">
            Moon
          </Text>
        </div>

        <div className="grid gap-2 rounded-lg border-2 border-line bg-sheet p-3">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-md bg-sky-1">
            <Prop viewBox="0 0 600 400" label="Sky" className="h-full w-full">
              <Sky width={600} height={320} />
            </Prop>
          </div>
          <Text variant="small" className="font-medium">
            Sky
          </Text>
        </div>

        <div className="grid gap-2 rounded-lg border-2 border-line bg-sheet p-3">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-md bg-sky-2">
            <Prop viewBox="0 60 300 130" label="City" className="h-full w-full" preserveAspectRatio="xMidYMid slice">
              <City width={600} height={420} />
            </Prop>
          </div>
          <Text variant="small" className="font-medium">
            City
          </Text>
        </div>

        <div className="grid gap-2 rounded-lg border-2 border-line bg-sheet p-3">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-md bg-sky-2">
            <Prop viewBox="0 0 900 420" label="Wall" className="h-full w-full">
              <Wall width={900} height={420} />
            </Prop>
          </div>
          <Text variant="small" className="font-medium">
            Wall
          </Text>
        </div>

        <div className="grid gap-2 rounded-lg border-2 border-line bg-sheet p-3">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-md bg-wall">
            <Prop viewBox="0 0 600 420" label="Mural" className="h-full w-full">
              <Mural width={600} height={420} top={20} small />
            </Prop>
          </div>
          <Text variant="small" className="font-medium">
            Mural
          </Text>
        </div>

        <div className="grid gap-2 rounded-lg border-2 border-line bg-sheet p-3">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-md bg-sky-1">
            <Prop viewBox="0 0 600 180" label="String lights" className="h-full w-full">
              <StringLights lit={SAMPLE_LIGHTS} width={600} small={false} startX={0} endX={600} />
            </Prop>
          </div>
          <Text variant="small" className="font-medium">
            StringLights
          </Text>
        </div>

        <div className="grid gap-2 rounded-lg border-2 border-line bg-sheet p-3 sm:col-span-2">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-md bg-sky-1 p-2">
            <SkyLanterns days={SAMPLE_DAYS} className="h-full w-full max-w-[340px]" />
          </div>
          <Text variant="small" className="font-medium">
            SkyLanterns
          </Text>
        </div>
      </div>

      <div className="grid gap-3 rounded-lg border-2 border-line bg-sheet p-4">
        <Text className="font-semibold">{"7 plants at growth $0.3$ and $1$"}</Text>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-3">
          {[0, 1, 2, 3, 4, 5, 6].map((kind) => (
            <div key={kind} className="grid gap-1 rounded-md border border-line bg-sheet-2 p-2">
              <div className="grid grid-cols-2 items-end gap-1">
                <Plant kind={kind} growth={0.3} pot={kind} className="h-24 w-full" />
                <Plant kind={kind} growth={1} pot={kind} className="h-24 w-full" />
              </div>
              <Text variant="small" className="text-center font-medium">
                {`Plant ${kind}`}
              </Text>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-3 rounded-lg border-2 border-line bg-sheet p-4">
        <Text className="font-semibold">{"12 pots (6 finishes $\\times$ 2 colours)"}</Text>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-2.5">
          {Array.from({ length: 12 }, (_, i) => (
            <div key={i} className="grid justify-items-center gap-1 rounded-md border border-line bg-sheet-2 p-2">
              <Prop viewBox="-56 -12 112 88" label={`Pot ${i}: ${POT_FINISHES[i % 6]}`} className="h-16 w-full">
                <Pot look={i} />
              </Prop>
              <Text variant="small" className="text-center">
                {`#${i}`}
              </Text>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
