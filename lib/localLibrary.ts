"use client";
// Persistent local music library + custom playlists + queue + autoplay + loop (off / one / all) + shuffle.
// Uses IndexedDB (lib/localMusicDb.ts) so uploaded audio files survive page reloads, and plays via HTML5 <audio>
// with full live Orbit controls and zero backend.

import { useSyncExternalStore } from "react";
import { stopAmbient } from "@/lib/ambient";
import {
  dbClearTracks,
  dbDeletePlaylist,
  dbDeleteTrack,
  dbGetAllPlaylists,
  dbGetAllTracks,
  dbPutPlaylist,
  dbPutTrack,
  dbUpdateTrackDuration,
  dbUpdateTrackNormGain,
  type StoredPlaylistRecord,
} from "@/lib/localMusicDb";
import { measureBufferLoudness, moveQueueItem, normalizeGain, volumeGain } from "@/lib/sounds";

export type LoopMode = "off" | "one" | "all";

export type LocalTrack = {
  id: string;
  name: string;
  size: number;
  type: string;
  duration: number;
  addedAt: number;
  /** cached loudness normalization gain multiplier (computed once on upload/play) */
  normGain?: number;
  /** SHA-256 hex digest of the raw file bytes (saved on upload to skip duplicates) */
  hash?: string;
  url: string;
};

export type LocalPlaylist = StoredPlaylistRecord;

export type LocalLibraryState = {
  loaded: boolean;
  tracks: LocalTrack[];
  playlists: LocalPlaylist[];
  /** id of the playlist currently being played, or null for the whole library */
  activePlaylistId: string | null;
  activeTrackId: string | null;
  /** up-next queue of track IDs (played before continuing the playlist/library) */
  queue: string[];
  playing: boolean;
  currentTime: number;
  duration: number;
  volume: number; // 0..100
  autoplay: boolean;
  loop: LoopMode;
  shuffle: boolean;
};

const INITIAL: LocalLibraryState = {
  loaded: false,
  tracks: [],
  playlists: [],
  activePlaylistId: null,
  activeTrackId: null,
  queue: [],
  playing: false,
  currentTime: 0,
  duration: 0,
  volume: 50,
  autoplay: true,
  loop: "off",
  shuffle: false,
};

const LAST_AUDIO_KEY = "orbit.audio.last";

export type LastAudioRecord =
  | { source: "ambient"; soundId?: string; positionSec?: number }
  | { source: "local"; trackId: string; playlistId: string | null; positionSec: number };

let lastSavedAt = 0;

