"use client";
// The user's own music: uploaded songs, playlists, queue, loop (off / one / all) and shuffle. One song follows another by
// itself; with loop off the music stops at the end of the list.
// The files stay in this browser (IndexedDB, lib/localMusicDb.ts) and play through one HTML5 <audio>. In a video or a
// mock test (lib/hush.ts) the music pauses, and carries on afterwards.

import { onAmbientStart, stopAmbient, type AudioProgress } from "@/lib/ambient";
import { isHushed, onHushChange } from "@/lib/hush";
import { closeLastAudio, readLastAudio, saveLastAudio } from "@/lib/lastAudio";
import { liveStore } from "@/lib/liveStore";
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
import { buildMusicManifest, type MusicManifest } from "@/lib/musicBackup";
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
  /** also true while a video or a mock test holds it back */
  playing: boolean;
  volume: number; // 0..100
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
  volume: 50,
  loop: "off",
  shuffle: false,
};

const store = liveStore<LocalLibraryState>(INITIAL);
const { get, put } = store;
export const useLocalLibrary = store.use;

/** How far the song is, in seconds. Apart from the state above because it changes four times a second: only a seek bar
 *  should follow it. */
const NO_PROGRESS: AudioProgress = { currentTime: 0, duration: 0 };
const progress = liveStore<AudioProgress>(NO_PROGRESS);
export const useLocalProgress = progress.use;

const SAVE_INTERVAL_MS = 2500;
let lastSavedAt = 0;
function savePosition() {
  const { activeTrackId, activePlaylistId } = get();
  if (!activeTrackId || !audio) return;
  lastSavedAt = Date.now();
  saveLastAudio({
    source: "local",
    trackId: activeTrackId,
    playlistId: activePlaylistId,
    positionSec: audio.currentTime,
  });
}

let audio: HTMLAudioElement | null = null;
let audioCtx: AudioContext | null = null;
let gainNode: GainNode | null = null;
let mediaSrc: MediaElementAudioSourceNode | null = null;
const analyzingIds = new Set<string>();
let hydration: Promise<void> | null = null;
let held = false; // playing, but quiet for now (a video, a mock test)
let seq = 0;

function activeNormGain(): number {
  const id = get().activeTrackId;
  if (!id) return 1;
  return get().tracks.find((t) => t.id === id)?.normGain ?? 1;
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
  const target = volumeGain(get().volume) * activeNormGain();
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
  const existing = get().tracks.find((t) => t.id === id);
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
    put({ tracks: get().tracks.map((t) => (t.id === id ? { ...t, normGain } : t)) });
    void dbUpdateTrackNormGain(id, normGain).catch(() => {});
    if (audio && get().activeTrackId === id) applyLocalGain(audio);
  } catch {
    // unsupported format or decode error — fall back to neutral gain (1)
  } finally {
    analyzingIds.delete(id);
  }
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
  if (get().activePlaylistId) {
    const pl = get().playlists.find((p) => p.id === get().activePlaylistId);
    if (pl) return pl.trackIds.filter((id) => get().tracks.some((t) => t.id === id));
  }
  return get().tracks.map((t) => t.id);
}

function getAudio(): HTMLAudioElement | null {
  if (typeof window === "undefined") return null;
  if (audio) return audio;
  const el = new Audio();
  audio = el;
  el.preload = "metadata";
  applyLocalGain(el);
  el.addEventListener("timeupdate", () => {
    progress.put({ currentTime: el.currentTime, ...(Number.isFinite(el.duration) ? { duration: el.duration } : {}) });
    if (!el.paused && Date.now() - lastSavedAt > SAVE_INTERVAL_MS) savePosition();
  });
  el.addEventListener("loadedmetadata", () => {
    const { activeTrackId: id, tracks } = get();
    const duration = Number.isFinite(el.duration) ? el.duration : 0;
    if (!id || duration <= 0) return;
    progress.put({ duration });
    if (Math.abs((tracks.find((t) => t.id === id)?.duration ?? 0) - duration) <= 0.5) return;
    put({ tracks: tracks.map((t) => (t.id === id ? { ...t, duration } : t)) });
    void dbUpdateTrackDuration(id, duration).catch(() => {});
  });
  // the keyboard's media keys reach the element directly, so its own events count too
  el.addEventListener("play", () => {
    if (isHushed()) {
      held = true;
      el.pause();
    }
    put({ playing: true });
    savePosition();
  });
  el.addEventListener("pause", () => {
    if (held || el.ended) return;
    put({ playing: false });
    savePosition();
  });
  el.addEventListener("ended", () => {
    if (get().loop === "one") {
      el.currentTime = 0;
      play(el);
    } else advanceTrack(false);
  });
  // a paused song saved its spot already; again here would undo another tab's closing of the player
  window.addEventListener("pagehide", () => get().playing && savePosition());
  return el;
}

