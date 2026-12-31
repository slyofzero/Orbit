// A made-up browser for the players: a clock that only moves with `wait`, Web Audio and <audio> that play by it,
// IndexedDB (with a full disk on request) and localStorage. Import it before the players.
import { soundById } from "@/lib/sounds";

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const g = globalThis as Any;

// ------------------------------------------------------------------ the clock
let T = Date.parse("2026-12-29T12:00:00+05:30");
type Timer = { id: number; at: number; f: () => void; every?: number };
let timers: Timer[] = [];
let ids = 1;
const later = (f: () => void, ms = 0, every?: number) => {
  timers.push({ id: ids, at: T + ms, f, every });
  return ids++;
};
const cancel = (id: number) => void (timers = timers.filter((t) => t.id !== id));
g.setTimeout = (f: () => void, ms?: number) => later(f, ms);
g.setInterval = (f: () => void, ms = 0) => later(f, ms, Math.max(1, ms));
g.clearTimeout = g.clearInterval = cancel;
Date.now = () => T;
/** Lets everything that waits for an answer get it, without the clock moving. */
export const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise<void>((r) => setImmediate(r));
};
export async function wait(sec: number) {
  const end = T + sec * 1000;
  for (;;) {
    const next = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
    if (!next) break;
    T = Math.max(T, next.at);
    if (next.every) next.at += next.every;
    else cancel(next.id);
    next.f();
    for (let i = 0; i < 10; i++) await Promise.resolve();
  }
  T = end;
  await settle();
}

// ------------------------------------------------------------------ storage
export const kept = new Map<string, string>();
g.localStorage = {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
};
export const last = () => JSON.parse(kept.get("orbit.audio.last") ?? "null");
const pageListeners = new Map<string, Set<() => void>>();
g.window = {
  addEventListener: (n: string, f: () => void) => void pageListeners.set(n, (pageListeners.get(n) ?? new Set()).add(f)),
  removeEventListener: (n: string, f: () => void) => void pageListeners.get(n)?.delete(f),
};
export const leavePage = () => pageListeners.get("pagehide")?.forEach((f) => f());

// other tabs
export const tabs = { sent: 0, hear: () => {} };
g.BroadcastChannel = class {
  set onmessage(f: () => void) {
    tabs.hear = f;
  }
  postMessage() {
    tabs.sent++;
  }
};

// ------------------------------------------------------------------ Web Audio
const param = () => ({
  value: 0,
  cancelScheduledValues() {},
  setValueAtTime(v: number) {
    this.value = v;
  },
  linearRampToValueAtTime(v: number) {
    this.value = v;
  },
  setTargetAtTime(v: number) {
    this.value = v;
  },
});
const buffer = (id: string, duration: number) => {
  const data = new Float32Array(2000).fill(0.1);
  return { id, duration, length: 2000, sampleRate: 10, numberOfChannels: 1, getChannelData: () => data };
};
/** Every buffer that sounds now: its id, and where it started. */
export const sounding: { id: string; offset: number; loop: boolean; stopping: boolean }[] = [];
export const heard = () =>
  sounding
    .filter((s) => !s.stopping)
    .map((s) => s.id)
    .sort()
    .join();
export const engine = { gains: [] as Any[], awake: true, broken: new Set<string>(), fetched: [] as string[] };
/** The master volume of Orbit's sounds: the first gain made. */
export const master = () => engine.gains[0].gain.value as number;
g.AudioContext = class {
  destination = {};
  state = "running";
  get currentTime() {
    return T / 1000;
  }
  createGain() {
    const n = { gain: param(), connect: (x: Any) => x, disconnect() {} };
    engine.gains.push(n);
    return n;
  }
  createMediaElementSource() {
    return { connect: (x: Any) => x };
  }
  createBuffer() {
    return buffer(decoding, 60);
  }
  createBufferSource() {
    let me: (typeof sounding)[number] | null = null;
    let timer = 0;
    const node: Any = { buffer: null, loop: false, onended: null, connect: (x: Any) => x };
    const end = () => {
      if (!me) return;
      sounding.splice(sounding.indexOf(me), 1);
      me = null;
      node.onended?.();
    };
    node.start = (_: number, offset = 0) => {
      me = { id: node.buffer.id, offset, loop: node.loop, stopping: false };
      sounding.push(me);
      if (!node.loop) timer = later(end, (node.buffer.duration - offset) * 1000);
    };
    // a stopped node ends too, as in a real browser
    node.stop = (at = T / 1000) => {
      if (me) me.stopping = true;
      cancel(timer);
      later(end, Math.max(0, at * 1000 - T));
    };
    return node;
  }
  async resume() {
    engine.awake = true;
  }
  async suspend() {
    engine.awake = false;
  }
  async decodeAudioData(b: Any) {
    decoding = b.id;
    return buffer(b.id, 60);
  }
};
let decoding = "";
g.OfflineAudioContext = class {
  async decodeAudioData(b: Any) {
    return buffer(b.id ?? "upload", soundById(b.id ?? "")?.song ?? 1);
  }
};
g.fetch = async (url: string) => {
  const id = /\/sounds\/(.+)\.mp3$/.exec(url)?.[1];
  if (!id) return { ok: true, blob: async () => new Blob(["x"]) };
  engine.fetched.push(id);
  if (engine.broken.has(id)) return { ok: false, status: 404 };
  return { ok: true, arrayBuffer: async () => Object.assign(new ArrayBuffer(8), { id }) };
};

