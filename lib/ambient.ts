"use client";
// Plays the ambient sounds (library: lib/sounds.ts) with Web Audio, on every page of this tab: AppFrame keeps it in step
// with the settings. Each sound is loaded when it is first asked for, made into a loop without a seam, and fades in and
// out. Nothing plays before the user asks: a visit always starts silent (browsers would block it anyway).
// Only one tab plays: starting here stops the others. While something else needs the ears (a video, a mock test) the
// sounds are hushed: they fade out and come back by themselves. Autoplay moves on to another sound every few minutes.

import { useEffect, useSyncExternalStore } from "react";
import {
  SOUNDS,
  clampLevel,
  inAutoplay,
  loopChannel,
  measureBufferLoudness,
  moveQueueItem,
  nextSound,
  normalizeGain,
  readLevels,
  soundById,
  soundFile,
  turnSeconds,
  volumeGain,
  type Autoplay,
} from "@/lib/sounds";

const FADE_S = 1.2;
const LOOP_FADE_S = 4;
const TRIM_S = 0.06;
const WAIT_MS = 15_000;
const SONG_RATE = 32_000; // plenty for lofi, and a third less memory than the usual 48,000
const LEVELS_KEY = "orbit-ambient-levels";
const LAST_AUDIO_KEY = "orbit.audio.last";
const SAVE_INTERVAL_MS = 2500;
/** Queued non-song audio plays for 3 minutes before advancing to the next item. */
export const AUDIO_QUEUE_SECONDS = 180;

function readLastAmbient(): { soundId?: string; positionSec?: number } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LAST_AUDIO_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { source?: string; soundId?: unknown; positionSec?: unknown };
    if (parsed.source !== "ambient") return null;
    return {
      ...(typeof parsed.soundId === "string" && soundById(parsed.soundId) ? { soundId: parsed.soundId } : {}),
      ...(typeof parsed.positionSec === "number" && Number.isFinite(parsed.positionSec)
        ? { positionSec: Math.max(0, parsed.positionSec) }
        : {}),
    };
  } catch {
    return null;
  }
}

function saveLastAmbient(soundId: string, positionSec?: number) {
  if (typeof window === "undefined") return;
  try {
    const record: { source: "ambient"; soundId: string; positionSec?: number } = { source: "ambient", soundId };
    if (typeof positionSec === "number" && Number.isFinite(positionSec)) {
      record.positionSec = Math.max(0, Math.floor(positionSec * 10) / 10);
    }
    window.localStorage.setItem(LAST_AUDIO_KEY, JSON.stringify(record));
  } catch {
    // ignore storage quota errors
  }
}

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

export type AmbientLoopMode = "off" | "all" | "one";

/** `mix`: what plays now. `auto`: where autoplay picks from, null = it's off. `loading`: the ids that were asked for and
 *  can't be heard yet. `levels`: optional per-sound gain (0..1, default 1). `loop` / `shuffle`: dock controls. */
export type AmbientState = {
  playing: boolean;
  mix: readonly string[];
  auto: Autoplay | null;
  loading: readonly string[];
  hushed: boolean;
  levels: Readonly<Record<string, number>>;
  loop: AmbientLoopMode;
  shuffle: boolean;
  currentTime: number;
  duration: number;
  queue: readonly string[];
};
const SILENT: AmbientState = {
  playing: false,
  mix: [],
  auto: null,
  loading: [],
  hushed: false,
  levels: {},
  loop: "off",
  shuffle: false,
  currentTime: 0,
  duration: 0,
  queue: [],
};