/** Every start goes through here: Orbit's own sounds stop, and while it is hushed the song only waits. */
function play(el: HTMLAudioElement) {
  stopAmbient();
  applyLocalGain(el, true);
  const track = get().tracks.find((t) => t.id === get().activeTrackId);
  if (track && track.normGain === undefined) void analyzeAndSaveTrackGain(track.id);
  held = isHushed();
  put({ playing: true });
  if (held) return;
  el.play().catch((e: unknown) => {
    // another song or a pause cut in: that one says what happens now
    if ((e as Error)?.name !== "AbortError") put({ playing: false });
  });
}

function pause() {
  held = false;
  audio?.pause();
  put({ playing: false });
}

onHushChange((hushed) => {
  if (!audio || !get().playing) return;
  if (hushed) {
    held = true;
    audio.pause();
  } else if (held) play(audio);
});
onAmbientStart(() => {
  if (get().playing) pause();
});

/** Puts a song in the player at `sec`, without playing it. */
function cue(el: HTMLAudioElement, track: LocalTrack, playlistId: string | null, sec = 0) {
  const at = track.duration > 0 ? Math.min(track.duration, sec) : sec;
  put({ activeTrackId: track.id, activePlaylistId: playlistId });
  progress.put({ currentTime: at, duration: track.duration });
  el.src = track.url;
  el.currentTime = at; // before the file is read this is where it will start
}

/** The song heard last, back where it was. */
function cueLast(): boolean {
  const last = readLastAudio();
  const { tracks, playlists } = get();
  const track = last?.source === "local" ? tracks.find((t) => t.id === last.trackId) : undefined;
  const el = track && getAudio();
  if (last?.source !== "local" || !track || !el) return false;
  cue(el, track, playlists.some((p) => p.id === last.playlistId) ? last.playlistId : null, last.positionSec);
  return true;
}

/** Empties the player. */
function unload() {
  pause();
  audio?.removeAttribute("src");
  audio?.load();
  put({ activeTrackId: null });
  progress.put(NO_PROGRESS);
}

/** The next song: the queue first, then the list. At the end of the list it starts again with `wrap` or loop all, else
 *  the music stops. */
function advanceTrack(wrap: boolean) {
  const { tracks, queue, activeTrackId, activePlaylistId, loop, shuffle } = get();
  const queued = queue.findIndex((id) => tracks.some((t) => t.id === id));
  if (queued >= 0) {
    put({ queue: queue.slice(queued + 1) });
    return playLocalTrack(queue[queued], activePlaylistId, true);
  }
  if (queue.length) put({ queue: [] });

  const ids = contextTrackIds();
  const at = activeTrackId ? ids.indexOf(activeTrackId) : -1;
  if (shuffle && ids.length > 1) {
    const others = ids.filter((_, i) => i !== at);
    return playLocalTrack(others[Math.floor(Math.random() * others.length)], activePlaylistId, true);
  }
  const next = at + 1 < ids.length ? ids[at + 1] : wrap || loop === "all" ? ids[0] : undefined;
  if (next) playLocalTrack(next, activePlaylistId, true);
  else pause();
}

/** Loads the saved songs and playlists from IndexedDB, once. */
export function hydrateLocalLibrary(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  return (hydration ??= hydrate());
}

async function hydrate() {
  try {
    const [rows, playlists] = await Promise.all([dbGetAllTracks(), dbGetAllPlaylists()]);
    const tracks = rows.map(({ blob, ...r }): LocalTrack => ({ ...r, url: URL.createObjectURL(blob) }));
    put({ loaded: true, tracks, playlists });
    if (!get().activeTrackId && !readLastAudio()?.closed) cueLast();
  } catch {
    put({ loaded: true });
  }
}

/** The uploaded songs, once they are read from the browser. */
export async function localTracks(): Promise<readonly LocalTrack[]> {
  await hydrateLocalLibrary();
  return get().tracks;
}

/** The names of the songs and playlists for a backup (never the audio itself). */
export async function musicManifest(): Promise<MusicManifest | null> {
  const tracks = await localTracks();
  return buildMusicManifest([...tracks], get().playlists);
}

