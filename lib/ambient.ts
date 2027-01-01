"use client";
// Plays the ambient sounds (library: lib/sounds.ts) with Web Audio, on every page of this tab: AppFrame keeps it in step
// with the settings. Each sound is loaded when it is first asked for, made into a loop without a seam, and fades in and
// out. Nothing plays before the user asks: a visit always starts silent (browsers would block it anyway).
// Only one tab plays: starting here stops the others. While something else needs the ears (a video, a mock test:
// lib/hush.ts) the sounds fade out and come back by themselves.
// Songs play one after another without end: the queue first, then the next one of the group (or a random one with
// shuffle), or the same one again with loop. Any other sound keeps going until something else is asked for.

import { useEffect } from "react";
import { isHushed, onHushChange } from "@/lib/hush";
import { closeLastAudio, readLastAudio, saveLastAudio } from "@/lib/lastAudio";
import { liveStore } from "@/lib/liveStore";
import { SETTING_DEFAULTS } from "@/lib/settings";
import {
  clampLevel,
  loopChannel,
  measureBufferLoudness,
  moveQueueItem,
  nextSound,
  normalizeGain,
  readLevels,
  readMix,
  resumeMix,
  songIn,
  soundById,
  soundFile,
  stepSound,
  volumeGain,
  withSound,
} from "@/lib/sounds";

const FADE_S = 1.2;
const LOOP_FADE_S = 4;
const TRIM_S = 0.06;
const WAIT_MS = 15_000;
const SONG_RATE = 32_000; // plenty for lofi, and a third less memory than the usual 48,000
const LEVELS_KEY = "orbit-ambient-levels";
const SAVE_INTERVAL_MS = 2500;
const HISTORY = 50;
/** A sound that has no end of its own makes room for the queue after this long. */
export const AUDIO_QUEUE_SECONDS = 180;

function loadStoredLevels(): Record<string, number> {
  try {
    return typeof localStorage === "undefined" ? {} : readLevels(localStorage.getItem(LEVELS_KEY));
  } catch {
    return {};
  }
}

function saveStoredLevels(next: Record<string, number>) {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(LEVELS_KEY, JSON.stringify(next));
  } catch {
    // storage may be unavailable or full
  }
}

export type AmbientLoopMode = "off" | "one";

/** `mix`: what plays now. `loading`: the ids that were asked for and can't be heard yet. `levels`: optional per-sound
 *  gain (0..1, default 1). `loop` / `shuffle` / `queue`: what comes after a song. */
export type AmbientState = {
  playing: boolean;
  mix: readonly string[];
  loading: readonly string[];
  levels: Readonly<Record<string, number>>;
  loop: AmbientLoopMode;
  shuffle: boolean;
  queue: readonly string[];
};
const SILENT: AmbientState = {
  playing: false,
  mix: [],
  loading: [],
  levels: {},
  loop: "off",
  shuffle: false,
  queue: [],
};

let levels: Record<string, number> = loadStoredLevels();
const store = liveStore<AmbientState>({ ...SILENT, levels }, SILENT);
const { put } = store;
export const useAmbient = store.use;

/** How far the song is, in seconds (0 of 0 when no song plays or waits). Apart from the state above because it changes
 *  four times a second: only a seek bar should follow it. */
export type AudioProgress = { currentTime: number; duration: number };
const NO_PROGRESS: AudioProgress = { currentTime: 0, duration: 0 };
const progress = liveStore<AudioProgress>(savedProgress(), NO_PROGRESS);
export const useAmbientProgress = progress.use;

function savedProgress(): AudioProgress {
  const last = readLastAudio();
  const song = last?.source === "ambient" && last.soundId ? soundById(last.soundId)?.song : undefined;
  return song ? { currentTime: Math.min(song, last?.positionSec ?? 0), duration: song } : NO_PROGRESS;
}

