"use client";
// Settings → Sounds: volume, mix, autoplay, and every sound in the library (lib/sounds.ts) in its group. Lofi songs
// render as drawn cassettes (`Cassette` from `@/components/rooftop`); the other groups render as SoundTile rows with a
// coloured icon tile and Play / Stop. Nothing jumps when a sound starts playing.

import { Fragment, useEffect, useState, type ReactNode } from "react";
import {
  IconLeaf,
  IconMusic,
  IconPauseFill,
  IconPlanet,
  IconPlay,
  IconSkip,
  IconSoundWave,
  IconSparkle,
} from "@/components/icons";
import { Cassette, type CassetteColour } from "@/components/rooftop";
import { Button, Disclosure, Link, Slider, SoundTile, Switch, Text } from "@/components/ui";
import type { SoundTileTone } from "@/components/ui/SoundTile";
import { SettingGroupTitle as GroupTitle, SettingRow as Row } from "@/components/settings/SettingRow";
import { useSaveSetting } from "@/components/settings/useSaveSetting";
import { useSoundVolume } from "@/components/utils/useSoundVolume";
import { autoplayAmbient, nextAmbient, playAmbient, stopAmbient, useAmbient } from "@/lib/ambient";
import type { Settings } from "@/lib/settings";
import {
  MIX_MAX,
  SOUNDS,
  SOUND_GROUPS,
  autoplayName,
  mixName,
  readAutoplay,
  readMix,
  tapSound,
  type Autoplay,
  type SoundGroup,
} from "@/lib/sounds";

const GROUP_ICON: Record<SoundGroup, ReactNode> = {
  lofi: <IconMusic />,
  recorded: <IconPlanet />,
  space: <IconSparkle />,
  nature: <IconLeaf />,
  noise: <IconSoundWave />,
};

const GROUP_TONE: Record<Exclude<SoundGroup, "lofi">, SoundTileTone> = {
  recorded: "pond",
  space: "indigo",
  nature: "leaf",
  noise: "plum",
};

const CASSETTE_COLOURS: readonly CassetteColour[] = ["brick", "pond", "glow", "leaf", "plum", "indigo"];

