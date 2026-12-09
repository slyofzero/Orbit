"use client";
// /dev/animations: try every cosmic event on the real CosmicCanvas behind this page before it is wired
// into the app. Pause, scrub, slow down, loop, and fade the page out to see the whole screen. The moments each
// event sends to the page (useCosmicMoment) are listed as they happen.
import { useEffect, useState } from "react";
import { Button, Heading, Segmented, Slider, Switch, Text } from "@/components/ui";
import { IconPause, IconRefresh, IconX } from "@/components/icons";
import { AmbientCanvas } from "@/components/background/ambient/AmbientCanvas";
import { CosmicCanvas } from "@/components/background/cosmos/CosmicCanvas";
import { COSMIC_EVENTS, cosmicEventById } from "@/components/background/cosmos/events";
import { cx } from "@/components/utils/cx";
import { COSMIC_SPEEDS } from "@/lib/cosmos";
import { type CosmicMomentSignal, useCosmic, useCosmicMoment } from "@/lib/global";

/** The panel shows fully while the pointer is this close to the left edge (the panel is 340px wide). */
const NEAR_PX = 420;

type Speed = `${(typeof COSMIC_SPEEDS)[number]}`;

export function AnimationLab() {
  const { playback, progress, play, stop, update, seek } = useCosmic();
  const [dim, setDim] = useState(true);
  const [ambient, setAmbient] = useState(true);
  const current = cosmicEventById(playback.id);
  // the moments sent out since the last play started
  const [heard, setHeard] = useState<CosmicMomentSignal[]>([]);
  useCosmicMoment((m) => setHeard((h) => (m.moment === "start" ? [m] : [...h, m].slice(-12))));
  // the pointer is near the left edge (over the panel or just beside it): show the panel fully
  const [near, setNear] = useState(true);
  useEffect(() => {
    const move = (e: PointerEvent) => setNear(e.clientX < NEAR_PX);
    const leave = () => setNear(false);
    window.addEventListener("pointermove", move);
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, []);
  const faded = dim && current !== null && !playback.paused && !near;

  return (
    <>
      {ambient && <AmbientCanvas />}
      <CosmicCanvas />
      {/* One narrow panel docked on the left, so the rest of the screen shows the event. It dims while an
          event plays (hover brings it back). */}
      <aside
        className={cx(
          "fixed top-[76px] bottom-4 left-4 z-10 w-[min(340px,calc(100vw-32px))] overflow-y-auto rounded-lg border border-line glass-card p-4 transition-opacity duration-500",
          faded && "opacity-35",
        )}
      >
        <div className="grid gap-4">
          <div className="grid gap-1">
            <Heading level={2}>Cosmic animations</Heading>
            <Text variant="hint">
              {current ? `**${current.name}**: ${current.about}` : "Pick an event; it plays behind this page."}
            </Text>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button
              variant="soft"
              size="sm"
              icon={playback.paused ? undefined : <IconPause />}
              disabled={!current}
              onClick={() => update({ paused: !playback.paused })}
            >
              {playback.paused ? "Resume" : "Pause"}
            </Button>
            <Button
              variant="soft"
              size="sm"
              icon={<IconRefresh />}
              disabled={!current}
              onClick={() => current && play(current.id)}
            >
              Replay
            </Button>
            <Button variant="soft" size="sm" icon={<IconX />} disabled={!current} onClick={stop}>
              Stop
            </Button>
          </div>
          <Slider
            label="Where in the event"
            value={Math.round((current ? progress : 0) * 100)}
            onChange={(v) => current && seek(v / 100)}
            unit="%"
          />
          {heard.length > 0 && (
            <div className="grid gap-0.5">
              <Text variant="caption">Moments sent to the page</Text>
              {heard.map((m, i) => (
                <Text key={`${m.run}-${i}`} variant="small">
                  {`\`${m.moment}\` ${m.about}`}
                </Text>
              ))}
            </div>
          )}
          <Segmented<Speed>
            label="Speed"
            size="sm"
            value={`${playback.speed}` as Speed}
            onChange={(v) => update({ speed: Number(v) })}
            segments={COSMIC_SPEEDS.map((s) => ({ value: `${s}` as Speed, label: `${s}×` }))}
          />
          <div className="grid gap-2">
            <Switch checked={playback.loop} onChange={(v) => update({ loop: v })} label="Loop" />
            <Switch checked={dim} onChange={setDim} label="Dim this panel while it plays" />
            <Switch checked={ambient} onChange={setAmbient} label="Ambient stars" />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {COSMIC_EVENTS.map((e) => (
              <Button
                key={e.id}
                variant={playback.id === e.id ? "primary" : "soft"}
                size="sm"
                block
                className="justify-start! whitespace-normal! text-left"
                onClick={() => play(e.id)}
              >
                {e.name}
              </Button>
            ))}
          </div>
        </div>
      </aside>
    </>
  );
}