// ------------------------------------------------------------------ <audio>
/** A made-up song: `seconds` long. Its bytes are its name and length, so the same one has the same hash. */
export const song = (name: string, seconds: number, type = "audio/mpeg") =>
  new File([`${name}|${seconds}`], `${name}.mp3`, { type });
const urls = new Map<string, number>();
export const live = { urls: () => urls.size };
URL.createObjectURL = (b: Any) => {
  const url = `blob:${ids++}`;
  urls.set(url, 0);
  void b.text().then((t: string) => urls.set(url, Number(t.split("|")[1])));
  return url;
};
URL.revokeObjectURL = (u: string) => void urls.delete(u);
export const players: Player[] = [];
export class Player extends EventTarget {
  paused = true;
  ended = false;
  duration = Number.NaN;
  volume = 1;
  preload = "";
  #src = "";
  #at = 0;
  constructor() {
    super();
    players.push(this);
    later(() => this.#tick(), 250, 250);
  }
  get src() {
    return this.#src;
  }
  set src(u: string) {
    this.#src = u;
    this.paused = true;
    this.ended = false;
    this.duration = Number.NaN;
    this.#at = 0;
    later(() => {
      if (this.#src !== u) return;
      this.duration = urls.get(u) ?? Number.NaN;
      this.dispatchEvent(new Event("loadedmetadata"));
    }, 10);
  }
  get currentTime() {
    return this.#at;
  }
  set currentTime(v: number) {
    this.#at = v;
    this.ended = false;
  }
  #tick() {
    if (this.paused || !Number.isFinite(this.duration)) return;
    this.#at = Math.min(this.duration, this.#at + 0.25);
    this.dispatchEvent(new Event("timeupdate"));
    if (this.#at < this.duration) return;
    this.paused = this.ended = true;
    this.dispatchEvent(new Event("pause"));
    this.dispatchEvent(new Event("ended"));
  }
  async play() {
    if (!this.#src) throw Object.assign(new Error("no source"), { name: "NotSupportedError" });
    if (this.ended) this.currentTime = 0;
    this.paused = false;
    this.dispatchEvent(new Event("play"));
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
  load() {}
  removeAttribute() {
    this.src = "";
  }
}
g.Audio = Player;

// ------------------------------------------------------------------ IndexedDB
export const disk = { tables: new Map<string, Map<string, Any>>(), full: false, refuse: false };
const request = (work: () => unknown) => {
  const r: Any = {};
  queueMicrotask(() => {
    r.result = work();
    r.onsuccess?.();
  });
  return r;
};
const database = {
  objectStoreNames: { contains: (n: string) => disk.tables.has(n) },
  createObjectStore: (n: string) => void disk.tables.set(n, new Map()),
  transaction(name: string, mode: string) {
    const table = disk.tables.get(name)!;
    const copy = new Map(table);
    const tx: Any = { error: null };
    let puts = 0;
    tx.objectStore = () => ({
      get: (id: string) => request(() => copy.get(id)),
      getAll: () => request(() => [...copy.values()].map((v) => ({ ...v }))),
      put: (v: Any) => {
        puts++;
        copy.set(v.id, { ...v });
      },
      delete: (id: string) => void copy.delete(id),
      clear: () => copy.clear(),
    });
    // it is saved (or refused) only at the end, as in a real browser
    if (mode === "readwrite")
      setImmediate(() => {
        if (disk.refuse || (disk.full && puts)) {
          tx.error = Object.assign(new Error("refused"), { name: disk.full ? "QuotaExceededError" : "UnknownError" });
          tx.onabort?.();
        } else {
          disk.tables.set(name, copy);
          tx.oncomplete?.();
        }
      });
    return tx;
  },
};
g.indexedDB = {
  open: () => {
    const r: Any = { result: database };
    queueMicrotask(() => {
      if (!disk.tables.size) r.onupgradeneeded?.();
      r.onsuccess?.();
    });
    return r;
  },
};
export const saved = (table: "tracks" | "playlists") => [...(disk.tables.get(table)?.values() ?? [])];
