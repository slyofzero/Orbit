// The ambient sounds: the library (Settings → Sounds), what is chosen and what a click does. Pure; lib/ambient.ts plays
// them. The files are public/sounds/<id>.mp3, made by scripts/sounds/build.py. docs/COMPONENTS.md §Ambient sounds.
// Only recordings that may be used freely belong here, each with its credit and where it came from.

export type SoundGroup = "recorded" | "space" | "nature" | "noise";
export type Sound = {
  id: string;
  name: string;
  about: string;
  group: SoundGroup;
  /** a real recording: who made it and the page it is from. Left out = made for Orbit (scripts/sounds/build.py) */
  source?: { credit: string; url: string };
};

export const SOUND_GROUPS: { id: SoundGroup; title: string; about: string }[] = [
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

export const SOUNDS: readonly Sound[] = [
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

/** The slider's 0 to 100 as loudness: ears hear in steps of times, not of plus, so the low end gets finer. */
export const volumeGain = (percent: number) => (Math.min(100, Math.max(0, percent)) / 100) ** 2 * 1.6;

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
