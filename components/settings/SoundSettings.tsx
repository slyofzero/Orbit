"use client";
// Settings → Sounds: the library of ambient sounds (lib/sounds.ts). Pick a section, then a sound: a click plays it right
// away, on every page until it is stopped (lib/ambient.ts). Autoplay, for a section or the whole library, plays random
// ones by itself; picking a sound turns it off. What was played last is saved, so the rail's button brings it back. The
// volume follows the slider at once and is saved when it rests.

import { useEffect, useState, type ReactNode } from "react";
import { Button, Disclosure, Divider, Link, PickTiles, Slider, SoundTile, Switch, Text } from "@/components/ui";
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
  soundById,
  tapSound,
  type Autoplay,
  type SoundGroup,
} from "@/lib/sounds";

const ICONS: Record<SoundGroup, ReactNode> = {
  lofi: <IconMusic />,
  recorded: <IconPlanet />,
  space: <IconSparkle />,
  nature: <IconLeaf />,
  noise: <IconSoundWave />,
};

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
  // opens on the section of what plays, or would
  const [section, setSection] = useState<SoundGroup>(() =>
    !playing && auto && auto !== "all" ? auto : (soundById(mix[0])?.group ?? "lofi"),
  );
  const group = SOUND_GROUPS.find((g) => g.id === section)!;
  const sounds = SOUNDS.filter((x) => x.group === section);

  // changed in another tab: follow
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
    if (playing && auto && mix.includes(id)) return stopAmbient(); // only a stop: autoplay stays on for the next time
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
    playAmbient(mix); // what plays now stays
    saveMix(mix);
  };
  const setMany = (on: boolean) => {
    void set("sound_mix", on ? "on" : "off");
    if (on) return;
    const one = mix.slice(-1); // back to one at a time: the one added last stays
    if (playing && mix.length > 1) playAmbient(one);
    if (saved.length > 1) saveMix(saved.slice(-1));
  };

  return (
    <div>
      <Row
        title={playing ? `Playing ${mixName(mix)}` : auto ? `Autoplay from ${autoplayName(auto)}` : mixName(mix)}
        about={
          playing && auto
            ? `Autoplay from ${autoplayName(auto)}: another one comes on every few minutes.`
            : "Plays on every page until you stop it. It goes quiet for videos and mock tests."
        }
      >
        <div className="flex gap-2">
          {playing && auto && (
            <Button size="sm" variant="secondary" icon={<IconSkip />} onClick={nextAmbient}>
              Next
            </Button>
          )}
          <Button
            size="sm"
            variant={playing ? "secondary" : "primary"}
            icon={playing ? <IconPauseFill /> : <IconPlay />}
            onClick={() => (playing ? stopAmbient() : auto ? autoplayAmbient(auto) : playAmbient(mix))}
          >
            {playing ? "Stop" : "Play"}
          </Button>
        </div>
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
      <Row title="Autoplay everything" about="Random sounds from the whole library, one after another.">
        <Switch label={auto === "all" ? "On" : "Off"} checked={auto === "all"} onChange={(on) => setAuto("all", on)} />
      </Row>
      <Row
        title="Mix sounds"
        about={`Play up to ${MIX_MAX} together, such as rain over lofi. Autoplay plays one at a time.`}
      >
        <Switch label={many ? "On" : "Off"} checked={many} onChange={setMany} />
      </Row>
      <Divider />
      <GroupTitle>Pick a section</GroupTitle>
      <div className="mt-2 mb-3">
        <PickTiles
          label="Section"
          value={section}
          onChange={setSection}
          tiles={SOUND_GROUPS.map((g) => ({
            value: g.id,
            title: g.title,
            about: `${SOUNDS.filter((x) => x.group === g.id).length} sounds`,
            icon: ICONS[g.id],
            live: playing && mix.some((id) => soundById(id)?.group === g.id),
          }))}
        />
      </div>
      <Row title={group.title} about={group.about}>
        <Switch label="Autoplay" checked={auto === section} onChange={(on) => setAuto(section, on)} />
      </Row>
      <div className="mt-3 mb-5 grid grid-cols-2 gap-2 max-[700px]:grid-cols-1">
        {sounds.map((x) => (
          <SoundTile
            key={x.id}
            name={x.name}
            about={x.about}
            playing={playing && mix.includes(x.id)}
            loading={loading.includes(x.id)}
            onClick={() => tap(x.id)}
          />
        ))}
      </div>
      {sounds.some((x) => x.source) && (
        <Disclosure title="Where these recordings come from">
          <Text variant="small">
            They are shared freely by the people below, and evened out in volume here.{" "}
            {section !== "lofi" && "They were also shortened, and the space ones slowed or softened."}
          </Text>
          {sounds.map(
            (x) =>
              x.source && (
                <Text key={x.id} variant="small">
                  <Link href={x.source.url}>{x.name}</Link>
                  {`: ${x.source.credit}`}
                </Text>
              ),
          )}
        </Disclosure>
      )}
    </div>
  );
}
