"use client";
// Settings → Sounds: the library of ambient sounds (lib/sounds.ts). A click plays one right away, on every page until it
// is stopped (lib/ambient.ts); what was played last is saved, so the rail's button brings it back. The volume follows the
// slider at once and is saved when it rests.

import { useEffect, useRef, useState } from "react";
import { Button, Disclosure, Divider, Link, Slider, SoundTile, Switch, Text } from "@/components/ui";
import { IconPauseFill, IconPlay } from "@/components/icons";
import { SettingGroupTitle as GroupTitle, SettingRow as Row } from "@/components/settings/SettingRow";
import { useSaveSetting } from "@/components/settings/useSaveSetting";
import { playAmbient, setAmbientVolume, stopAmbient, useAmbient } from "@/lib/ambient";
import type { Settings } from "@/lib/settings";
import { MIX_MAX, SOUNDS, SOUND_GROUPS, mixName, readMix, tapSound } from "@/lib/sounds";

const VOLUME_SAVE_MS = 300;

export function SoundSettings({ s }: { s: Settings }) {
  const set = useSaveSetting();
  const { playing, loading } = useAmbient();
  const [mix, setMix] = useState(() => readMix(s.sounds) ?? []);
  const [volume, setVolume] = useState(Number(s.sound_volume));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const many = s.sound_mix === "on";

  // changed in another tab: follow, unless a drag here is still waiting to save
  useEffect(() => setMix(readMix(s.sounds) ?? []), [s.sounds]);
  useEffect(() => {
    if (!timer.current) setVolume(Number(s.sound_volume));
  }, [s.sound_volume]);

  const tap = (id: string) => {
    const next = tapSound(mix, playing, id, many);
    setMix(next.mix);
    if (next.playing) playAmbient(next.mix);
    else stopAmbient();
    void set("sounds", next.mix.join(","));
  };
  const pickVolume = (v: number) => {
    setVolume(v);
    setAmbientVolume(v);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      void set("sound_volume", String(v));
    }, VOLUME_SAVE_MS);
  };
  const setMany = (on: boolean) => {
    void set("sound_mix", on ? "on" : "off");
    if (on || mix.length < 2) return;
    const one = mix.slice(-1); // back to one at a time: the one added last stays
    setMix(one);
    if (playing) playAmbient(one);
    void set("sounds", one.join(","));
  };

  return (
    <div>
      <Row
        title={playing ? `Playing ${mixName(mix)}` : mixName(mix)}
        about="Plays on every page until you stop it, here or with the headphones in the side rail. It goes quiet for videos and mock tests, and comes back after."
      >
        <Button
          size="sm"
          variant={playing ? "secondary" : "primary"}
          icon={playing ? <IconPauseFill /> : <IconPlay />}
          onClick={() => (playing ? stopAmbient() : playAmbient(mix))}
        >
          {playing ? "Stop" : "Play"}
        </Button>
      </Row>
      <Row title="Volume" about="Keep it low: you should forget it's there.">
        <Slider
          label="Volume"
          step={5}
          unit="%"
          value={volume}
          onChange={pickVolume}
          className="w-[13rem] max-[560px]:w-full"
        />
      </Row>
      <Row title="Mix sounds" about={`Play up to ${MIX_MAX} together, such as rain over deep space.`}>
        <Switch label={many ? "On" : "Off"} checked={many} onChange={setMany} />
      </Row>
      <Divider />
      {SOUND_GROUPS.map((g) => (
        <section key={g.id} className="mb-5">
          <GroupTitle>{g.title}</GroupTitle>
          <Text variant="small" className="mb-2.5">
            {g.about}
          </Text>
          <div className="grid grid-cols-2 gap-2 max-[700px]:grid-cols-1">
            {SOUNDS.filter((x) => x.group === g.id).map((x) => {
              const on = playing && mix.includes(x.id);
              return (
                <SoundTile
                  key={x.id}
                  name={x.name}
                  about={x.about}
                  playing={on}
                  loading={loading.includes(x.id)}
                  onClick={() => tap(x.id)}
                />
              );
            })}
          </div>
        </section>
      ))}
      <Disclosure title="Where the recordings come from">
        <Text variant="small">
          NASA, the US National Park Service and Wikimedia Commons share these freely. They were shortened, evened out
          and, for the space ones, slowed or softened.
        </Text>
        {SOUNDS.map(
          (x) =>
            x.source && (
              <Text key={x.id} variant="small">
                <Link href={x.source.url}>{x.name}</Link>
                {`: ${x.source.credit}`}
              </Text>
            ),
        )}
      </Disclosure>
    </div>
  );
}
