// The ambient sounds: the library (Settings → Sounds), what is chosen and what a click does. Pure; lib/ambient.ts plays
// them. The files are public/sounds/<id>.mp3, made by scripts/sounds/build.py. docs/COMPONENTS.md §Ambient sounds.
// Only recordings that may be used freely belong here, each with its credit and where it came from.

export type SoundGroup = "lofi" | "recorded" | "space" | "nature" | "noise";
export type Sound = {
  id: string;
  name: string;
  about: string;
  group: SoundGroup;
  /** a whole song: how long it is, in seconds. It plays from start to end, then the next one starts */
  song?: number;
  /** a real recording: who made it and the page it is from. Left out = made for Orbit (scripts/sounds/build.py) */
  source?: { credit: string; url: string };
};

export const SOUND_GROUPS: { id: SoundGroup; title: string; about: string }[] = [
  {
    id: "lofi",
    title: "Lofi",
    about: "Slow, dusty beats to study to.",
  },
  {
    id: "recorded",
    title: "Real space",
    about: "Signals picked up by spacecraft and turned into sound, slowed or softened here so they stay calm.",
  },
  { id: "space", title: "Imagined space", about: "Made for Orbit: what space might sound like from the inside." },
  { id: "nature", title: "Nature", about: "Mostly recorded outdoors, many in US national parks." },
  { id: "noise", title: "Plain noise", about: "Even noise that covers up voices and traffic." },
];

const EARTH = "https://www.nasa.gov/missions/mms/nasa-listens-in-as-electrons-whistle-while-they-work/";
const NPS = "https://www.nps.gov/subjects/sound/";
const YELL = "https://www.nps.gov/yell/learn/photosmultimedia/";

const FMA = "https://freemusicarchive.org/music/holiznacc0/";
const WINTER = { album: "Winter Lofi", year: 2023, url: `${FMA}winter-lofi/` };
const SPRING = { album: "Spring at last", year: 2022, url: `${FMA}spring-at-last-lofi-tape/` };
const MILKY_1 = { album: "Only In The Milky Way 1", year: 2022, url: `${FMA}only-in-the-milky-way-part-1/` };

/** A song by HoliznaCC0 on the Free Music Archive (CC0). `page`: the end of its address there. */
const lofi = (id: string, name: string, song: number, from: typeof WINTER, page = id): Sound => ({
  id: `lofi-${id}`,
  name,
  about: `From ${from.album} (${from.year})`,
  group: "lofi",
  song,
  source: { credit: `HoliznaCC0, from ${from.album} (Free Music Archive), CC0`, url: `${from.url}${page}/` },
});

/** A song from the Chill Lofi Mix (YouTube). */
const CHILL_MIX = "https://www.youtube.com/watch?v=CLeZyIID9Bo";
const chill = (id: string, name: string, artist: string, song: number, startSec: number): Sound => ({
  id: `lofi-${id}`,
  name,
  about: `By ${artist}`,
  group: "lofi",
  song,
  source: { credit: `${artist} (Chill Lofi Mix)`, url: `${CHILL_MIX}&t=${startSec}s` },
});