export function readLastAudio(): LastAudioRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LAST_AUDIO_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastAudioRecord>;
    if (parsed.source === "ambient") {
      return {
        source: "ambient",
        ...(typeof parsed.soundId === "string" ? { soundId: parsed.soundId } : {}),
        ...(typeof parsed.positionSec === "number" && Number.isFinite(parsed.positionSec)
          ? { positionSec: Math.max(0, parsed.positionSec) }
          : {}),
      };
    }
    if (parsed.source === "local" && typeof parsed.trackId === "string") {
      return {
        source: "local",
        trackId: parsed.trackId,
        playlistId: typeof parsed.playlistId === "string" ? parsed.playlistId : null,
        positionSec:
          typeof parsed.positionSec === "number" && Number.isFinite(parsed.positionSec)
            ? Math.max(0, parsed.positionSec)
            : 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function rememberAmbientAudio(soundId?: string, positionSec?: number) {
  if (typeof window === "undefined") return;
  try {
    const record: LastAudioRecord = {
      source: "ambient",
      ...(soundId ? { soundId } : {}),
      ...(typeof positionSec === "number" && Number.isFinite(positionSec)
        ? { positionSec: Math.max(0, Math.floor(positionSec * 10) / 10) }
        : {}),
    };
    window.localStorage.setItem(LAST_AUDIO_KEY, JSON.stringify(record));
  } catch {
    // ignore storage quota errors
  }
}

function rememberLocalAudio(trackId: string, playlistId: string | null, positionSec: number) {
  if (typeof window === "undefined") return;
  try {
    const record: LastAudioRecord = {
      source: "local",
      trackId,
      playlistId,
      positionSec: Math.max(0, Math.floor(positionSec * 10) / 10),
    };
    window.localStorage.setItem(LAST_AUDIO_KEY, JSON.stringify(record));
  } catch {
    // ignore
  }
}

let state: LocalLibraryState = INITIAL;
const listeners = new Set<() => void>();
let audio: HTMLAudioElement | null = null;
let audioCtx: AudioContext | null = null;
let gainNode: GainNode | null = null;
let mediaSrc: MediaElementAudioSourceNode | null = null;
const analyzingIds = new Set<string>();
let hydrating = false;
let seq = 0;

function activeNormGain(): number {
  const id = state.activeTrackId;
  if (!id) return 1;
  return state.tracks.find((t) => t.id === id)?.normGain ?? 1;
}

function ensureAudioGraph(el: HTMLAudioElement): GainNode | null {
  if (typeof window === "undefined") return null;
  if (gainNode) return gainNode;
  try {
    audioCtx ??= new AudioContext();
    mediaSrc ??= audioCtx.createMediaElementSource(el);
    gainNode = audioCtx.createGain();
    mediaSrc.connect(gainNode).connect(audioCtx.destination);
    el.volume = 1;
    return gainNode;
  } catch {
    return null;
  }
}

function applyLocalGain(el: HTMLAudioElement, resume = false) {
  const target = volumeGain(state.volume) * activeNormGain();
  const node = ensureAudioGraph(el);
  if (node && audioCtx) {
    if (resume && audioCtx.state === "suspended") void audioCtx.resume().catch(() => {});
    const t = audioCtx.currentTime;
    node.gain.cancelScheduledValues(t);
    node.gain.setTargetAtTime(target, t, 0.03);
  } else {
    el.volume = Math.min(1, Math.max(0, target));
  }
}

async function analyzeAndSaveTrackGain(id: string, blob?: Blob): Promise<void> {
  if (typeof window === "undefined" || analyzingIds.has(id)) return;
  const existing = state.tracks.find((t) => t.id === id);
  if (existing?.normGain !== undefined) return;
  analyzingIds.add(id);
  try {
    let sourceBlob = blob;
    if (!sourceBlob && existing?.url) {
      const r = await fetch(existing.url);
      if (r.ok) sourceBlob = await r.blob();
    }
    if (!sourceBlob) return;
    const buf = await sourceBlob.arrayBuffer();
    const decoded = await new OfflineAudioContext(2, 1, 22_050).decodeAudioData(buf);
    const { rmsDb, peak } = measureBufferLoudness(
      Array.from({ length: decoded.numberOfChannels }, (_, c) => decoded.getChannelData(c)),
    );
    const normGain = normalizeGain(rmsDb, undefined, peak);
    put({ tracks: state.tracks.map((t) => (t.id === id ? { ...t, normGain } : t)) });
    void dbUpdateTrackNormGain(id, normGain).catch(() => {});
    if (audio && state.activeTrackId === id) applyLocalGain(audio);
  } catch {
    // unsupported format or decode error — fall back to neutral gain (1)
  } finally {
    analyzingIds.delete(id);
  }
}

function put(patch: Partial<LocalLibraryState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

const AUDIO_EXT = /\.(mp3|wav|ogg|flac|m4a|aac|opus|webm)$/i;
export const isAudioFile = (file: File) => file.type.startsWith("audio/") || AUDIO_EXT.test(file.name);
export const formatTrackName = (fileName: string) =>
  fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_]+/g, " ")
    .trim() || fileName;

/** Track order for the active context (selected custom playlist, or all uploaded tracks). */
export function contextTrackIds(): string[] {
  if (state.activePlaylistId) {
    const pl = state.playlists.find((p) => p.id === state.activePlaylistId);
    if (pl) return pl.trackIds.filter((id) => state.tracks.some((t) => t.id === id));
  }
  return state.tracks.map((t) => t.id);
}

function getAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (audio) return audio;
  const el = new Audio();
  el.preload = "metadata";
  applyLocalGain(el);
  el.addEventListener("timeupdate", () => {
    put({ currentTime: el.currentTime, duration: Number.isFinite(el.duration) ? el.duration : 0 });
    const now = Date.now();
    if (state.activeTrackId && now - lastSavedAt > 2500) {
      lastSavedAt = now;
      rememberLocalAudio(state.activeTrackId, state.activePlaylistId, el.currentTime);
    }
  });
  el.addEventListener("loadedmetadata", () => {
    const dur = Number.isFinite(el.duration) ? el.duration : 0;
    const id = state.activeTrackId;
    put({
      duration: dur,
      tracks: state.tracks.map((t) => (t.id === id ? { ...t, duration: dur } : t)),
    });
    if (id && dur > 0) void dbUpdateTrackDuration(id, dur).catch(() => {});
  });
  el.addEventListener("play", () => {
    stopAmbient();
    put({ playing: true });
    if (state.activeTrackId) rememberLocalAudio(state.activeTrackId, state.activePlaylistId, el.currentTime);
  });
  el.addEventListener("pause", () => {
    put({ playing: false });
    if (state.activeTrackId) rememberLocalAudio(state.activeTrackId, state.activePlaylistId, el.currentTime);
  });
  el.addEventListener("ended", () => handleTrackEnded());
  window.addEventListener("beforeunload", () => {
    if (state.activeTrackId) rememberLocalAudio(state.activeTrackId, state.activePlaylistId, el.currentTime);
  });
  audio = el;
  return el;
}

