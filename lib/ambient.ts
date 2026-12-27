"use client";
// Plays the ambient sounds (library: lib/sounds.ts) with Web Audio, on every page of this tab: AppFrame keeps it in step
// with the settings. Each sound is loaded when it is first asked for, made into a loop without a seam, and fades in and
// out. Nothing plays before the user asks: a visit always starts silent (browsers would block it anyway).
// Only one tab plays: starting here stops the others. While something else needs the ears (a video, a mock test) the
// sounds are hushed: they fade out and come back by themselves.

import { useEffect, useSyncExternalStore } from "react";
import { loopChannel, soundFile, volumeGain } from "@/lib/sounds";

const FADE_S = 1.2;
const LOOP_FADE_S = 4;
const TRIM_S = 0.06;

/** `loading`: the ids that were asked for and can't be heard yet. */
export type AmbientState = { playing: boolean; loading: readonly string[]; hushed: boolean };
const SILENT: AmbientState = { playing: false, loading: [], hushed: false };

let state = SILENT;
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
  const raw = await ctx!.decodeAudioData(await r.arrayBuffer());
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
    glide(gain.gain, 1, FADE_S);
    voices.set(id, { node, gain });
  } catch {
    if (state.playing && wanted.includes(id)) {
      wanted = wanted.filter((x) => x !== id);
      if (!wanted.length) stopAmbient();
      for (const f of failures) f(id);
    }
  } finally {
    loading.delete(id);
    put({ loading: [...loading] });
  }
}

/** Plays exactly these sounds together. Call it from a click the first time, or the browser stays silent. */
export function playAmbient(mix: readonly string[]) {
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
  put({ playing: true });
  level();
  for (const id of [...voices.keys()]) if (!wanted.includes(id)) drop(id);
  for (const id of wanted) void raise(id);
}

export function stopAmbient() {
  if (!state.playing) return;
  wanted = [];
  for (const id of [...voices.keys()]) drop(id);
  put({ playing: false });
  level();
}

export function setAmbientVolume(percent: number) {
  volume = percent;
  level();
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