export function SoundSettings({ s }: { s: Settings }) {
  const set = useSaveSetting();
  const ambient = useAmbient();
  const { playing, loading } = ambient;
  const [saved, setSaved] = useState(() => readMix(s.sounds) ?? []);
  const [savedAuto, setSavedAuto] = useState(() => readAutoplay(s.sound_autoplay));
  const [volume, pickVolume] = useSoundVolume(s.sound_volume);
  const many = s.sound_mix === "on";
  const mix = playing ? ambient.mix : saved;
  const auto = playing ? ambient.auto : savedAuto;

  useEffect(() => setSaved(readMix(s.sounds) ?? []), [s.sounds]);
  useEffect(() => setSavedAuto(readAutoplay(s.sound_autoplay)), [s.sound_autoplay]);

  const saveMix = (next: readonly string[]) => {
    setSaved([...next]);
    void set("sounds", next.join(","));
  };
  const saveAuto = (next: Autoplay | null) => {
    setSavedAuto(next);
    void set("sound_autoplay", next ?? "off");
  };

  const tap = (id: string) => {
    if (playing && auto && mix.includes(id)) return stopAmbient();
    const next = tapSound(mix, playing, id, many);
    if (next.playing) playAmbient(next.mix);
    else stopAmbient();
    saveMix(next.mix);
    if (savedAuto) saveAuto(null);
  };
  const setAuto = (from: Autoplay, on: boolean) => {
    saveAuto(on ? from : null);
    if (on) return autoplayAmbient(from);
    if (!playing) return;
    playAmbient(mix);
    saveMix(mix);
  };
  const setMany = (on: boolean) => {
    void set("sound_mix", on ? "on" : "off");
    if (on) return;
    const one = mix.slice(-1);
    if (playing && mix.length > 1) playAmbient(one);
    if (saved.length > 1) saveMix(saved.slice(-1));
  };

  const withSource = SOUNDS.filter((x) => x.source);
  const songsGroup = SOUND_GROUPS.find((g) => g.id === "lofi")!;
  const otherGroups = SOUND_GROUPS.filter((g) => g.id !== "lofi");
  const songsList = SOUNDS.filter((x) => x.group === "lofi");

  return (
    <div className="grid gap-[9px]">
      <Row icon={<IconMusic />} tone="indigo" title="Volume" about="Keep it low. You should forget it is there.">
        <Slider
          label="Volume"
          step={5}
          unit="%"
          value={volume}
          onChange={pickVolume}
          className="w-[13rem] max-[620px]:w-full"
        />
      </Row>

      <Row
        icon={<IconMusic />}
        tone="indigo"
        title="Mix sounds"
        about={`Rain over crickets, fire under a song. Up to ${MIX_MAX} at once.`}
      >
        <Switch label={many ? "On" : "Off"} checked={many} onChange={setMany} />
      </Row>

      <Row
        icon={<IconSparkle />}
        tone="indigo"
        title="Autoplay everything"
        about="Random sounds from the whole library, one after another."
      >
        <Switch label={auto === "all" ? "On" : "Off"} checked={auto === "all"} onChange={(on) => setAuto("all", on)} />
      </Row>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <GroupTitle className="mt-0 mb-0">Songs</GroupTitle>
        <Switch label="Autoplay" checked={auto === "lofi"} onChange={(on) => setAuto("lofi", on)} />
      </div>
      <div className="grid gap-[7px]">
        {songsList.map((x, idx) => (
          <Cassette
            key={x.id}
            name={x.name}
            colour={CASSETTE_COLOURS[idx % CASSETTE_COLOURS.length]}
            playing={playing && mix.includes(x.id)}
            onToggle={() => tap(x.id)}
          />
        ))}
      </div>

      <Text variant="small" block className="mt-1 text-gray">
        Songs by HoliznaCC0, free to use (CC0). They go quiet for videos and mock tests.
      </Text>

      <Row
        icon={<IconMusic />}
        tone="indigo"
        title={playing ? `Playing ${mixName(mix)}` : auto ? `Autoplay from ${autoplayName(auto)}` : mixName(mix)}
        about={
          playing && auto
            ? `Autoplay from ${autoplayName(auto)}: another one comes on every few minutes.`
            : "Plays on every page until you stop it. It goes quiet for videos and mock tests."
        }
        className="mt-2"
      >
        <div className="flex min-w-[9.5rem] items-center justify-end gap-2 max-[620px]:min-w-0 max-[620px]:justify-start">
          {playing && auto && (
            <Button size="sm" variant="secondary" shape="box" icon={<IconSkip />} onClick={nextAmbient}>
              Next
            </Button>
          )}
          <Button
            size="sm"
            variant={playing ? "secondary" : "primary"}
            shape="box"
            className="min-w-[5.25rem]"
            icon={playing ? <IconPauseFill /> : <IconPlay />}
            onClick={() => (playing ? stopAmbient() : auto ? autoplayAmbient(auto) : playAmbient(mix))}
          >
            {playing ? "Stop" : "Play"}
          </Button>
        </div>
      </Row>

      {otherGroups.map((g) => {
        const list = SOUNDS.filter((x) => x.group === g.id);
        return (
          <Fragment key={g.id}>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <GroupTitle className="mt-0 mb-0">{g.title}</GroupTitle>
              <Switch label="Autoplay" checked={auto === g.id} onChange={(on) => setAuto(g.id, on)} />
            </div>
            <Text variant="small" block className="text-gray">
              {g.about}
            </Text>
            <div className="grid gap-2">
              {list.map((x) => (
                <SoundTile
                  key={x.id}
                  name={x.name}
                  about={x.about}
                  icon={GROUP_ICON[g.id]}
                  tone={GROUP_TONE[g.id as Exclude<SoundGroup, "lofi">]}
                  playing={playing && mix.includes(x.id)}
                  loading={loading.includes(x.id)}
                  onClick={() => tap(x.id)}
                />
              ))}
            </div>
          </Fragment>
        );
      })}

      {songsGroup && withSource.length > 0 && (
        <div className="mt-1">
          <Disclosure title="Where these recordings come from">
            <Text variant="small">
              Shared freely by the people below and evened out in volume here. Non-song recordings were shortened, and
              the space ones slowed or softened.
            </Text>
            {withSource.map(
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
      )}
    </div>
  );
}
