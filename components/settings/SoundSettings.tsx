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
  IconPlus,
  IconRepeat,
  IconShuffle,
  IconSkip,
  IconSkipBack,
  IconSoundWave,
  IconSparkle,
  IconX,
} from "@/components/icons";
import { Cassette, type CassetteColour } from "@/components/rooftop";
import { LocalMusicPanel } from "@/components/settings/LocalMusicPanel";
import { Button, Disclosure, IconButton, Link, Slider, SoundTile, Switch, Tabs, Text, useToast } from "@/components/ui";
import type { SoundTileTone } from "@/components/ui/SoundTile";
import { useSaveSetting } from "@/components/settings/useSaveSetting";
import { useSoundVolume } from "@/components/utils/useSoundVolume";
import {
  AUDIO_QUEUE_SECONDS,
  addToAmbientQueue,
  autoplayAmbient,
  clearAmbientQueue,
  cycleAmbientLoop,
  playAmbient,
  prevAmbient,
  nextAmbient,
  removeFromAmbientQueue,
  seekAmbient,
  stopAmbient,
  toggleAmbientShuffle,
  useAmbient,
} from "@/lib/ambient";
import {
  cycleLocalLoop,
  hydrateLocalLibrary,
  nextLocalLibraryTrack,
  prevLocalLibraryTrack,
  seekLocalLibrary,
  setLocalLibraryVolume,
  toggleLocalLibraryPlay,
  toggleLocalShuffle,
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
  soundById,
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

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

type SoundSection = "songs" | "audio" | "playlists";
type AudioGroup = Exclude<SoundGroup, "lofi">;

export function SoundSettings({ s }: { s: Settings }) {
  const set = useSaveSetting();
  const toast = useToast();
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

  const songsList = SOUNDS.filter((x) => x.group === "lofi");
  const audioCount = SOUNDS.filter((x) => x.group !== "lofi").length;
  const currentGroup = audioGroups.find((g) => g.id === group) ?? audioGroups[0];
  const groupSounds = SOUNDS.filter((x) => x.group === currentGroup.id);
  const groupCredits = groupSounds.filter((x) => x.source);

  const localActiveTrack = local.tracks.find((t) => t.id === local.activeTrackId) ?? null;
  const controllingLocal = section === "playlists" && Boolean(localActiveTrack);
  const topPlaying = controllingLocal ? local.playing : playing;
  const topLoop = controllingLocal ? local.loop : ambient.loop;
  const topShuffle = controllingLocal ? local.shuffle : ambient.shuffle;
  const topLoopLabel = topLoop === "off" ? "Loop: Off" : topLoop === "all" ? "Loop: All" : "Loop: One";
  const activePlaylistLabel = controllingLocal
    ? local.activePlaylistId
      ? (local.playlists.find((p) => p.id === local.activePlaylistId)?.name ?? "All tracks")
      : "All tracks"
    : null;
  const playerTitle = controllingLocal
    ? localActiveTrack!.name
    : playing
      ? `Playing ${mixName(mix)}`
      : auto
        ? `Autoplay from ${autoplayName(auto)}`
        : mixName(mix) || "Silent";
  const playerSubtitle = controllingLocal
    ? `Local track · ${topLoopLabel} · Shuffle: ${topShuffle ? "On" : "Off"} · Autoplay: ${local.autoplay ? "On" : "Off"}`
    : playing && auto
      ? `${topLoopLabel} · Shuffle: ${topShuffle ? "On" : "Off"} · Autoplay from ${autoplayName(auto)}`
      : "Plays across pages · goes quiet for videos and mock tests";
  const onTopPlayClick = () => {
    if (controllingLocal) return toggleLocalLibraryPlay();
    if (playing) return stopAmbient();
    if (auto) return autoplayAmbient(auto);
    playAmbient(mix);
  };
  const onTopPrev = () => (controllingLocal ? prevLocalLibraryTrack() : prevAmbient());
  const onTopNext = () => (controllingLocal ? nextLocalLibraryTrack() : nextAmbient());
  const onTopShuffle = () => (controllingLocal ? toggleLocalShuffle() : toggleAmbientShuffle());
  const onTopLoop = () => (controllingLocal ? cycleLocalLoop() : cycleAmbientLoop());
  const activeAmbientSong = mix.map((id) => soundById(id)).find((x) => Boolean(x?.song)) ?? null;
  const showSeek = controllingLocal || Boolean(activeAmbientSong);
  const seekCurrent = controllingLocal ? local.currentTime : playing ? ambient.currentTime : 0;
  const seekDuration = controllingLocal
    ? local.duration
    : playing && ambient.duration > 0
      ? ambient.duration
      : (activeAmbientSong?.song ?? 0);
  const onSeek = (val: number) => {
    if (controllingLocal) seekLocalLibrary(val);
    else if (playing) seekAmbient(val);
  };

  return (
    <div className="grid min-w-0 gap-3.5">
      {/* Unified player card on top (transport, shuffle/loop, seek bar when local track is active, volume, mix, auto) */}
      <div className="grid min-w-0 gap-2 rounded-[11px] border border-line bg-sheet-2/55 px-3 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <IconButton label="Previous track" size="sm" className="shrink-0" onClick={onTopPrev}>
              <IconSkipBack className="size-3.5" />
            </IconButton>
            <Button
              size="sm"
              variant={topPlaying ? "secondary" : "primary"}
              shape="box"
              icon={topPlaying ? <IconPauseFill /> : <IconPlay />}
              onClick={onTopPlayClick}
              className="w-[92px] max-w-[92px] shrink-0 justify-center"
            >
              {topPlaying ? "Pause" : "Play"}
            </Button>
            <IconButton label="Next track" size="sm" className="shrink-0" onClick={onTopNext}>
              <IconSkip className="size-3.5" />
            </IconButton>
            <IconButton
              label={topShuffle ? "Shuffle: On" : "Shuffle: Off"}
              size="sm"
              variant={topShuffle ? "outline" : "ghost"}
              onClick={onTopShuffle}
              className={topShuffle ? "shrink-0 text-accent" : "shrink-0 text-gray"}
            >
              <IconShuffle on={topShuffle} className="size-3.5" />
            </IconButton>
            <IconButton
              label={topLoopLabel}
              size="sm"
              variant={topLoop !== "off" ? "outline" : "ghost"}
              onClick={onTopLoop}
              className={topLoop !== "off" ? "shrink-0 text-accent" : "shrink-0 text-gray"}
            >
              <IconRepeat mode={topLoop} className="size-3.5" />
            </IconButton>
            <span title={playerSubtitle} className="min-w-0 truncate text-[13px] font-bold text-ink">
              {playerTitle}
            </span>
            {activePlaylistLabel && (
              <span className="shrink-0 rounded-full bg-sheet px-2 py-0.5 text-[11px] font-semibold text-gray">
                {activePlaylistLabel}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center max-[620px]:w-full">
            <Slider
              label="Volume"
              step={5}
              unit="%"
              value={volume}
              onChange={pickVolume}
              className="w-[8.5rem] max-[620px]:w-full"
            />
          </div>
        </div>

        {showSeek && (
          <div className="flex min-w-0 items-center gap-2">
            <Text variant="small" className="w-9 shrink-0 font-mono text-[11px] text-gray tabular-nums">
              {fmtSec(seekCurrent)}
            </Text>
            <input
              type="range"
              min={0}
              max={Math.max(1, seekDuration)}
              step={1}
              value={Math.min(seekCurrent, seekDuration || 0)}
              aria-label="Seek position"
              disabled={!controllingLocal && !playing}
              onChange={(e) => onSeek(Number(e.target.value))}
              className="block h-5 w-full min-w-0 flex-1 cursor-pointer accent-accent disabled:cursor-default disabled:opacity-50"
            />
            <Text variant="small" className="w-9 shrink-0 text-right font-mono text-[11px] text-gray tabular-nums">
              {fmtSec(seekDuration)}
            </Text>
          </div>
        )}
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
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Switch label="Autoplay songs" checked={auto === "lofi"} onChange={(on) => setAuto("lofi", on)} />
          </div>
          <div className="grid grid-cols-2 gap-2 max-[620px]:grid-cols-1">
            {songsList.map((x, idx) => {
              const currentId = playing && mix.length === 1 ? mix[0] : null;
              const tailId = ambient.queue.length > 0 ? ambient.queue[ambient.queue.length - 1] : currentId;
              const blocked = tailId === x.id;
              return (
                <Cassette
                  key={x.id}
                  name={x.name}
                  meta={x.song ? fmtSec(x.song) : undefined}
                  colour={CASSETTE_COLOURS[idx % CASSETTE_COLOURS.length]}
                  playing={playing && mix.includes(x.id)}
                  onToggle={() => tap(x.id)}
                  className="px-2.5 text-sm"
                  action={
                    <IconButton
                      label={
                        blocked
                          ? ambient.queue.length > 0
                            ? `${x.name} is already last in queue`
                            : `${x.name} is currently playing`
                          : `Queue ${x.name}`
                      }
                      size="sm"
                      disabled={blocked}
                      onClick={() => {
                        if (addToAmbientQueue(x.id)) toast(`Queued **${x.name}**`, "success");
                      }}
                      className="size-7 shrink-0"
                    >
                      <IconPlus className="size-3.5" />
                    </IconButton>
                  }
                />
              );
            })}
          </div>
          {ambient.queue.length > 0 && (
            <div className="grid min-w-0 gap-1.5 rounded-[12px] border border-line bg-sheet-2/35 p-3">
              <div className="flex items-center justify-between gap-2">
                <Text variant="small" className="font-bold text-ink">
                  Up next ({ambient.queue.length})
                </Text>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="secondary" shape="box" icon={<IconSkip />} onClick={nextAmbient}>
                    Play next
                  </Button>
                  <Button size="sm" variant="ghost" onClick={clearAmbientQueue}>
                    Clear
                  </Button>
                </div>
              </div>
              <div className="grid min-w-0 gap-1">
                {ambient.queue.map((id, idx) => {
                  const item = soundById(id);
                  if (!item) return null;
                  return (
                    <div
                      key={`${id}-${idx}`}
                      className="flex min-w-0 items-center justify-between gap-2 rounded-[8px] bg-sheet/70 px-2.5 py-1.5"
                    >
                      <span title={item.name} className="min-w-0 truncate text-[12.5px] font-medium text-ink">
                        {item.name}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="font-mono text-[11px] text-gray tabular-nums">
                          {fmtSec(item.song ?? AUDIO_QUEUE_SECONDS)}
                        </span>
                        <IconButton
                          label={`Remove ${item.name} from queue`}
                          size="sm"
                          onClick={() => removeFromAmbientQueue(idx)}
                        >
                          <IconX className="size-3.5" />
                        </IconButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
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
            {groupSounds.map((x) => {
              const currentId = playing && mix.length === 1 ? mix[0] : null;
              const tailId = ambient.queue.length > 0 ? ambient.queue[ambient.queue.length - 1] : currentId;
              const blocked = tailId === x.id;
              return (
                <SoundTile
                  key={x.id}
                  name={x.name}
                  about={x.about}
                  icon={GROUP_ICON[currentGroup.id]}
                  tone={GROUP_TONE[currentGroup.id]}
                  playing={playing && mix.includes(x.id)}
                  loading={loading.includes(x.id)}
                  onClick={() => tap(x.id)}
                  action={
                    <IconButton
                      label={
                        blocked
                          ? ambient.queue.length > 0
                            ? `${x.name} is already last in queue`
                            : `${x.name} is currently playing`
                          : `Queue ${x.name} (3 min)`
                      }
                      size="sm"
                      disabled={blocked}
                      onClick={() => {
                        if (addToAmbientQueue(x.id)) toast(`Queued **${x.name}** (3:00)`, "success");
                      }}
                      className="size-7 shrink-0"
                    >
                      <IconPlus className="size-3.5" />
                    </IconButton>
                  }
                />
              );
            })}
          </div>
          {ambient.queue.length > 0 && (
            <div className="grid min-w-0 gap-1.5 rounded-[12px] border border-line bg-sheet-2/35 p-3">
              <div className="flex items-center justify-between gap-2">
                <Text variant="small" className="font-bold text-ink">
                  Up next ({ambient.queue.length})
                </Text>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="secondary" shape="box" icon={<IconSkip />} onClick={nextAmbient}>
                    Play next
                  </Button>
                  <Button size="sm" variant="ghost" onClick={clearAmbientQueue}>
                    Clear
                  </Button>
                </div>
              </div>
              <div className="grid min-w-0 gap-1">
                {ambient.queue.map((id, idx) => {
                  const item = soundById(id);
                  if (!item) return null;
                  return (
                    <div
                      key={`${id}-${idx}`}
                      className="flex min-w-0 items-center justify-between gap-2 rounded-[8px] bg-sheet/70 px-2.5 py-1.5"
                    >
                      <span title={item.name} className="min-w-0 truncate text-[12.5px] font-medium text-ink">
                        {item.name}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="font-mono text-[11px] text-gray tabular-nums">
                          {fmtSec(item.song ?? AUDIO_QUEUE_SECONDS)}
                        </span>
                        <IconButton
                          label={`Remove ${item.name} from queue`}
                          size="sm"
                          onClick={() => removeFromAmbientQueue(idx)}
                        >
                          <IconX className="size-3.5" />
                        </IconButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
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