const failures = new Set<(id: string) => void>();
const starts = new Set<() => void>();
/** Calls `f` whenever the sounds start (uploaded music makes room for them). */
export const onAmbientStart = (f: () => void) => void starts.add(f);

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let volume = 50;
let wanted: readonly string[] = [];
let paused: readonly string[] = []; // the mix that was stopped, for the play button
type Voice = {
  gain: GainNode;
  node: AudioBufferSourceNode;
  buffer: AudioBuffer;
  startedAt: number;
  offset: number;
};
const voices = new Map<string, Voice>();
const normGains = new Map<string, number>();
const loading = new Set<string>();
let sleep: ReturnType<typeof setTimeout> | undefined;
let queueTimer: ReturnType<typeof setTimeout> | undefined;
let progressTimer: ReturnType<typeof setInterval> | undefined;
let lastSavedAt = 0;
let played: string[] = []; // newest last: the one that plays, or was stopped
let unloadBound = false;

const mainOf = (mix: readonly string[]): string | undefined => songIn(mix) ?? mix[0];

function songNow(): { id: string; cur: number; dur: number } | null {
  const id = songIn(wanted);
  const v = id ? voices.get(id) : undefined;
  if (!id || !v || !ctx) return null;
  const dur = v.buffer.duration;
  return { id, cur: Math.min(dur, Math.max(0, v.offset + (ctx.currentTime - v.startedAt))), dur };
}

function savePosition() {
  const song = songNow();
  if (!song) return;
  lastSavedAt = Date.now();
  saveLastAudio({ source: "ambient", soundId: song.id, positionSec: song.cur });
}

function syncProgress() {
  const song = songNow();
  if (!song) return;
  progress.put({ currentTime: song.cur, duration: song.dur });
  if (Date.now() - lastSavedAt >= SAVE_INTERVAL_MS) savePosition();
}

const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("orbit-ambient");
if (channel) channel.onmessage = () => stopAmbient();

function glide(p: AudioParam, to: number, secs: number) {
  const t = ctx!.currentTime;
  p.cancelScheduledValues(t);
  p.setValueAtTime(p.value, t);
  p.linearRampToValueAtTime(to, t + secs);
}

/** Loudness, hush and rest: when nothing should be heard the audio engine sleeps, so it costs no battery. */
function level() {
  if (!ctx || !master) return;
  clearTimeout(sleep);
  const heard = store.get().playing && !isHushed();
  if (heard) void ctx.resume();
  else sleep = setTimeout(() => void ctx?.suspend(), FADE_S * 1000 + 200);
  glide(master.gain, heard ? volumeGain(volume) : 0, heard ? 0.4 : FADE_S);
}
onHushChange(level);

async function load(id: string): Promise<AudioBuffer> {
  const r = await fetch(soundFile(id));
  if (!r.ok) throw new Error(String(r.status));
  const file = await r.arrayBuffer();
  // a song has its own start and end: nothing is blended
  if (soundById(id)?.song) {
    const buf = await new OfflineAudioContext(2, 1, SONG_RATE).decodeAudioData(file);
    const { rmsDb, peak } = measureBufferLoudness(
      Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c)),
    );
    normGains.set(id, normalizeGain(rmsDb, undefined, peak));
    return buf;
  }
  const raw = await ctx!.decodeAudioData(file);
  const rate = raw.sampleRate;
  const parts = Array.from({ length: raw.numberOfChannels }, (_, c) =>
    loopChannel(raw.getChannelData(c), LOOP_FADE_S * rate, Math.round(TRIM_S * rate)),
  );
  const { rmsDb, peak } = measureBufferLoudness(parts);
  normGains.set(id, normalizeGain(rmsDb, undefined, peak));
  const loop = ctx!.createBuffer(parts.length, parts[0].length, rate);
  parts.forEach((p, c) => loop.getChannelData(c).set(p));
  return loop;
}

function drop(id: string) {
  const v = voices.get(id);
  if (!v || !ctx) return;
  voices.delete(id);
  glide(v.gain.gain, 0, FADE_S);
  v.node.stop(ctx.currentTime + FADE_S + 0.1);
}

/** Starts `buffer` at `offset` seconds as the voice of `id`. A song ends once, anything else loops. */
function sing(id: string, buffer: AudioBuffer, gain: GainNode, offset: number) {
  const node = ctx!.createBufferSource();
  node.buffer = buffer;
  node.loop = !soundById(id)?.song;
  node.connect(gain);
  node.onended = () => {
    if (voices.get(id)?.node === node) songOver(id); // not when it was stopped or moved
  };
  node.start(0, offset);
  voices.set(id, { node, gain, buffer, startedAt: ctx!.currentTime, offset });
}

