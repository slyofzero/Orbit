// Lightweight playlist/track metadata written into progress.json (no audio bytes).
// Audio files live only in this browser's IndexedDB (lib/localMusicDb.ts) and cannot be exported in JSON.
// Keeping this manifest lets Import progress remind the user which songs they need to re-upload.

export interface MusicTrackRef {
  name: string;
  duration: number;
  size: number;
  hash?: string;
}

export interface MusicPlaylistRef {
  name: string;
  tracks: MusicTrackRef[];
}

export interface MusicManifest {
  version: 1;
  playlists: MusicPlaylistRef[];
  unplaylisted: MusicTrackRef[];
}

export interface MissingMusicReport {
  missingPlaylists: MusicPlaylistRef[];
  missingUnplaylisted: MusicTrackRef[];
  totalMissing: number;
  totalInBackup: number;
}

type TrackLike = { id: string; name: string; duration: number; size: number; hash?: string };
type PlaylistLike = { name: string; trackIds: string[] };

const toRef = (t: TrackLike): MusicTrackRef => ({
  name: t.name,
  duration: t.duration,
  size: t.size,
  ...(t.hash ? { hash: t.hash } : {}),
});

/** Converts local library records into a compact manifest for progress.json, or null when empty. */
export function buildMusicManifest(tracks: TrackLike[], playlists: PlaylistLike[]): MusicManifest | null {
  if (!tracks.length && !playlists.length) return null;
  const byId = new Map(tracks.map((t) => [t.id, t]));
  const inAnyPlaylist = new Set<string>();
  const outPlaylists: MusicPlaylistRef[] = [];

  for (const pl of playlists) {
    const refs: MusicTrackRef[] = [];
    for (const id of pl.trackIds) {
      const t = byId.get(id);
      if (!t) continue;
      inAnyPlaylist.add(id);
      refs.push(toRef(t));
    }
    if (refs.length || pl.name.trim()) outPlaylists.push({ name: pl.name, tracks: refs });
  }

  const unplaylisted = tracks.filter((t) => !inAnyPlaylist.has(t.id)).map(toRef);
  if (!outPlaylists.length && !unplaylisted.length) return null;
  return { version: 1, playlists: outPlaylists, unplaylisted };
}

/** Adds the manifest to the text of progress.json without reading that text back: it can be 50 MB. */
export function withMusic(progress: string, manifest: MusicManifest | null | undefined): string {
  const end = progress.lastIndexOf("}");
  if (!manifest || end < 0) return progress;
  const comma = progress.slice(0, end).trimEnd().endsWith("{") ? "" : ",";
  return `${progress.slice(0, end)}${comma}"music_playlists":${JSON.stringify(manifest)}}`;
}

const isTrackRef = (v: unknown): v is MusicTrackRef =>
  typeof v === "object" &&
  v !== null &&
  typeof (v as MusicTrackRef).name === "string" &&
  typeof (v as MusicTrackRef).duration === "number" &&
  typeof (v as MusicTrackRef).size === "number" &&
  ((v as MusicTrackRef).hash === undefined || typeof (v as MusicTrackRef).hash === "string");

export function isMusicManifest(v: unknown): v is MusicManifest {
  if (typeof v !== "object" || v === null) return false;
  const m = v as MusicManifest;
  if (m.version !== 1 || !Array.isArray(m.playlists) || !Array.isArray(m.unplaylisted)) return false;
  return (
    m.unplaylisted.every(isTrackRef) &&
    m.playlists.every(
      (p) =>
        typeof p === "object" &&
        p !== null &&
        typeof p.name === "string" &&
        Array.isArray(p.tracks) &&
        p.tracks.every(isTrackRef),
    )
  );
}

/** Total unique tracks referenced in a manifest (deduped by hash when present, else name + size). */
export function countManifestTracks(manifest: MusicManifest): number {
  const seen = new Set<string>();
  const keyOf = (t: MusicTrackRef) => (t.hash ? `h:${t.hash}` : `n:${t.name.toLowerCase()}|${t.size}`);
  for (const pl of manifest.playlists) for (const t of pl.tracks) seen.add(keyOf(t));
  for (const t of manifest.unplaylisted) seen.add(keyOf(t));
  return seen.size;
}

/** Checks which backup tracks are missing from the current browser. Returns null when everything is present. */
export function findMissingMusic(
  manifest: MusicManifest,
  existing: Pick<TrackLike, "name" | "size" | "hash">[],
): MissingMusicReport | null {
  const hashes = new Set<string>();
  const nameSizes = new Set<string>();
  for (const t of existing) {
    if (t.hash) hashes.add(t.hash);
    nameSizes.add(`${t.name.toLowerCase()}|${t.size}`);
  }
  const has = (t: MusicTrackRef) => (t.hash ? hashes.has(t.hash) : nameSizes.has(`${t.name.toLowerCase()}|${t.size}`));

  const missingPlaylists: MusicPlaylistRef[] = [];
  for (const pl of manifest.playlists) {
    const missing = pl.tracks.filter((t) => !has(t));
    if (missing.length) missingPlaylists.push({ name: pl.name, tracks: missing });
  }
  const missingUnplaylisted = manifest.unplaylisted.filter((t) => !has(t));

  const missingKeys = new Set<string>();
  const keyOf = (t: MusicTrackRef) => (t.hash ? `h:${t.hash}` : `n:${t.name.toLowerCase()}|${t.size}`);
  for (const pl of missingPlaylists) for (const t of pl.tracks) missingKeys.add(keyOf(t));
  for (const t of missingUnplaylisted) missingKeys.add(keyOf(t));

  if (!missingKeys.size) return null;
  return {
    missingPlaylists,
    missingUnplaylisted,
    totalMissing: missingKeys.size,
    totalInBackup: countManifestTracks(manifest),
  };
}

const STORAGE_KEY = "orbit:missing-music";
export const MISSING_MUSIC_EVENT = "orbit:missing-music";
export const OPEN_SETTINGS_EVENT = "orbit:settings-open";

export function savePendingMissingMusic(report: MissingMusicReport): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(report));
  } catch {
    // ignore storage errors
  }
}

export function readPendingMissingMusic(): MissingMusicReport | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MissingMusicReport;
    if (
      !parsed ||
      !Array.isArray(parsed.missingPlaylists) ||
      !Array.isArray(parsed.missingUnplaylisted) ||
      typeof parsed.totalMissing !== "number"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingMissingMusic(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
