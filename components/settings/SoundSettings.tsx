"use client";
// Settings → Sounds:
//   - Compact always-visible player bar on top (Play/Stop, Prev/Next/Loop when local track active, Volume, Mix, Autoplay all)
//   - Top-level tabs: Songs (3-col cassette grid) | Audio (category pills, 2-col grid) | Playlists (local offline
//     IndexedDB music library with custom playlists, queue, autoplay, loop off/all/one, and shuffle)

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  IconLeaf,
  IconMusic,
  IconPauseFill,
  IconPlanet,
  IconPlay,
  IconRepeat,
  IconSkip,
  IconSkipBack,
  IconSoundWave,
  IconSparkle,
} from "@/components/icons";
import { Cassette, type CassetteColour } from "@/components/rooftop";
import { LocalMusicPanel } from "@/components/settings/LocalMusicPanel";
import { Button, Disclosure, IconButton, Link, Slider, SoundTile, Switch, Tabs, Text } from "@/components/ui";
import type { SoundTileTone } from "@/components/ui/SoundTile";
import { useSaveSetting } from "@/components/settings/useSaveSetting";
import { useSoundVolume } from "@/components/utils/useSoundVolume";
import { autoplayAmbient, nextAmbient, playAmbient, stopAmbient, useAmbient } from "@/lib/ambient";
import {
  cycleLocalLoop,
  hydrateLocalLibrary,
  nextLocalLibraryTrack,
  prevLocalLibraryTrack,
  rememberAmbientAudio,
  setLocalLibraryVolume,
  toggleLocalLibraryPlay,
  useLocalLibrary,
} from "@/lib/localLibrary";
import type { Settings } from "@/lib/settings";
import {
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

type SoundSection = "songs" | "audio" | "playlists";
type AudioGroup = Exclude<SoundGroup, "lofi">;

export function SoundSettings({ s }: { s: Settings }) {
  const set = useSaveSetting();
  const ambient = useAmbient();
  const { playing, loading } = ambient;
  const local = useLocalLibrary();

  const [section, setSection] = useState<SoundSection>("songs");
  const audioGroups = useMemo(
    () => SOUND_GROUPS.filter((g): g is { id: AudioGroup; title: string; about: string } => g.id !== "lofi"),
    [],
  );
  const [group, setGroup] = useState<AudioGroup>(audioGroups[0]?.id ?? "recorded");

  // Ambient mix state
  const [saved, setSaved] = useState(() => readMix(s.sounds) ?? []);
  const [savedAuto, setSavedAuto] = useState(() => readAutoplay(s.sound_autoplay));
  const [volume, rawPickVolume] = useSoundVolume(s.sound_volume);
  const many = s.sound_mix === "on";
  const mix = playing ? ambient.mix : saved;
  const auto = playing ? ambient.auto : savedAuto;

  useEffect(() => setSaved(readMix(s.sounds) ?? []), [s.sounds]);
  useEffect(() => setSavedAuto(readAutoplay(s.sound_autoplay)), [s.sound_autoplay]);
  useEffect(() => {
    void hydrateLocalLibrary();
  }, []);

  const pickVolume = (v: number) => {
    rawPickVolume(v);
    setLocalLibraryVolume(v);
  };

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
    if (next.playing) {
      rememberAmbientAudio();
      playAmbient(next.mix);
    } else stopAmbient();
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

  const songsList = SOUNDS.filter((x) => x.group === "lofi");
  const audioCount = SOUNDS.filter((x) => x.group !== "lofi").length;
  const currentGroup = audioGroups.find((g) => g.id === group) ?? audioGroups[0];
  const groupSounds = SOUNDS.filter((x) => x.group === currentGroup.id);
  const groupCredits = groupSounds.filter((x) => x.source);

  const localActiveTrack = local.tracks.find((t) => t.id === local.activeTrackId) ?? null;
  const controllingLocal = section === "playlists" && Boolean(localActiveTrack);
  const topPlaying = controllingLocal ? local.playing : playing;
  const playerTitle = controllingLocal
    ? `${local.playing ? "Playing" : "Paused"} ${localActiveTrack!.name}`
    : playing
      ? `Playing ${mixName(mix)}`
      : auto
        ? `Autoplay from ${autoplayName(auto)}`
        : mixName(mix) || "Silent";
  const playerSubtitle = controllingLocal
    ? `Local track · Loop: ${local.loop} · Autoplay: ${local.autoplay ? "on" : "off"} · Volume synced`
    : playing && auto
      ? `Autoplay from ${autoplayName(auto)} · switches every few minutes`
      : "Plays across pages · goes quiet for videos and mock tests";
  const onTopPlayClick = () => {
    if (controllingLocal) return toggleLocalLibraryPlay();
    if (playing) return stopAmbient();
    if (auto) return autoplayAmbient(auto);
    playAmbient(mix);
  };

  return (
    <div className="grid min-w-0 gap-3.5">
      {/* Slim single-row player strip so Songs, Audio, and Playlists get the focus */}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-[11px] border border-line bg-sheet-2/55 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          {controllingLocal && (
            <IconButton label="Previous track" size="sm" onClick={prevLocalLibraryTrack}>
              <IconSkipBack className="size-3.5" />
            </IconButton>
          )}
          <Button
            size="sm"
            variant={topPlaying ? "secondary" : "primary"}
            shape="box"
            icon={topPlaying ? <IconPauseFill /> : <IconPlay />}
            onClick={onTopPlayClick}
          >
            {topPlaying ? "Stop" : "Play"}
          </Button>
          {controllingLocal && (
            <>
              <IconButton label="Next track" size="sm" onClick={nextLocalLibraryTrack}>
                <IconSkip className="size-3.5" />
              </IconButton>
              <IconButton
                label={`Loop: ${local.loop}`}
                size="sm"
                variant={local.loop !== "off" ? "outline" : "ghost"}
                onClick={cycleLocalLoop}
                className={local.loop !== "off" ? "text-accent" : "text-gray"}
              >
                <IconRepeat mode={local.loop} className="size-3.5" />
              </IconButton>
            </>
          )}
          {!controllingLocal && playing && auto && (
            <IconButton label="Next sound" size="sm" onClick={nextAmbient}>
              <IconSkip className="size-3.5" />
            </IconButton>
          )}
          <span title={playerSubtitle} className="max-w-[14rem] truncate text-[13px] font-bold text-ink">
            {playerTitle}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 max-[620px]:w-full max-[620px]:justify-between">
          <div className="flex items-center gap-2">
            <Slider
              label="Volume"
              step={5}
              unit="%"
              value={volume}
              onChange={pickVolume}
              className="w-[8.5rem] max-[440px]:w-full"
            />
          </div>
          <div className="flex items-center gap-2.5">
            <Switch label="Mix" checked={many} onChange={setMany} />
            <Switch label="Auto" checked={auto === "all"} onChange={(on) => setAuto("all", on)} />
          </div>
        </div>
      </div>

      {/* Primary switcher: Songs | Audio | Playlists */}
      <Tabs
        label="Sounds section"
        shape="underline"
        value={section}
        onChange={setSection}
        tabs={[
          { value: "songs", label: "Songs", count: songsList.length },
          { value: "audio", label: "Audio", count: audioCount },
          { value: "playlists", label: "Playlists", count: local.tracks.length },
        ]}
      />

      {section === "songs" && (
        <div className="grid gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Text variant="small" className="text-gray">
              Songs by HoliznaCC0, free to use (CC0).
            </Text>
            <Switch label="Autoplay songs" checked={auto === "lofi"} onChange={(on) => setAuto("lofi", on)} />
          </div>
          <div className="grid grid-cols-3 gap-2 max-[820px]:grid-cols-2 max-[560px]:grid-cols-1">
            {songsList.map((x, idx) => (
              <Cassette
                key={x.id}
                name={x.name}
                colour={CASSETTE_COLOURS[idx % CASSETTE_COLOURS.length]}
                playing={playing && mix.includes(x.id)}
                onToggle={() => tap(x.id)}
                className="gap-2 px-2.5 text-sm"
              />
            ))}
          </div>
        </div>
      )}

      {section === "audio" && (
        <div className="grid gap-3">
          {/* Category switcher: jump straight to Real space / Imagined space / Nature / Plain noise without scrolling */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Tabs
              label="Audio category"
              shape="pills"
              value={group}
              onChange={setGroup}
              tabs={audioGroups.map((g) => ({
                value: g.id,
                label: g.title,
                count: SOUNDS.filter((x) => x.group === g.id).length,
              }))}
            />
            <Switch
              label="Autoplay"
              checked={auto === currentGroup.id}
              onChange={(on) => setAuto(currentGroup.id, on)}
            />
          </div>
          <Text variant="small" block className="-mt-1 text-gray">
            {currentGroup.about}
          </Text>
          <div className="grid grid-cols-2 gap-2 max-[680px]:grid-cols-1">
            {groupSounds.map((x) => (
              <SoundTile
                key={x.id}
                name={x.name}
                about={x.about}
                icon={GROUP_ICON[currentGroup.id]}
                tone={GROUP_TONE[currentGroup.id]}
                playing={playing && mix.includes(x.id)}
                loading={loading.includes(x.id)}
                onClick={() => tap(x.id)}
              />
            ))}
          </div>
          {groupCredits.length > 0 && (
            <Disclosure title="Where these recordings come from">
              <Text variant="small">
                Shared freely by the people below and evened out in volume here. Non-song recordings were shortened, and
                the space ones slowed or softened.
              </Text>
              {groupCredits.map(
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
      )}

      {section === "playlists" && <LocalMusicPanel />}
    </div>
  );
}