async function raise(id: string) {
  if (voices.has(id) || loading.has(id)) return;
  loading.add(id);
  put({ loading: [...loading] });
  try {
    const buffer = await load(id);
    if (!store.get().playing || !wanted.includes(id) || !ctx || !master) return; // changed their mind meanwhile
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(master);
    const from = id === songIn(wanted) ? resumeAt(id) : 0;
    sing(id, buffer, gain, from < buffer.duration - 1 ? from : 0);
    glide(gain.gain, (levels[id] ?? 1) * (normGains.get(id) ?? 1), FADE_S);
    syncProgress();
  } catch {
    if (store.get().playing && wanted.includes(id)) {
      wanted = wanted.filter((x) => x !== id);
      if (!wanted.length) stopAmbient();
      else put({ mix: wanted });
      for (const f of failures) f(id);
    }
  } finally {
    loading.delete(id);
    put({ loading: [...loading] });
  }
}

/** Where a song carries on: the saved spot if it was the last one heard, else its start. */
function resumeAt(id: string): number {
  const last = readLastAudio();
  return last?.source === "ambient" && last.soundId === id ? (last.positionSec ?? 0) : 0;
}

/** Plays exactly these sounds together, until told otherwise. Call it from a click the first time, or the browser stays
 *  silent. */
export function playAmbient(mix: readonly string[]) {
  const main = mainOf(mix);
  if (!main) return stopAmbient();
  try {
    ctx ??= new AudioContext();
  } catch {
    return; // no sound here
  }
  if (!master) {
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
  }
  if (!store.get().playing) channel?.postMessage("playing");
  for (const f of starts) f();
  if (!unloadBound && typeof window !== "undefined") {
    unloadBound = true;
    window.addEventListener("pagehide", savePosition);
  }

  wanted = [...mix];
  if (played[played.length - 1] !== main) played = [...played, main].slice(-HISTORY);
  const song = soundById(main)?.song;
  const from = song ? resumeAt(main) : 0;
  if (!voices.has(main)) saveLastAudio({ source: "ambient", soundId: main, ...(song ? { positionSec: from } : {}) });
  clearInterval(progressTimer);
  if (song) {
    if (!voices.has(main)) progress.put({ currentTime: from, duration: song });
    progressTimer = setInterval(syncProgress, 250);
  } else progress.put(NO_PROGRESS);
  put({ playing: true, mix: wanted });
  level();
  for (const id of [...voices.keys()]) if (!wanted.includes(id)) drop(id);
  for (const id of wanted) void raise(id);
  armQueue(true);
}

export function stopAmbient() {
  if (!store.get().playing) return;
  syncProgress();
  savePosition();
  clearTimeout(queueTimer);
  queueTimer = undefined;
  clearInterval(progressTimer);
  paused = wanted;
  wanted = [];
  for (const id of [...voices.keys()]) drop(id);
  put({ playing: false, mix: [] });
  level();
}

/** Stops, and the player goes away until something plays again. The play button and Ctrl+. still bring it back. */
export function closeAmbient() {
  stopAmbient();
  played = [];
  closeLastAudio();
}

/** What the play button plays while it is silent: what was stopped, else what was heard last (or a first song). `saved`
 *  is the setting `sounds`. */
export function mixToResume(saved: string = SETTING_DEFAULTS.sounds): readonly string[] {
  if (paused.length) return paused;
  const last = readLastAudio();
  return resumeMix(
    saved === SETTING_DEFAULTS.sounds ? null : readMix(saved),
    last?.source === "ambient" ? last.soundId : undefined,
  );
}

/** The play button. Gives back what plays now. */
export function resumeAmbient(saved?: string): readonly string[] {
  const mix = mixToResume(saved);
  playAmbient(mix);
  return mix;
}

// ------------------------------------------------------------------ one after another

/** Takes the next one off the queue, if there is one. */
function fromQueue(): string | undefined {
  const [next, ...rest] = store.get().queue;
  if (next) put({ queue: rest });
  return next;
}

/** The neighbour of `id` in its group: the next, the one before, or any with shuffle. */
function neighbour(id: string, dir: 1 | -1): string {
  const group = soundById(id)?.group ?? "lofi";
  return store.get().shuffle ? nextSound(group, [...played, id], Math.random()) : stepSound(group, id, dir);
}