function handleTrackEnded() {
  if (state.loop === "one") {
    const el = getAudio();
    if (el) {
      el.currentTime = 0;
      void el.play().catch(() => put({ playing: false }));
    }
    return;
  }
  if (!state.autoplay && state.queue.length === 0) {
    put({ playing: false });
    return;
  }
  advanceTrack(false);
}

function advanceTrack(forceWrap: boolean) {
  // 1. Always drain the explicit Up-Next queue first
  if (state.queue.length > 0) {
    const [nextId, ...rest] = state.queue;
    put({ queue: rest });
    if (state.tracks.some((t) => t.id === nextId)) {
      playLocalTrack(nextId, state.activePlaylistId);
      return;
    }
    return advanceTrack(forceWrap);
  }

  // 2. Otherwise move through the active playlist or full library
  const ids = contextTrackIds();
  if (!ids.length) {
    put({ playing: false });
    return;
  }
  if (ids.length === 1) {
    if (forceWrap || state.loop === "all") {
      playLocalTrack(ids[0], state.activePlaylistId, true);
    } else {
      put({ playing: false });
    }
    return;
  }
  const idx = state.activeTrackId ? ids.indexOf(state.activeTrackId) : -1;
  if (state.shuffle) {
    let pick = idx;
    while (pick === idx) pick = Math.floor(Math.random() * ids.length);
    playLocalTrack(ids[pick], state.activePlaylistId);
    return;
  }
  const nextIdx = idx + 1;
  if (nextIdx >= ids.length) {
    if (forceWrap || state.loop === "all") {
      playLocalTrack(ids[0], state.activePlaylistId);
    } else {
      put({ playing: false });
    }
    return;
  }
  playLocalTrack(ids[nextIdx], state.activePlaylistId);
}