export const SOUNDS: readonly Sound[] = [
  lofi("love", "Love", 187, MILKY_1, "love-1"),
  lofi("2-hour-delay", "2 Hour Delay", 132, WINTER, "2-hour-delay-1"),
  lofi("winter-blues", "Winter Blues", 223, WINTER),
  lofi("fire-place", "Fire Place", 169, WINTER),
  lofi("spring-at-last", "Spring At Last", 137, SPRING),
  lofi("april-showers", "April Showers", 127, SPRING),
  chill("lunch-break", "Lunch Break", "Sutton", 107, 0),
  chill("exhale", "Exhale", "Noji", 132, 107),
  chill("bloom", "Bloom", "Hazue", 118, 349),
  chill("free-as-a-bird", "Free as a Bird", "Thymes", 134, 568),
  chill("wanderlust", "Wanderlust", "Midnight Hour", 90, 837),
  chill("lets-fly-away", "Let's Fly Away", "Ninn Tendo", 101, 1036),
  chill("down-by-the-lake", "Down by the Lake", "Kid City", 119, 1236),
  chill("memory-lane", "Memory Lane", "Lé Mon", 136, 1820),
  chill("cozy", "Cozy", "drowsy", 127, 2272),
  chill("leap-of-faith", "Leap of Faith", "swiftly", 104, 2524),
  chill("daylight", "Daylight", "Thymes", 108, 2738),
  chill("all-by-myself", "All By Myself", "Revoir", 122, 2846),
  chill("evergreen", "Evergreen", "wide awake", 110, 2968),
  chill("lost-world", "Lost World", "drowsy", 143, 3469),
  chill("rest", "Rest", "Hazue", 143, 3723),
  chill("end-of-the-road", "End of the Road", "home grown", 109, 3980),
  chill("serenity-now", "Serenity Now", "Midnight Hour", 120, 4199),
  chill("drift", "Drift", "Revoir, Ninn Tendo", 121, 4783),
  chill("sunset-in-chicago", "Sunset in Chicago", "Lé Mon", 115, 5173),
  chill("scotch-and-soda", "Scotch and Soda", "Hazue, Sutton, home grown", 146, 5530),

  {
    id: "saturn",
    name: "Saturn's radio",
    about: "Radio waves from its auroras, heard by Cassini",
    group: "recorded",
    source: {
      credit: "NASA/JPL/University of Iowa",
      url: "https://commons.wikimedia.org/wiki/File:Eerie_Sounds_of_Saturn%E2%80%99s_Radio_Emissions_(PIA07966).wav",
    },
  },
  {
    id: "jupiter",
    name: "Passing Jupiter",
    about: "Radio waves Cassini met on its way to Saturn",
    group: "recorded",
    source: { credit: "NASA", url: "https://commons.wikimedia.org/wiki/File:Cassini_RPWS_Jupiter_010104.ogg" },
  },
  {
    id: "sun",
    name: "The Sun's hum",
    about: "The Sun's own vibrations, sped up until they sing",
    group: "recorded",
    source: {
      credit: "SOHO (ESA & NASA), made by A. Kosovichev, Stanford Experimental Physics Lab",
      url: "https://www.nasa.gov/solar-system/sounds-of-the-sun/",
    },
  },
  {
    id: "earth-chorus",
    name: "Earth's chorus",
    about: "Waves around Earth that rise like birdsong",
    group: "recorded",
    source: { credit: "NASA/University of Iowa", url: EARTH },
  },
  {
    id: "whistlers",
    name: "Whistlers",
    about: "Lightning, stretched into falling whistles by space",
    group: "recorded",
    source: { credit: "NASA/University of Iowa", url: EARTH },
  },
  {
    id: "earth-hiss",
    name: "Earth's hiss",
    about: "The soft rush of the plasma around our planet",
    group: "recorded",
    source: { credit: "NASA/University of Iowa", url: EARTH },
  },

  { id: "deep-space", name: "Deep space", about: "A low, slow drone", group: "space" },
  { id: "nebula", name: "Nebula", about: "Wide chords that melt into each other", group: "space" },
  { id: "starlight", name: "Starlight", about: "Soft bells, far apart", group: "space" },
  {
    id: "black-hole",
    name: "Black hole",
    about: "A slow, deep B flat, the note of the Perseus black hole",
    group: "space",
  },
  { id: "spaceship", name: "Spaceship cabin", about: "Engines humming behind the wall", group: "space" },
  { id: "solar-wind", name: "Solar wind", about: "Airy gusts that come and go", group: "space" },
  { id: "mars-wind", name: "Martian wind", about: "A thin, muffled wind over red sand", group: "space" },

  {
    id: "light-rain",
    name: "Light rain",
    about: "Gentle rain on a summer day",
    group: "nature",
    source: {
      credit: "kvgarlic (freesound.org), CC0",
      url: "https://commons.wikimedia.org/wiki/File:Light_Rain_Distant_Thunder_July_5th_2016.wav",
    },
  },
  {
    id: "thunder",
    name: "Distant thunder",
    about: "A storm rolling over Yellowstone, with a robin",
    group: "nature",
    source: { credit: "NPS/Jennifer Jerrett", url: `${YELL}sounds-thunder.htm` },
  },
  {
    id: "stream",
    name: "Forest stream",
    about: "Water running through Muir Woods",
    group: "nature",
    source: { credit: "National Park Service", url: `${NPS}sounds-stream.htm` },
  },
  { id: "ocean", name: "Ocean waves", about: "Slow waves on a beach (made for Orbit)", group: "nature" },
  { id: "wind", name: "Night wind", about: "Wind in the trees (made for Orbit)", group: "nature" },
  { id: "campfire", name: "Campfire", about: "A low fire with a few crackles (made for Orbit)", group: "nature" },
  {
    id: "crickets",
    name: "Crickets",
    about: "A warm night in the grass",
    group: "nature",
    source: { credit: "National Park Service", url: `${NPS}sounds-crickets.htm` },
  },
  {
    id: "frogs",
    name: "Frog pond",
    about: "Chorus frogs in Yellowstone",
    group: "nature",
    source: { credit: "NPS/Neal Herbert", url: `${YELL}sounds-chorusfrogs.htm` },
  },
  {
    id: "dawn-birds",
    name: "Dawn birds",
    about: "Yellowstone waking up",
    group: "nature",
    source: { credit: "NPS/Jennifer Jerrett", url: `${YELL}sounds-dawnchorus.htm` },
  },
  {
    id: "geyser",
    name: "Geyser",
    about: "The deep rumble of Castle Geyser",
    group: "nature",
    source: { credit: "NPS/Jennifer Jerrett", url: `${YELL}sounds-castlegeyser.htm` },
  },
  {
    id: "mud-pots",
    name: "Bubbling mud",
    about: "Fountain Paint Pot, plopping along",
    group: "nature",
    source: { credit: "NPS/Jennifer Jerrett", url: `${YELL}sounds-fountainpaintpots.htm` },
  },

  { id: "brown-noise", name: "Brown noise", about: "Deep and warm, like a far waterfall", group: "noise" },
  { id: "pink-noise", name: "Pink noise", about: "Balanced, like steady rain", group: "noise" },
  { id: "white-noise", name: "White noise", about: "Bright, like a fan", group: "noise" },
];

