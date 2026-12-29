"use client";
// Plays the ambient sounds (library: lib/sounds.ts) with Web Audio, on every page of this tab: AppFrame keeps it in step
// with the settings. Each sound is loaded when it is first asked for, made into a loop without a seam, and fades in and
// out. Nothing plays before the user asks: a visit always starts silent (browsers would block it anyway).
// Only one tab plays: starting here stops the others. While something else needs the ears (a video, a mock test) the
// sounds are hushed: they fade out and come back by themselves. Autoplay moves on to another sound every few minutes.

import { useEffect, useSyncExternalStore } from "react";
import {
  clampLevel,
  inAutoplay,
  loopChannel,
  nextSound,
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

/** `mix`: what plays now. `auto`: where autoplay picks from, null = it's off. `loading`: the ids that were asked for and
 *  can't be heard yet. `levels`: optional per-sound gain (0..1, default 1). */
export type AmbientState = {
  playing: boolean;
  mix: readonly string[];
  auto: Autoplay | null;
  loading: readonly string[];
  hushed: boolean;
  levels: Readonly<Record<string, number>>;
};
const SILENT: AmbientState = { playing: false, mix: [], auto: null, loading: [], hushed: false, levels: {} };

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
const voices = new Map<string, { gain: GainNode; node: AudioBufferSourceNode }>();
const loading = new Set<string>();
const hushers = new Set<object>();
let sleep: ReturnType<typeof setTimeout> | undefined;
let turn: ReturnType<typeof setTimeout> | undefined;
let played: string[] = []; // by autoplay, newest last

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
  if (soundById(id)?.song) return new OfflineAudioContext(2, 1, SONG_RATE).decodeAudioData(file);
  const raw = await ctx!.decodeAudioData(file);
  const rate = raw.sampleRate;
  const parts = Array.from({ length: raw.numberOfChannels }, (_, c) =>
    loopChannel(raw.getChannelData(c), LOOP_FADE_S * rate, Math.round(TRIM_S * rate)),
  );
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
    node.start();
    glide(gain.gain, levels[id] ?? 1, FADE_S);
    voices.set(id, { node, gain });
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
  wanted = [...mix];
  put({ playing: true, mix: wanted, auto });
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

/** Autoplay moves on to its next sound. */
export function nextAmbient() {
  if (state.playing && state.auto) autoplay(state.auto, nextSound(state.auto, played, Math.random()));
}

export function stopAmbient() {
  if (!state.playing) return;
  clearTimeout(turn);
  wanted = [];
  for (const id of [...voices.keys()]) drop(id);
  put({ playing: false, mix: [], auto: null });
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
  if (v && ctx) glide(v.gain.gain, nextLevel, 0.12);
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
