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

function txDone<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

export async function dbGetAllTracks(): Promise<StoredTrackRecord[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_TRACKS, "readonly");
  const rows = await txDone(tx.objectStore(STORE_TRACKS).getAll());
  return (rows as StoredTrackRecord[]).sort((a, b) => a.addedAt - b.addedAt);
}

export async function dbPutTrack(record: StoredTrackRecord): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_TRACKS, "readwrite");
  await txDone(tx.objectStore(STORE_TRACKS).put(record));
}

export async function dbUpdateTrackDuration(id: string, duration: number): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_TRACKS, "readwrite");
  const store = tx.objectStore(STORE_TRACKS);
  const existing = (await txDone(store.get(id))) as StoredTrackRecord | undefined;
  if (existing && Math.abs(existing.duration - duration) > 0.5) {
    await txDone(store.put({ ...existing, duration }));
  }
}

export async function dbUpdateTrackNormGain(id: string, normGain: number): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_TRACKS, "readwrite");
  const store = tx.objectStore(STORE_TRACKS);
  const existing = (await txDone(store.get(id))) as StoredTrackRecord | undefined;
  if (existing) {
    await txDone(store.put({ ...existing, normGain }));
  }
}

export async function dbDeleteTrack(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_TRACKS, "readwrite");
  await txDone(tx.objectStore(STORE_TRACKS).delete(id));
}

export async function dbClearTracks(): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_TRACKS, "readwrite");
  await txDone(tx.objectStore(STORE_TRACKS).clear());
}

export async function dbGetAllPlaylists(): Promise<StoredPlaylistRecord[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_PLAYLISTS, "readonly");
  const rows = await txDone(tx.objectStore(STORE_PLAYLISTS).getAll());
  return (rows as StoredPlaylistRecord[]).sort((a, b) => a.createdAt - b.createdAt);
}

export async function dbPutPlaylist(record: StoredPlaylistRecord): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_PLAYLISTS, "readwrite");
  await txDone(tx.objectStore(STORE_PLAYLISTS).put(record));
}

export async function dbDeletePlaylist(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_PLAYLISTS, "readwrite");
  await txDone(tx.objectStore(STORE_PLAYLISTS).delete(id));
}