const BY_ID = new Map(SOUNDS.map((s) => [s.id, s]));
export const soundById = (id: string) => BY_ID.get(id);
export const soundFile = (id: string) => `/sounds/${id}.mp3`;

/** How many can play together. */
export const MIX_MAX = 3;

/** The setting `sounds` ("light-rain,deep-space") as ids, or null when it isn't a list of known sounds. */
export function readMix(text: string): string[] | null {
  const ids = text.split(",");
  return ids.length <= MIX_MAX && new Set(ids).size === ids.length && ids.every((id) => BY_ID.has(id)) ? ids : null;
}

/** "Light rain and Deep space" */
export function mixName(mix: readonly string[]): string {
  const names = mix.map((id) => BY_ID.get(id)?.name ?? id);
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** A click on a sound in the library. One that plays stops; another one starts, instead of what plays or, with `many`,
 *  along with it (past MIX_MAX the oldest makes room). The mix is never empty: it is what the play button brings back. */
export function tapSound(
  mix: readonly string[],
  playing: boolean,
  id: string,
  many: boolean,
): { mix: string[]; playing: boolean } {
  if (!playing) return { mix: [id], playing: true };
  if (mix.includes(id)) {
    const rest = mix.filter((x) => x !== id);
    return rest.length ? { mix: rest, playing: true } : { mix: [id], playing: false };
  }
  return { mix: many ? [...mix, id].slice(-MIX_MAX) : [id], playing: true };
}

/** The old setting `sound_autoplay` (songs always play one after another now): old backups still hold it. */
export const AUTOPLAY_CHOICES: readonly string[] = ["off", "all", ...SOUND_GROUPS.map((g) => g.id)];

const groupIds = (group: SoundGroup) => SOUNDS.filter((s) => s.group === group).map((s) => s.id);

/** The sound after (or before) `id` in its group; past the end it starts again. */
export function stepSound(group: SoundGroup, id: string, dir: 1 | -1): string {
  const ids = groupIds(group);
  const at = ids.indexOf(id);
  return at < 0 ? ids[0] : ids[(at + dir + ids.length) % ids.length];
}

/** Shuffle: any sound of the group, but none of the ones just played (`played`, newest last): half of them pass before
 *  one can come back. `random` is from 0 up to 1. */
export function nextSound(group: SoundGroup, played: readonly string[], random: number): string {
  const pool = groupIds(group);
  const last = played.filter((id) => pool.includes(id)).slice(-Math.ceil(pool.length / 2));
  const free = pool.filter((id) => !last.includes(id));
  return free[Math.floor(random * free.length)];
}

/** The song of a mix, if it has one. */
export const songIn = (mix: readonly string[]): string | undefined => mix.find((id) => BY_ID.get(id)?.song);

/** The mix once `id` takes its turn: a song takes the place of the song, and what plays beside it stays. Any other sound
 *  plays alone, unless it is already there. */
export function withSound(mix: readonly string[], id: string): readonly string[] {
  if (mix.includes(id)) return mix;
  return BY_ID.get(id)?.song ? [id, ...mix.filter((x) => !BY_ID.get(x)?.song)] : [id];
}

/** What the play button brings back: the sound heard last (`last`), with what was chosen beside it (`chosen`, null when
 *  the user never chose). Someone new gets the first song. */
export function resumeMix(chosen: readonly string[] | null, last: string | undefined): readonly string[] {
  if (!last || !BY_ID.has(last)) return chosen ?? [SOUNDS.find((s) => s.song)!.id];
  return chosen && songIn(chosen) ? withSound(chosen, last) : withSound([], last);
}

/** Seconds as a clock: 187 → "3:07" */
export function songTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Moves a queue item from index `from` to index `to`, returning a new array. */
export function moveQueueItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list];
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** The slider's 0 to 100 as loudness: ears hear in steps of times, not of plus, so the low end gets finer. */
export const volumeGain = (percent: number) => (Math.min(100, Math.max(0, percent)) / 100) ** 2 * 1.6;