/** Loads previously saved local tracks & playlists from IndexedDB once. */
export async function hydrateLocalLibrary(): Promise<void> {
  if (typeof window === "undefined" || state.loaded || hydrating) return;
  hydrating = true;
  try {
    const [rawTracks, rawPlaylists] = await Promise.all([dbGetAllTracks(), dbGetAllPlaylists()]);
    const tracks: LocalTrack[] = rawTracks.map((r) => ({
      id: r.id,
      name: r.name,
      size: r.size,
      type: r.type,
      duration: r.duration,
      addedAt: r.addedAt,
      ...(typeof r.normGain === "number" && Number.isFinite(r.normGain) ? { normGain: r.normGain } : {}),
      ...(typeof r.hash === "string" && r.hash ? { hash: r.hash } : {}),
      url: URL.createObjectURL(r.blob),
    }));
    const last = readLastAudio();
    if (last?.source === "local") {
      const savedTrack = tracks.find((t) => t.id === last.trackId);
      if (savedTrack) {
        const el = getAudio();
        if (el && !state.activeTrackId) {
          el.src = savedTrack.url;
          const pos = Math.max(0, Math.min(savedTrack.duration || last.positionSec, last.positionSec));
          const applyPos = () => {
            try {
              el.currentTime = pos;
            } catch {
              // metadata may not be loaded yet
            }
          };
          el.addEventListener("loadedmetadata", applyPos, { once: true });
          applyPos();
          put({
            loaded: true,
            tracks,
            playlists: rawPlaylists,
            activeTrackId: savedTrack.id,
            activePlaylistId:
              last.playlistId && rawPlaylists.some((p) => p.id === last.playlistId) ? last.playlistId : null,
            currentTime: pos,
            duration: savedTrack.duration,
          });
          return;
        }
      }
    }
    put({ loaded: true, tracks, playlists: rawPlaylists });
  } catch {
    put({ loaded: true });
  } finally {
    hydrating = false;
  }
}

export type UploadTracksResult = {
  added: number;
  skipped: number;
  /** Ordered track IDs for every uploaded file (existing ID when skipped as duplicate). */
  matchedIds: string[];
};

async function computeFileHash(blob: Blob): Promise<string | undefined> {
  if (typeof crypto === "undefined" || !crypto.subtle) return undefined;
  try {
    const buf = await blob.arrayBuffer();
    const digest = await crypto.subtle.digest("SHA-256", buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return undefined;
  }
}

export async function uploadLocalTracks(files: FileList | File[]): Promise<UploadTracksResult> {
  const valid = Array.from(files).filter(isAudioFile);
  if (!valid.length) return { added: 0, skipped: 0, matchedIds: [] };

  const hashToId = new Map<string, string>();
  for (const t of state.tracks) {
    if (t.hash) hashToId.set(t.hash, t.id);
  }

  const addedTracks: LocalTrack[] = [];
  const addedFiles: File[] = [];
  const matchedIds: string[] = [];
  let skipped = 0;
  const now = Date.now();

  for (const file of valid) {
    const hash = await computeFileHash(file);
    if (hash) {
      const existingId = hashToId.get(hash);
      if (existingId) {
        skipped += 1;
        matchedIds.push(existingId);
        continue;
      }
    }
    seq += 1;
    const id = `lt-${now}-${seq}`;
    const name = formatTrackName(file.name);
    const type = file.type || "audio/mpeg";
    await dbPutTrack({
      id,
      name,
      size: file.size,
      type,
      duration: 0,
      addedAt: now + seq,
      ...(hash ? { hash } : {}),
      blob: file,
    });
    const track: LocalTrack = {
      id,
      name,
      size: file.size,
      type,
      duration: 0,
      addedAt: now + seq,
      ...(hash ? { hash } : {}),
      url: URL.createObjectURL(file),
    };
    addedTracks.push(track);
    addedFiles.push(file);
    matchedIds.push(id);
    if (hash) hashToId.set(hash, id);
  }

  if (addedTracks.length > 0) {
    put({ tracks: [...state.tracks, ...addedTracks] });
    for (let i = 0; i < addedFiles.length; i++) {
      void analyzeAndSaveTrackGain(addedTracks[i].id, addedFiles[i]);
    }
  }
  return { added: addedTracks.length, skipped, matchedIds };
}

export async function removeLocalTrack(id: string): Promise<void> {
  const target = state.tracks.find((t) => t.id === id);
  if (target) URL.revokeObjectURL(target.url);
  await dbDeleteTrack(id).catch(() => {});

  const nextPlaylists = state.playlists.map((pl) =>
    pl.trackIds.includes(id) ? { ...pl, trackIds: pl.trackIds.filter((x) => x !== id) } : pl,
  );
  for (const pl of nextPlaylists) {
    if (pl !== state.playlists.find((p) => p.id === pl.id)) void dbPutPlaylist(pl).catch(() => {});
  }
  const restTracks = state.tracks.filter((t) => t.id !== id);
  const nextQueue = state.queue.filter((x) => x !== id);

  if (state.activeTrackId === id) {
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    put({
      tracks: restTracks,
      playlists: nextPlaylists,
      queue: nextQueue,
      activeTrackId: null,
      playing: false,
      currentTime: 0,
      duration: 0,
    });
  } else {
    put({ tracks: restTracks, playlists: nextPlaylists, queue: nextQueue });
  }
}

export async function clearAllLocalTracks(): Promise<void> {
  for (const t of state.tracks) URL.revokeObjectURL(t.url);
  await dbClearTracks().catch(() => {});
  const nextPlaylists = state.playlists.map((pl) => ({ ...pl, trackIds: [] }));
  for (const pl of nextPlaylists) void dbPutPlaylist(pl).catch(() => {});
  if (audio) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }
  put({
    tracks: [],
    playlists: nextPlaylists,
    queue: [],
    activeTrackId: null,
    playing: false,
    currentTime: 0,
    duration: 0,
  });
}

