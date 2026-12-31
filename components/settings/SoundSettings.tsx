"use client";
// Settings → Sounds:
//   - Compact always-visible player bar on top (Play/Stop, Prev/Next/Loop when local track active, Volume)
//   - Top-level tabs: Songs (3-col cassette grid) | Audio (category pills, 2-col grid) | Playlists (local offline
//     IndexedDB music library with custom playlists, queue, loop off/all/one, and shuffle)

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  IconLeaf,
  IconMusic,
  IconPauseFill,
  IconPlanet,
  IconPlay,
  IconRepeat,
  IconShuffle,
  IconSkip,
  IconSkipBack,
  IconSoundWave,
  IconSparkle,
} from "@/components/icons";
import { Cassette, type CassetteColour } from "@/components/rooftop";
import { LocalMusicPanel } from "@/components/settings/LocalMusicPanel";
import { QueueButton } from "@/components/settings/QueueButton";
import { QueueList } from "@/components/settings/QueueList";
import { Button, Disclosure, IconButton, Link, Slider, SoundTile, Tabs, Text } from "@/components/ui";
import type { SoundTileTone } from "@/components/ui/SoundTile";
import { useSaveSetting } from "@/components/settings/useSaveSetting";
import { useSoundVolume } from "@/components/utils/useSoundVolume";
import {
  AUDIO_QUEUE_SECONDS,
  addToAmbientQueue,
  clearAmbientQueue,
  cycleAmbientLoop,
  mixToResume,
  playAmbient,
  prevAmbient,
  nextAmbient,
  removeFromAmbientQueue,
  reorderAmbientQueue,
  seekAmbient,
  stopAmbient,
  toggleAmbientShuffle,
  useAmbient,
  useAmbientProgress,
} from "@/lib/ambient";
import {
  cycleLocalLoop,
  hydrateLocalLibrary,
  nextLocalLibraryTrack,
  prevLocalLibraryTrack,
  seekLocalLibrary,
  toggleLocalLibraryPlay,
  toggleLocalShuffle,
  useLocalLibrary,
  useLocalProgress,
} from "@/lib/localLibrary";
import type { Settings } from "@/lib/settings";
import { SOUNDS, SOUND_GROUPS, mixName, songIn, songTime, soundById, tapSound, type SoundGroup } from "@/lib/sounds";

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

  const [volume, pickVolume] = useSoundVolume(s.sound_volume);
  const mix = playing ? ambient.mix : mixToResume(s.sounds);
  useEffect(() => void hydrateLocalLibrary(), []);

  const tap = (id: string) => {
    const next = tapSound(mix, playing, id, s.sound_mix === "on");
    if (next.playing) playAmbient(next.mix);
    else stopAmbient();
    void set("sounds", next.mix.join(","));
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
  const playerTitle = controllingLocal ? localActiveTrack!.name : playing ? `Playing ${mixName(mix)}` : mixName(mix);
  const playerSubtitle = controllingLocal
    ? `Local track · ${topLoopLabel} · Shuffle: ${topShuffle ? "On" : "Off"}`
    : "Plays across pages · goes quiet for videos and mock tests";
  const onTopPlayClick = () => {
    if (controllingLocal) return toggleLocalLibraryPlay();
    if (playing) return stopAmbient();
    playAmbient(mix);
  };
  const onTopPrev = () => (controllingLocal ? prevLocalLibraryTrack() : prevAmbient());
  const onTopNext = () => (controllingLocal ? nextLocalLibraryTrack() : nextAmbient());
  const onTopShuffle = () => (controllingLocal ? toggleLocalShuffle() : toggleAmbientShuffle());
  const onTopLoop = () => (controllingLocal ? cycleLocalLoop() : cycleAmbientLoop());
  const song = songIn(mix);
  const ambientTail = ambient.queue.length
    ? ambient.queue[ambient.queue.length - 1]
    : playing && mix.length === 1
      ? mix[0]
      : null;
  const ambientQueue = (
    <QueueList
      items={ambient.queue.map((id, idx) => ({
        key: `${id}-${idx}`,
        name: soundById(id)!.name,
        meta: songTime(soundById(id)!.song ?? AUDIO_QUEUE_SECONDS),
      }))}
      onMove={reorderAmbientQueue}
      onRemove={removeFromAmbientQueue}
      onPlayNext={nextAmbient}
      onClear={clearAmbientQueue}
    />
  );

  return (
    <div className="grid min-w-0 gap-3.5">
      {/* Unified player card on top (transport, shuffle/loop, seek bar when local track is active, volume) */}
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

        {(controllingLocal || song) && (
          <SeekBar
            local={controllingLocal}
            length={controllingLocal ? localActiveTrack!.duration : soundById(song!)!.song!}
            onSeek={(sec) => (controllingLocal ? seekLocalLibrary(sec) : seekAmbient(sec, s.sounds))}
          />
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
          <div className="grid grid-cols-2 gap-2 max-[620px]:grid-cols-1">
            {songsList.map((x, idx) => (
              <Cassette
                key={x.id}
                name={x.name}
                meta={x.song ? songTime(x.song) : undefined}
                colour={CASSETTE_COLOURS[idx % CASSETTE_COLOURS.length]}
                playing={playing && mix.includes(x.id)}
                onToggle={() => tap(x.id)}
                className="px-2.5 text-sm"
                action={
                  <QueueButton
                    name={x.name}
                    queue={ambient.queue}
                    blocked={ambientTail === x.id}
                    onQueue={() => addToAmbientQueue(x.id)}
                  />
                }
              />
            ))}
          </div>
          {ambientQueue}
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
                action={
                  <QueueButton
                    name={x.name}
                    queue={ambient.queue}
                    blocked={ambientTail === x.id}
                    length="3 min"
                    onQueue={() => addToAmbientQueue(x.id)}
                  />
                }
              />
            ))}
          </div>
          {ambientQueue}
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

/** The song's clock and seek bar. On its own, so that only it redraws while the song goes on. `length`: the song's own,
 *  until its file is read. */
function SeekBar({ local, length, onSeek }: { local: boolean; length: number; onSeek: (sec: number) => void }) {
  const ofLocal = useLocalProgress();
  const ofAmbient = useAmbientProgress();
  const now = local ? ofLocal : ofAmbient;
  const duration = now.duration || length;
  const clock = "w-9 shrink-0 font-mono text-[11px] text-gray tabular-nums";
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Text variant="small" className={clock}>
        {songTime(now.currentTime)}
      </Text>
      <input
        type="range"
        min={0}
        max={Math.max(1, duration)}
        step={1}
        value={Math.min(now.currentTime, duration)}
        aria-label="Seek position"
        onChange={(e) => onSeek(Number(e.target.value))}
        className="block h-5 w-full min-w-0 flex-1 cursor-pointer accent-accent"
      />
      <Text variant="small" className={`${clock} text-right`}>
        {songTime(duration)}
      </Text>
    </div>
  );
}