/** Target RMS loudness (in dBFS) shared by Orbit sounds and uploaded local tracks so they match on the same slider. */
export const TARGET_RMS_DB = -20;

/** Measures gated RMS loudness (dBFS) and peak linear amplitude across channels (skips near-silence below -55 dBFS). */
export function measureBufferLoudness(channels: readonly Float32Array[]): { rmsDb: number; peak: number } {
  if (!channels.length || !channels[0].length) return { rmsDb: -Infinity, peak: 0 };
  const blockSize = 1024;
  const gate = 10 ** (-55 / 10); // mean-square threshold for -55 dBFS
  const len = channels[0].length;
  let peak = 0;
  let totalSq = 0;
  let keptBlocks = 0;
  let fallbackSq = 0;
  let fallbackCount = 0;
  for (let start = 0; start < len; start += blockSize) {
    const end = Math.min(len, start + blockSize);
    let blockSq = 0;
    let count = 0;
    for (let c = 0; c < channels.length; c++) {
      const ch = channels[c];
      for (let i = start; i < end; i++) {
        const s = ch[i];
        const a = Math.abs(s);
        if (a > peak) peak = a;
        blockSq += s * s;
        count += 1;
      }
    }
    if (count > 0) {
      const meanSq = blockSq / count;
      fallbackSq += blockSq;
      fallbackCount += count;
      if (meanSq >= gate) {
        totalSq += meanSq;
        keptBlocks += 1;
      }
    }
  }
  const rmsSq = keptBlocks > 0 ? totalSq / keptBlocks : fallbackCount > 0 ? fallbackSq / fallbackCount : 0;
  const rmsDb = rmsSq > 0 ? 10 * Math.log10(rmsSq) : -Infinity;
  return { rmsDb, peak };
}

/** Computes a linear gain multiplier that brings a track's RMS loudness toward `targetDb` without clipping peaks. */
export function normalizeGain(rmsDb: number, targetDb = TARGET_RMS_DB, peak = 0, maxPeak = 0.98): number {
  if (!Number.isFinite(rmsDb) || rmsDb <= -60) return 1;
  const desired = 10 ** ((targetDb - rmsDb) / 20);
  const clamped = Math.min(2.5, Math.max(0.15, desired));
  if (peak > 0 && Number.isFinite(peak)) {
    return Math.min(clamped, Math.max(0.15, maxPeak / peak));
  }
  return clamped;
}

/** Clamps a per-sound level to 0..1 (non-finite falls back to 1). */
export const clampLevel = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1);

/** Parses stored per-sound levels (`JSON.stringify({ id: 0..1 })`), keeping only known sound ids. */
export function readLevels(text: string | null): Record<string, number> {
  if (!text) return {};
  try {
    const raw = JSON.parse(text) as unknown;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out: Record<string, number> = {};
    for (const [id, v] of Object.entries(raw)) {
      if (BY_ID.has(id) && typeof v === "number" && Number.isFinite(v)) out[id] = clampLevel(v);
    }
    return out;
  } catch {
    return {};
  }
}

/** Updates a nature layer in the active mix when its slider moves: > 0 adds it alongside what plays, 0 removes it. */
export function setLayerInMix(
  mix: readonly string[],
  playing: boolean,
  id: string,
  level: number,
): { mix: string[]; playing: boolean } {
  const active = playing ? mix : [];
  if (clampLevel(level) > 0) {
    return { mix: active.includes(id) ? [...active] : [...active, id], playing: true };
  }
  const rest = active.filter((x) => x !== id);
  return { mix: rest, playing: rest.length > 0 };
}

/** Toggles a featured song from the Sounds panel while keeping any active nature layers playing beside it. */
export function pickSongWithLayers(
  mix: readonly string[],
  playing: boolean,
  songId: string,
  layerIds: readonly string[],
): { mix: string[]; playing: boolean } {
  const active = playing ? mix : [];
  const layers = active.filter((id) => layerIds.includes(id));
  const wasOn = active.includes(songId);
  const next = wasOn ? layers : [songId, ...layers];
  return { mix: next, playing: next.length > 0 };
}

/** One channel of a recording as an endless loop: its last `fade` samples are laid over its first ones, one going out as
 *  the other comes in (equal power, so it doesn't dip), and `trim` samples of silence an mp3 adds are cut at each end. */
export function loopChannel(x: Float32Array, fade: number, trim = 0): Float32Array {
  const body = x.subarray(trim, x.length - trim);
  const f = Math.min(fade, Math.floor(body.length / 2));
  const out = body.slice(0, body.length - f);
  for (let i = 0; i < f; i++) {
    const a = ((i + 0.5) / f) * (Math.PI / 2);
    out[i] = body[i] * Math.sin(a) + body[body.length - f + i] * Math.cos(a);
  }
  return out;
}