let levels: Record<string, number> = loadStoredLevels();
let state: AmbientState = { ...SILENT, levels };
const listeners = new Set<() => void>();
const failures = new Set<(id: string) => void>();
function put(patch: Partial<AmbientState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let volume = 50;
let wanted: string[] = [];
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
const hushers = new Set<object>();
let sleep: ReturnType<typeof setTimeout> | undefined;
let turn: ReturnType<typeof setTimeout> | undefined;
let queueTimer: ReturnType<typeof setTimeout> | undefined;
let progressTimer: ReturnType<typeof setInterval> | undefined;
let lastSavedAt = 0;
let played: string[] = []; // by autoplay, newest last
let unloadBound = false;

function currentSongElapsed(): { id: string; cur: number; dur: number } | null {
  if (!state.playing || !ctx) return null;
  const songId = wanted.find((id) => Boolean(soundById(id)?.song));
  if (!songId) return null;
  const v = voices.get(songId);
  if (!v) return null;
  const dur = v.buffer.duration || soundById(songId)?.song || 0;
  if (dur <= 0) return null;
  const raw = Math.max(0, v.offset + (ctx.currentTime - v.startedAt));
  return { id: songId, cur: raw % dur, dur };
}

function saveCurrentPosition(force = false) {
  if (!state.playing) return;
  const song = currentSongElapsed();
  if (song) {
    const now = Date.now();
    if (!force && now - lastSavedAt < SAVE_INTERVAL_MS) return;
    lastSavedAt = now;
    saveLastAmbient(song.id, song.cur);
    return;
  }
  const firstId = wanted[0];
  if (firstId && force) saveLastAmbient(firstId);
}

function ensureUnloadListener() {
  if (unloadBound || typeof window === "undefined") return;
  unloadBound = true;
  window.addEventListener("beforeunload", () => saveCurrentPosition(true));
}

function syncProgress() {
  const song = currentSongElapsed();
  if (!song) return;
  if (Math.abs(song.cur - state.currentTime) >= 0.2 || Math.abs(song.dur - state.duration) >= 0.5) {
    put({ currentTime: song.cur, duration: song.dur });
  }
  saveCurrentPosition(false);
}

function startProgressTimer() {
  clearInterval(progressTimer);
  progressTimer = setInterval(syncProgress, 250);
}

function stopProgressTimer() {
  clearInterval(progressTimer);
  progressTimer = undefined;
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
  const heard = state.playing && hushers.size === 0;
  if (heard) void ctx.resume();
  else sleep = setTimeout(() => void ctx?.suspend(), FADE_S * 1000 + 200);
  glide(master.gain, heard ? volumeGain(volume) : 0, heard ? 0.4 : FADE_S);
}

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

async function raise(id: string) {
  if (voices.has(id) || loading.has(id)) return;
  loading.add(id);
  put({ loading: [...loading] });
  try {
    const buffer = await load(id);
    if (!state.playing || !wanted.includes(id) || !ctx || !master) return; // changed their mind meanwhile
    const node = ctx.createBufferSource();
    const gain = ctx.createGain();
    node.buffer = buffer;
    node.loop = true;
    gain.gain.value = 0;
    node.connect(gain).connect(master);
    const isSong = Boolean(soundById(id)?.song);
    let startOffset = 0;
    if (isSong) {
      const dur = buffer.duration || soundById(id)?.song || 0;
      const last = readLastAmbient();
      if (last?.soundId === id && typeof last.positionSec === "number" && last.positionSec > 0 && dur > 0) {
        startOffset = last.positionSec < dur - 1 ? last.positionSec : 0;
      }
    }
    node.start(0, startOffset);
    glide(gain.gain, (levels[id] ?? 1) * (normGains.get(id) ?? 1), FADE_S);
    voices.set(id, { node, gain, buffer, startedAt: ctx.currentTime, offset: startOffset });
    if (isSong) {
      const dur = buffer.duration || soundById(id)?.song || 0;
      put({ currentTime: startOffset, duration: dur });
      saveLastAmbient(id, startOffset);
      startProgressTimer();
    } else {
      saveLastAmbient(id);
    }
  } catch {
    if (state.playing && wanted.includes(id)) {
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

function start(mix: readonly string[], auto: Autoplay | null) {
  clearTimeout(turn);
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
  if (!state.playing) channel?.postMessage("playing");
  ensureUnloadListener();
  wanted = [...mix];
  const songId = wanted.find((id) => Boolean(soundById(id)?.song));
  const saved = songId ? readLastAmbient() : null;
  const resumeSec =
    songId && saved?.soundId === songId && typeof saved.positionSec === "number" ? saved.positionSec : 0;
  const nextDuration = songId ? (soundById(songId)?.song ?? 0) : 0;
  put({ playing: true, mix: wanted, auto, currentTime: resumeSec, duration: nextDuration });
  if (songId) {
    saveLastAmbient(songId, resumeSec);
    startProgressTimer();
  } else {
    if (wanted[0]) saveLastAmbient(wanted[0]);
    stopProgressTimer();
  }
  level();
  for (const id of [...voices.keys()]) if (!wanted.includes(id)) drop(id);
  for (const id of wanted) void raise(id);
}

/** Plays exactly these sounds together, until told otherwise. Call it from a click the first time, or the browser stays
 *  silent. */
export const playAmbient = (mix: readonly string[]) => start(mix, null);

function autoplay(from: Autoplay, id: string) {
  start([id], from);
  if (!state.playing) return;
  played = [...played.filter((x) => x !== id), id];
  const move = () => {
    // nobody hears it now (a video, a mock test): it stays until they do
    if (hushers.size) turn = setTimeout(move, WAIT_MS);
    else nextAmbient();
  };
  turn = setTimeout(move, turnSeconds(id) * 1000);
}

/** Autoplay: one random sound after another. One that already plays and belongs there stays for its turn. */
export function autoplayAmbient(from: Autoplay) {
  const now = state.playing && state.mix.length === 1 ? state.mix[0] : null;
  autoplay(from, now && inAutoplay(from, now) ? now : nextSound(from, played, Math.random()));
}

function poolForCurrent(): { from: Autoplay; ids: string[] } {
  const currentId = state.mix[0];
  const current = currentId ? soundById(currentId) : undefined;
  const from: Autoplay = state.auto ?? current?.group ?? "lofi";
  const ids = SOUNDS.filter((s) => inAutoplay(from, s.id)).map((s) => s.id);
  return { from, ids: ids.length ? ids : SOUNDS.map((s) => s.id) };
}

function stepAmbientId(dir: 1 | -1): { from: Autoplay; id: string } {
  const { from, ids } = poolForCurrent();
  const currentId = state.mix[0];
  if (state.shuffle && ids.length > 1) {
    return { from, id: nextSound(from, played.length ? played : currentId ? [currentId] : [], Math.random()) };
  }
  const idx = currentId ? ids.indexOf(currentId) : -1;
  const nextIdx = idx < 0 ? 0 : (idx + dir + ids.length) % ids.length;
  return { from, id: ids[nextIdx] };
}

function playStepped(from: Autoplay, id: string) {
  if (state.auto) {
    autoplay(from, id);
  } else {
    start([id], null);
    played = [...played.filter((x) => x !== id), id];
  }
}

function scheduleQueueAdvance(id: string) {
  clearTimeout(queueTimer);
  const secs = soundById(id)?.song ?? AUDIO_QUEUE_SECONDS;
  const move = () => {
    if (hushers.size) queueTimer = setTimeout(move, WAIT_MS);
    else if (state.queue.length > 0) nextAmbient();
    else if (state.auto) nextAmbient();
    else stopAmbient();
  };
  queueTimer = setTimeout(move, secs * 1000);
}

function playFromQueue(id: string) {
  clearTimeout(turn);
  clearTimeout(queueTimer);
  const isSong = Boolean(soundById(id)?.song);
  start([id], null);
  if (!state.playing) return;
  if (!isSong) put({ duration: AUDIO_QUEUE_SECONDS, currentTime: 0 });
  played = [...played.filter((x) => x !== id), id];
  scheduleQueueAdvance(id);
}

/** Autoplay moves on to its next sound (or pops from queue first, then next/random in the active group). */
export function nextAmbient() {
  if (!state.playing) return;
  if (state.queue.length > 0) {
    const [nextId, ...rest] = state.queue;
    put({ queue: rest });
    if (soundById(nextId)) {
      playFromQueue(nextId);
      return;
    }
    return nextAmbient();
  }
  clearTimeout(queueTimer);
  if (state.loop === "one" && state.mix.length === 1) {
    playStepped(state.auto ?? soundById(state.mix[0])?.group ?? "lofi", state.mix[0]);
    return;
  }
  const { from, id } = stepAmbientId(1);
  playStepped(from, id);
}

export function addToAmbientQueue(id: string): boolean {
  if (!soundById(id)) return false;
  const currentId = state.playing && state.mix.length === 1 ? state.mix[0] : null;
  const tailId = state.queue.length > 0 ? state.queue[state.queue.length - 1] : currentId;
  if (tailId === id) return false;
  put({ queue: [...state.queue, id] });
  return true;
}

export function removeFromAmbientQueue(index: number) {
  put({ queue: state.queue.filter((_, i) => i !== index) });
}

export function reorderAmbientQueue(from: number, to: number) {
  const next = moveQueueItem(state.queue, from, to);
  if (next.every((id, i) => id === state.queue[i])) return;
  put({ queue: next });
}

export function clearAmbientQueue() {
  put({ queue: [] });
}

/** Steps back to the previously played track, or the previous track in the active group. */
export function prevAmbient() {
  if (!state.playing) return;
  if (played.length > 1) {
    const prevId = played[played.length - 2];
    played = played.slice(0, -1);
    if (state.auto) autoplay(state.auto, prevId);
    else start([prevId], null);
    return;
  }
  const { from, id } = stepAmbientId(-1);
  playStepped(from, id);
}

export function toggleAmbientShuffle() {
  put({ shuffle: !state.shuffle });
}

export function cycleAmbientLoop() {
  const next: AmbientLoopMode = state.loop === "off" ? "all" : state.loop === "all" ? "one" : "off";
  put({ loop: next });
}

export function seekAmbient(sec: number) {
  if (!state.playing || !ctx || !master) return;
  const songId = wanted.find((id) => Boolean(soundById(id)?.song));
  if (!songId) return;
  const v = voices.get(songId);
  if (!v) return;
  const dur = v.buffer.duration || 0;
  if (dur <= 0) return;
  const target = Math.max(0, Math.min(dur, sec));
  try {
    v.node.stop();
  } catch {
    // already stopped
  }
  const node = ctx.createBufferSource();
  node.buffer = v.buffer;
  node.loop = true;
  node.connect(v.gain);
  node.start(0, target);
  voices.set(songId, { ...v, node, startedAt: ctx.currentTime, offset: target });
  saveLastAmbient(songId, target);
  lastSavedAt = Date.now();
  put({ currentTime: target, duration: dur });
}

export function stopAmbient() {
  if (!state.playing) return;
  saveCurrentPosition(true);
  clearTimeout(turn);
  clearTimeout(queueTimer);
  stopProgressTimer();
  wanted = [];
  for (const id of [...voices.keys()]) drop(id);
  put({ playing: false, mix: [], auto: null, currentTime: 0, duration: 0 });
  level();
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

export const useAmbient = (): AmbientState =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => state,
    () => SILENT,
  );

/** While `on`, the sounds are quiet; they come back once nothing on the page hushes them. */
export function useHush(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const me = {};
    const change = () => {
      put({ hushed: hushers.size > 0 });
      level();
    };
    hushers.add(me);
    change();
    return () => {
      hushers.delete(me);
      change();
    };
  }, [on]);
}

/** Calls `f` with a sound's id when its file couldn't be loaded. */
export function useAmbientFailure(f: (id: string) => void) {
  useEffect(() => {
    failures.add(f);
    return () => void failures.delete(f);
  }, [f]);
}
