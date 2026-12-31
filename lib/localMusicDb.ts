"use client";
// Browser-only IndexedDB storage for the user's local audio files and custom playlists.
// Nothing is uploaded anywhere: blobs and playlists stay strictly on this device and survive page reloads.

const DB_NAME = "orbit-local-music";
const DB_VERSION = 1;
const STORE_TRACKS = "tracks";
const STORE_PLAYLISTS = "playlists";

export type StoredTrackRecord = {
  id: string;
  name: string;
  size: number;
  type: string;
  duration: number;
  addedAt: number;
  /** optional loudness normalization gain multiplier (computed once on upload/play) */
  normGain?: number;
  /** SHA-256 hex digest of the raw file bytes (saved on upload to skip duplicates) */
  hash?: string;
  blob: Blob;
};

export type StoredPlaylistRecord = {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB unavailable"));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_TRACKS)) {
        db.createObjectStore(STORE_TRACKS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_PLAYLISTS)) {
        db.createObjectStore(STORE_PLAYLISTS, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error("Failed to open local music DB"));
    };
  });
  return dbPromise;
}

function result<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

/** One write, done only when it is really saved: a full disk shows up at the end, not when the write is asked for. */
async function write(name: string, change: (store: IDBObjectStore) => void): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(name, "readwrite");
  const saved = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB write failed"));
  });
  change(tx.objectStore(name));
  return saved;
}

/** Changes some fields of a saved song, if it is still there. */
const patchTrack = (id: string, patch: (r: StoredTrackRecord) => Partial<StoredTrackRecord> | null) =>
  write(STORE_TRACKS, (store) => {
    const req = store.get(id) as IDBRequest<StoredTrackRecord | undefined>;
    req.onsuccess = () => {
      const next = req.result && patch(req.result);
      if (next) store.put({ ...req.result, ...next });
    };
  });

export async function dbGetAllTracks(): Promise<StoredTrackRecord[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_TRACKS, "readonly");
  const rows = await result(tx.objectStore(STORE_TRACKS).getAll());
  return (rows as StoredTrackRecord[]).sort((a, b) => a.addedAt - b.addedAt);
}

export const dbPutTrack = (record: StoredTrackRecord) => write(STORE_TRACKS, (s) => void s.put(record));
export const dbUpdateTrackDuration = (id: string, duration: number) =>
  patchTrack(id, (r) => (Math.abs(r.duration - duration) > 0.5 ? { duration } : null));
export const dbUpdateTrackNormGain = (id: string, normGain: number) => patchTrack(id, () => ({ normGain }));
export const dbDeleteTrack = (id: string) => write(STORE_TRACKS, (s) => void s.delete(id));
export const dbClearTracks = () => write(STORE_TRACKS, (s) => void s.clear());

export async function dbGetAllPlaylists(): Promise<StoredPlaylistRecord[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_PLAYLISTS, "readonly");
  const rows = await result(tx.objectStore(STORE_PLAYLISTS).getAll());
  return (rows as StoredPlaylistRecord[]).sort((a, b) => a.createdAt - b.createdAt);
}

export const dbPutPlaylist = (record: StoredPlaylistRecord) => write(STORE_PLAYLISTS, (s) => void s.put(record));
export const dbDeletePlaylist = (id: string) => write(STORE_PLAYLISTS, (s) => void s.delete(id));