// ------------------------------------------------------------------ custom playlists
export async function createLocalPlaylist(name: string): Promise<LocalPlaylist | null> {
  const clean = name.trim();
  if (!clean) return null;
  seq += 1;
  const pl: LocalPlaylist = { id: `lp-${Date.now()}-${seq}`, name: clean, trackIds: [], createdAt: Date.now() };
  await dbPutPlaylist(pl).catch(() => {});
  put({ playlists: [...state.playlists, pl] });
  return pl;
}

export async function deleteLocalPlaylist(id: string): Promise<void> {
  await dbDeletePlaylist(id).catch(() => {});
  put({
    playlists: state.playlists.filter((p) => p.id !== id),
    activePlaylistId: state.activePlaylistId === id ? null : state.activePlaylistId,
  });
}

export async function addTrackToLocalPlaylist(playlistId: string, trackId: string): Promise<void> {
  const pl = state.playlists.find((p) => p.id === playlistId);
  if (!pl || pl.trackIds.includes(trackId)) return;
  const updated: LocalPlaylist = { ...pl, trackIds: [...pl.trackIds, trackId] };
  await dbPutPlaylist(updated).catch(() => {});
  put({ playlists: state.playlists.map((p) => (p.id === playlistId ? updated : p)) });
}

export async function removeTrackFromLocalPlaylist(playlistId: string, trackId: string): Promise<void> {
  const pl = state.playlists.find((p) => p.id === playlistId);
  if (!pl) return;
  const updated: LocalPlaylist = { ...pl, trackIds: pl.trackIds.filter((x) => x !== trackId) };
  await dbPutPlaylist(updated).catch(() => {});
  put({ playlists: state.playlists.map((p) => (p.id === playlistId ? updated : p)) });
}

// ------------------------------------------------------------------ playback & queue
export function playLocalTrack(trackId: string, playlistId: string | null = null, restart = false) {
  const track = state.tracks.find((t) => t.id === trackId);
  const el = getAudio();
  if (!track || !el) return;
  if (state.activeTrackId !== trackId || restart) {
    el.src = track.url;
    el.currentTime = 0;
    put({
      activeTrackId: trackId,
      activePlaylistId: playlistId,
      currentTime: 0,
      duration: track.duration,
    });
  } else if (state.activePlaylistId !== playlistId) {
    put({ activePlaylistId: playlistId });
  }
  stopAmbient();
  applyLocalGain(el, true);
  if (track.normGain === undefined) void analyzeAndSaveTrackGain(trackId);
  rememberLocalAudio(trackId, playlistId, el.currentTime);
  void el.play().catch(() => put({ playing: false }));
}

