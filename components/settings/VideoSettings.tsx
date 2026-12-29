"use client";
// Settings → Videos: how every video in Orbit starts (components/ui/VideoClip.tsx): speed, captions on or off,
// caption size and full screen (settings video_speed, video_captions, video_caption_size, video_fullscreen).
// The Planner's Study style dialog (components/routine/RoutineStyle.tsx) shows this same panel. Everything saves the
// moment it changes; the speed slider waits until you stop dragging, so a drag is one save, not ten.

import { useEffect, useRef, useState } from "react";
import { IconFullscreen, IconGauge, IconText } from "@/components/icons";
import { Segmented, Slider, Switch } from "@/components/ui";
import { SettingRow as Row } from "@/components/settings/SettingRow";
import { useSaveSetting } from "@/components/settings/useSaveSetting";
import type { Settings } from "@/lib/settings";
import { CAPTION_SIZES, SPEED, videoDefaults } from "@/lib/video";

/** How long the speed slider waits after the last move before it saves. */
const SPEED_SAVE_MS = 300;

export function VideoSettings({ s }: { s: Settings }) {
  const set = useSaveSetting();
  const start = videoDefaults(s);
  const [speed, setSpeed] = useState(start.rate);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // another tab (or the other screen) changed it: follow, unless a drag here is still waiting to save
  useEffect(() => {
    if (!timer.current) setSpeed(start.rate);
  }, [start.rate]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const pickSpeed = (v: number) => {
    setSpeed(v);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      void set("video_speed", String(v));
    }, SPEED_SAVE_MS);
  };

  return (
    <div className="grid gap-[9px]">
      <Row icon={<IconGauge />} tone="plum" title="Speed" about="How fast every video starts.">
        <Slider
          label="Speed"
          min={SPEED.min}
          max={SPEED.max}
          step={SPEED.step}
          unit="×"
          value={speed}
          onChange={pickSpeed}
          className="w-[13rem] max-[620px]:w-full"
        />
      </Row>
      <Row icon={<IconText />} tone="plum" title="Captions" about="On when a video starts.">
        <Switch
          label={start.captions ? "On" : "Off"}
          checked={start.captions}
          onChange={(on) => set("video_captions", on ? "on" : "off")}
        />
      </Row>
      <Row icon={<IconText />} tone="plum" title="Caption size" about="How big the captions are.">
        <Segmented
          label="Caption size"
          size="sm"
          segments={CAPTION_SIZES.map((c) => ({ value: String(c.size), label: c.label }))}
          value={String(start.captionSize)}
          onChange={(v) => set("video_caption_size", v)}
        />
      </Row>
      <Row
        icon={<IconFullscreen />}
        tone="plum"
        title="Full screen"
        about="Playing a video opens it full screen. **Esc** leaves full screen."
      >
        <Switch
          label={start.fullscreen ? "On" : "Off"}
          checked={start.fullscreen}
          onChange={(on) => set("video_fullscreen", on ? "on" : "off")}
        />
      </Row>
    </div>
  );
}