export type UploadTracksResult = {
  added: number;
  skipped: number;
  /** files that couldn't be saved */
  failed: number;
  /** the browser has no room left: the rest was not tried */
  full: boolean;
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
  const result: UploadTracksResult = { added: 0, skipped: 0, failed: 0, full: false, matchedIds: [] };
  const added: { track: LocalTrack; file: File }[] = [];

  for (const file of valid) {
    const hash = await computeFileHash(file);
    const known = hash ? get().tracks.find((t) => t.hash === hash) : undefined;
    if (known) {
      result.skipped += 1;
      result.matchedIds.push(known.id);
      continue;
    }
    seq += 1;
    const now = Date.now();
    const record = {
      id: `lt-${now}-${seq}`,
      name: formatTrackName(file.name),
      size: file.size,
      type: file.type || "audio/mpeg",
      duration: 0,
      addedAt: now + seq,
      ...(hash ? { hash } : {}),
    };
    try {
      await dbPutTrack({ ...record, blob: file });
    } catch (e) {
      if ((e as Error)?.name === "QuotaExceededError") {
        result.full = true;
        result.failed = valid.length - result.added - result.skipped;
        break;
      }
      result.failed += 1;
      continue;
    }
    const track: LocalTrack = { ...record, url: URL.createObjectURL(file) };
    put({ tracks: [...get().tracks, track] });
    added.push({ track, file });
    result.added += 1;
    result.matchedIds.push(track.id);
  }

  // one at a time: a decoded song takes a lot of memory
  void (async () => {
    for (const { track, file } of added) await analyzeAndSaveTrackGain(track.id, file);
  })();
  return result;
}

export async function removeLocalTrack(id: string): Promise<void> {
  await dbDeleteTrack(id);
  if (get().activeTrackId === id) unload();
  const { tracks, playlists, queue } = get();
  const target = tracks.find((t) => t.id === id);
  if (target) URL.revokeObjectURL(target.url);
  const nextPlaylists = playlists.map((pl) => {
    if (!pl.trackIds.includes(id)) return pl;
    const next = { ...pl, trackIds: pl.trackIds.filter((x) => x !== id) };
    void dbPutPlaylist(next).catch(() => {});
    return next;
  });
  put({
    tracks: tracks.filter((t) => t.id !== id),
    playlists: nextPlaylists,
    queue: queue.filter((x) => x !== id),
  });
}

export async function clearAllLocalTracks(): Promise<void> {
  await dbClearTracks();
  unload();
  const { tracks, playlists } = get();
  for (const t of tracks) URL.revokeObjectURL(t.url);
  const nextPlaylists = playlists.map((pl) => ({ ...pl, trackIds: [] }));
  for (const pl of nextPlaylists) void dbPutPlaylist(pl).catch(() => {});
  put({ tracks: [], playlists: nextPlaylists, queue: [] });
}

// ------------------------------------------------------------------ custom playlists
export async function createLocalPlaylist(name: string): Promise<LocalPlaylist | null> {
  const clean = name.trim();
  if (!clean) return null;
  seq += 1;
  const pl: LocalPlaylist = { id: `lp-${Date.now()}-${seq}`, name: clean, trackIds: [], createdAt: Date.now() };
  await dbPutPlaylist(pl).catch(() => {});
  put({ playlists: [...get().playlists, pl] });
  return pl;
}

export async function deleteLocalPlaylist(id: string): Promise<void> {
  await dbDeletePlaylist(id).catch(() => {});
  put({
    playlists: get().playlists.filter((p) => p.id !== id),
    activePlaylistId: get().activePlaylistId === id ? null : get().activePlaylistId,
  });
}

export async function addTrackToLocalPlaylist(playlistId: string, trackId: string): Promise<void> {
  const pl = get().playlists.find((p) => p.id === playlistId);
  if (!pl || pl.trackIds.includes(trackId)) return;
  const updated: LocalPlaylist = { ...pl, trackIds: [...pl.trackIds, trackId] };
  await dbPutPlaylist(updated).catch(() => {});
  put({ playlists: get().playlists.map((p) => (p.id === playlistId ? updated : p)) });
}

export async function removeTrackFromLocalPlaylist(playlistId: string, trackId: string): Promise<void> {
  const pl = get().playlists.find((p) => p.id === playlistId);
  if (!pl) return;
  const updated: LocalPlaylist = { ...pl, trackIds: pl.trackIds.filter((x) => x !== trackId) };
  await dbPutPlaylist(updated).catch(() => {});
  put({ playlists: get().playlists.map((p) => (p.id === playlistId ? updated : p)) });
}