/** Toggles the last-played local track (resuming from its exact saved timestamp). Returns true if handled. */
export async function toggleLastLocalTrack(): Promise<boolean> {
  if (state.playing && state.activeTrackId) {
    audio?.pause();
    return true;
  }
  if (!state.loaded) await hydrateLocalLibrary();
  const last = readLastAudio();
  if (last?.source !== "local") return false;
  const track = state.tracks.find((t) => t.id === last.trackId);
  if (!track) return false;
  const el = getAudio();
  if (!el) return false;
  if (state.activeTrackId !== track.id || !el.src) {
    el.src = track.url;
    const pos = Math.max(0, last.positionSec);
    el.addEventListener(
      "loadedmetadata",
      () => {
        try {
          el.currentTime = Math.min(el.duration || pos, pos);
        } catch {
          // ignore
        }
      },
      { once: true },
    );
    try {
      el.currentTime = pos;
    } catch {
      // will apply on loadedmetadata
    }
    put({
      activeTrackId: track.id,
      activePlaylistId:
        last.playlistId && state.playlists.some((p) => p.id === last.playlistId) ? last.playlistId : null,
      currentTime: pos,
      duration: track.duration,
    });
  }
  applyLocalGain(el, true);
  if (track.normGain === undefined) void analyzeAndSaveTrackGain(track.id);
  void el.play().catch(() => put({ playing: false }));
  return true;
}

export function playLocalPlaylist(playlistId: string) {
  const pl = state.playlists.find((p) => p.id === playlistId);
  if (!pl) return;
  const valid = pl.trackIds.filter((id) => state.tracks.some((t) => t.id === id));
  if (!valid.length) return;
  const first = state.shuffle ? valid[Math.floor(Math.random() * valid.length)] : valid[0];
  playLocalTrack(first, playlistId, true);
}

export function toggleLocalLibraryPlay() {
  const el = getAudio();
  if (!el) return;
  if (!state.activeTrackId) {
    if (state.tracks.length) playLocalTrack(state.tracks[0].id, state.activePlaylistId);
    return;
  }
  if (el.paused) {
    if (!el.src) {
      const t = state.tracks.find((x) => x.id === state.activeTrackId);
      if (t) el.src = t.url;
    }
    applyLocalGain(el, true);
    void el.play().catch(() => put({ playing: false }));
  } else {
    el.pause();
  }
}

export function stopLocalLibrary() {
  if (audio) {
    audio.pause();
    audio.currentTime = 0;
  }
  put({ activeTrackId: null, activePlaylistId: null, playing: false, currentTime: 0, duration: 0 });
}

export function nextLocalLibraryTrack() {
  advanceTrack(true);
}

export function prevLocalLibraryTrack() {
  const el = getAudio();
  if (el && el.currentTime > 3) {
    el.currentTime = 0;
    return;
  }
  const ids = contextTrackIds();
  if (!ids.length) return;
  const idx = state.activeTrackId ? ids.indexOf(state.activeTrackId) : 0;
  const prevIdx = idx <= 0 ? ids.length - 1 : idx - 1;
  playLocalTrack(ids[prevIdx], state.activePlaylistId, true);
}

export function seekLocalLibrary(seconds: number) {
  const el = getAudio();
  if (!el || !state.activeTrackId) return;
  if (el && state.activeTrackId) {
    rememberLocalAudio(state.activeTrackId, state.activePlaylistId, el.currentTime);
  }
  if (el && state.activeTrackId) {
    const clamped = Math.max(0, Math.min(state.duration || seconds, seconds));
    el.currentTime = clamped;
    put({ currentTime: clamped });
    rememberLocalAudio(state.activeTrackId, state.activePlaylistId, clamped);
  }
}

export function setLocalLibraryVolume(percent: number) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  put({ volume: clamped });
  if (audio) applyLocalGain(audio);
}

export function toggleLocalAutoplay() {
  put({ autoplay: !state.autoplay });
}