/** A song reached its end. The sounds beside it play on. */
function songOver(id: string) {
  const v = voices.get(id)!;
  const next = fromQueue() ?? (store.get().loop === "one" ? id : neighbour(id, 1));
  if (next === id) {
    sing(id, v.buffer, v.gain, 0);
    syncProgress();
    savePosition();
    return;
  }
  voices.delete(id);
  v.gain.disconnect();
  playAmbient(
    withSound(
      wanted.filter((x) => x !== id),
      next,
    ),
  );
}

/** A sound that loops never ends, so a timer makes room for the queue. */
function armQueue(restart = false) {
  const { playing, queue } = store.get();
  const needed = playing && queue.length > 0 && !songIn(wanted);
  if (!needed || restart) {
    clearTimeout(queueTimer);
    queueTimer = undefined;
  }
  if (!needed || queueTimer !== undefined) return;
  const move = () => {
    // nobody hears it now (a video, a mock test): it stays until they do
    if (isHushed()) queueTimer = setTimeout(move, WAIT_MS);
    else nextAmbient();
  };
  queueTimer = setTimeout(move, AUDIO_QUEUE_SECONDS * 1000);
}

const heardNow = () => mainOf(wanted) ?? mainOf(mixToResume())!;

/** The next button: the queue first, then the next sound of the group. */
export function nextAmbient() {
  const now = heardNow();
  playAmbient(
    withSound(
      wanted.filter((x) => x !== now),
      fromQueue() ?? neighbour(now, 1),
    ),
  );
}

/** The back button: what played before, or the sound before this one in its group. */
export function prevAmbient() {
  const now = heardNow();
  if (played[played.length - 1] === now) played = played.slice(0, -1);
  playAmbient(withSound(wanted, played[played.length - 1] ?? stepSound(soundById(now)?.group ?? "lofi", now, -1)));
}

export function addToAmbientQueue(id: string): boolean {
  const { queue, playing, mix } = store.get();
  const tail = queue.length ? queue[queue.length - 1] : playing && mix.length === 1 ? mix[0] : null;
  if (!soundById(id) || tail === id) return false;
  put({ queue: [...queue, id] });
  armQueue();
  return true;
}

export function removeFromAmbientQueue(index: number) {
  put({ queue: store.get().queue.filter((_, i) => i !== index) });
  armQueue();
}

export const reorderAmbientQueue = (from: number, to: number) =>
  put({ queue: moveQueueItem(store.get().queue, from, to) });

export function clearAmbientQueue() {
  put({ queue: [] });
  armQueue();
}

export const toggleAmbientShuffle = () => put({ shuffle: !store.get().shuffle });
export const cycleAmbientLoop = () => put({ loop: store.get().loop === "one" ? "off" : "one" });

/** Moves the song to `sec`. While it is paused, it plays from there (`saved`: the setting `sounds`). */
export function seekAmbient(sec: number, saved?: string) {
  const { playing } = store.get();
  const mix = playing ? wanted : mixToResume(saved);
  const id = songIn(mix);
  if (!id) return;
  const v = voices.get(id);
  const dur = v?.buffer.duration ?? soundById(id)!.song!;
  const target = Math.max(0, Math.min(dur, sec));
  progress.put({ currentTime: target, duration: dur });
  saveLastAudio({ source: "ambient", soundId: id, positionSec: target });
  if (!playing) return playAmbient(mix);
  if (!v) return; // still loading: it starts at the saved spot
  const old = v.node;
  sing(id, v.buffer, v.gain, target);
  old.stop();
  lastSavedAt = Date.now();
}

export function setAmbientVolume(percent: number) {
  volume = percent;
  level();
}

/** Optional gain per sound (0..1, default 1), kept in localStorage beside the mix. */
export function setAmbientLevel(id: string, value: number) {
  const nextLevel = clampLevel(value);
  levels = { ...levels, [id]: nextLevel };
  saveStoredLevels(levels);
  put({ levels });
  const v = voices.get(id);
  if (v && ctx) glide(v.gain.gain, nextLevel * (normGains.get(id) ?? 1), 0.12);
}

/** Calls `f` with a sound's id when its file couldn't be loaded. */
export function useAmbientFailure(f: (id: string) => void) {
  useEffect(() => {
    failures.add(f);
    return () => void failures.delete(f);
  }, [f]);
}