// ------------------------------------------------------------------ playback & queue
export function playLocalTrack(trackId: string, playlistId: string | null = null, restart = false) {
  const track = get().tracks.find((t) => t.id === trackId);
  const el = getAudio();
  if (!track || !el) return;
  if (get().activeTrackId !== trackId || restart) cue(el, track, playlistId);
  else put({ activePlaylistId: playlistId });
  play(el);
  savePosition();
}

/** Toggles the last-played local track (resuming from its exact saved timestamp). Returns true if handled. */
export async function toggleLastLocalTrack(): Promise<boolean> {
  if (get().playing) {
    pause();
    return true;
  }
  await hydrateLocalLibrary();
  const last = readLastAudio();
  if (last?.source !== "local") return false;
  const el = getAudio();
  if (!el || (get().activeTrackId !== last.trackId && !cueLast())) return false;
  play(el);
  return true;
}

export function playLocalPlaylist(playlistId: string) {
  const { playlists, tracks, shuffle } = get();
  const ids = playlists.find((p) => p.id === playlistId)?.trackIds.filter((id) => tracks.some((t) => t.id === id));
  if (!ids?.length) return;
  playLocalTrack(shuffle ? ids[Math.floor(Math.random() * ids.length)] : ids[0], playlistId, true);
}

export function toggleLocalLibraryPlay() {
  const { playing, activeTrackId, activePlaylistId, tracks } = get();
  const el = getAudio();
  if (playing) pause();
  else if (activeTrackId && el) play(el);
  else if (tracks.length) playLocalTrack(tracks[0].id, activePlaylistId);
}

/** Stops, and the player goes away until something plays again. The play button and Ctrl+. still bring it back. */
export function closeLocalLibrary() {
  if (get().playing) savePosition();
  pause();
  put({ activeTrackId: null, activePlaylistId: null });
  if (audio) audio.currentTime = 0; // after the song is let go, or the start would be saved as its spot
  progress.put(NO_PROGRESS);
  closeLastAudio();
}

export const nextLocalLibraryTrack = () => advanceTrack(true);

export function prevLocalLibraryTrack() {
  if (audio && audio.currentTime > 3) return seekLocalLibrary(0);
  const { activeTrackId, activePlaylistId } = get();
  const ids = contextTrackIds();
  if (!ids.length) return;
  const at = activeTrackId ? ids.indexOf(activeTrackId) : 0;
  playLocalTrack(ids[at <= 0 ? ids.length - 1 : at - 1], activePlaylistId, true);
}

export function seekLocalLibrary(seconds: number) {
  const el = getAudio();
  if (!el || !get().activeTrackId) return;
  const at = Math.max(0, Math.min(progress.get().duration || seconds, seconds));
  el.currentTime = at;
  progress.put({ currentTime: at });
  savePosition();
}

export function setLocalLibraryVolume(percent: number) {
  put({ volume: Math.max(0, Math.min(100, Math.round(percent))) });
  if (audio) applyLocalGain(audio);
}

export function cycleLocalLoop() {
  const { loop } = get();
  put({ loop: loop === "off" ? "all" : loop === "all" ? "one" : "off" });
}

export const toggleLocalShuffle = () => put({ shuffle: !get().shuffle });

export function addToLocalQueue(trackId: string): boolean {
  if (!get().tracks.some((t) => t.id === trackId)) return false;
  const tailId = get().queue.length > 0 ? get().queue[get().queue.length - 1] : get().activeTrackId;
  if (tailId === trackId) return false;
  put({ queue: [...get().queue, trackId] });
  return true;
}

export function queueLocalPlaylist(playlistId: string) {
  const pl = get().playlists.find((p) => p.id === playlistId);
  if (!pl) return;
  let tailId: string | null = get().queue.length > 0 ? get().queue[get().queue.length - 1] : get().activeTrackId;
  const next: string[] = [];
  for (const id of pl.trackIds) {
    if (!get().tracks.some((t) => t.id === id)) continue;
    if (id === tailId) continue;
    tailId = id;
    next.push(id);
  }
  if (!next.length) return;
  put({ queue: [...get().queue, ...next] });
}

export function removeFromLocalQueue(index: number) {
  put({ queue: get().queue.filter((_, i) => i !== index) });
}

export function reorderLocalQueue(from: number, to: number) {
  put({ queue: moveQueueItem(get().queue, from, to) });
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
    playlists: get().playlists.map((pl) => ({
      name: pl.name,
      tracks: pl.trackIds
        .map((id) => get().tracks.find((t) => t.id === id))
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
        get().tracks.find((t) => t.name === tName && t.size === tSize) ??
        get().tracks.find((t) => t.name.toLowerCase() === tName.toLowerCase());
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