export function cycleLocalLoop() {
  const next: LoopMode = state.loop === "off" ? "all" : state.loop === "all" ? "one" : "off";
  put({ loop: next });
}

export function toggleLocalShuffle() {
  put({ shuffle: !state.shuffle });
}

export function addToLocalQueue(trackId: string): boolean {
  if (!state.tracks.some((t) => t.id === trackId)) return false;
  const tailId = state.queue.length > 0 ? state.queue[state.queue.length - 1] : state.activeTrackId;
  if (tailId === trackId) return false;
  put({ queue: [...state.queue, trackId] });
  return true;
}

export function queueLocalPlaylist(playlistId: string) {
  const pl = state.playlists.find((p) => p.id === playlistId);
  if (!pl) return;
  let tailId: string | null = state.queue.length > 0 ? state.queue[state.queue.length - 1] : state.activeTrackId;
  const next: string[] = [];
  for (const id of pl.trackIds) {
    if (!state.tracks.some((t) => t.id === id)) continue;
    if (id === tailId) continue;
    tailId = id;
    next.push(id);
  }
  if (!next.length) return;
  put({ queue: [...state.queue, ...next] });
}

export function removeFromLocalQueue(index: number) {
  put({ queue: state.queue.filter((_, i) => i !== index) });
}

export function reorderLocalQueue(from: number, to: number) {
  const next = moveQueueItem(state.queue, from, to);
  if (next.every((id, i) => id === state.queue[i])) return;
  put({ queue: next });
}

export function clearLocalQueue() {
  put({ queue: [] });
}

// ------------------------------------------------------------------ playlist metadata backup (no audio blobs)
export type ExportedLocalPlaylist = {
  name: string;
  tracks: { name: string; size: number }[];
};

export function exportLocalPlaylistsJson(): string {
  const payload = {
    format: "orbit-local-playlists",
    version: 1,
    playlists: state.playlists.map((pl) => ({
      name: pl.name,
      tracks: pl.trackIds
        .map((id) => state.tracks.find((t) => t.id === id))
        .filter((t): t is LocalTrack => Boolean(t))
        .map((t) => ({ name: t.name, size: t.size })),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export async function importLocalPlaylistsJson(
  raw: string,
): Promise<{ imported: number; matched: number; missing: number; error?: string }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { imported: 0, matched: 0, missing: 0, error: "Invalid JSON file." };
  }
  if (!parsed || typeof parsed !== "object") {
    return { imported: 0, matched: 0, missing: 0, error: "Unrecognized playlist backup format." };
  }
  const list = (parsed as { playlists?: unknown }).playlists;
  if (!Array.isArray(list)) {
    return { imported: 0, matched: 0, missing: 0, error: "Missing playlists array." };
  }

  let imported = 0;
  let matched = 0;
  let missing = 0;

  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const name = typeof (entry as { name?: unknown }).name === "string" ? (entry as { name: string }).name.trim() : "";
    const rawTracks = Array.isArray((entry as { tracks?: unknown }).tracks)
      ? ((entry as { tracks: unknown[] }).tracks as { name?: unknown; size?: unknown }[])
      : [];
    if (!name) continue;

    const pl = await createLocalPlaylist(name);
    if (!pl) continue;
    imported += 1;

    for (const ref of rawTracks) {
      const tName = typeof ref?.name === "string" ? ref.name.trim() : "";
      const tSize = typeof ref?.size === "number" ? ref.size : -1;
      if (!tName) continue;
      // Match exact name+size first, falling back to case-insensitive name match
      const match =
        state.tracks.find((t) => t.name === tName && t.size === tSize) ??
        state.tracks.find((t) => t.name.toLowerCase() === tName.toLowerCase());
      if (match) {
        await addTrackToLocalPlaylist(pl.id, match.id);
        matched += 1;
      } else {
        missing += 1;
      }
    }
  }

  return { imported, matched, missing };
}

export const useLocalLibrary = (): LocalLibraryState =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => state,
    () => INITIAL,
  );
