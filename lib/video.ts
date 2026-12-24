// Videos played inside Orbit (components/ui/VideoClip.tsx): which links are YouTube videos, and where the part to
// watch sits on the clip bar under the player. Pure: no DOM, no player.

/** The YouTube video id of an address (watch, youtu.be, embed, shorts, live, nocookie), or null if it isn't one.
 *  Searches, channels and playlists without a video are null: they still open as plain links. */
export function youtubeId(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  const ok = (id: string | null | undefined) => (id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null);
  if (host === "youtu.be") return ok(u.pathname.split("/")[1]);
  if (host !== "youtube.com" && host !== "youtube-nocookie.com") return null;
  if (u.pathname === "/watch") return ok(u.searchParams.get("v"));
  const m = /^\/(embed|shorts|live|v)\/([^/?#]+)/.exec(u.pathname);
  return m ? ok(m[2]) : null;
}

/** The clip bar as fractions of the whole video (0 to 1): where the part to watch starts and ends, and how far into
 *  it the player is (`played`, from `start` up to the playhead, never past `end`). `at` is the playhead itself.
 *  No `from` means the start of the video, no `to` its end. Null while the length isn't known yet. */
export function clipBar(
  time: number,
  from: number | null | undefined,
  to: number | null | undefined,
  duration: number,
): { start: number; end: number; played: number; at: number } | null {
  if (!(duration > 0)) return null;
  const f = (s: number) => Math.min(1, Math.max(0, s / duration));
  const start = f(from ?? 0);
  const end = Math.max(start, f(to ?? duration));
  const at = f(time);
  return { start, end, played: Math.min(end, Math.max(start, at)), at };
}

/** True when the playhead just crossed the end of the part to watch (it was before `to` and now is at or past it).
 *  A jump that starts past `to` doesn't count, so the student can watch on after the part if they want to. */
export function crossedEnd(prev: number, now: number, to: number | null | undefined): boolean {
  return to != null && prev < to && now >= to && now - prev < 5;
}

/** Whether a video really plays at another speed than its player reports: `moved` seconds of video went by in
 * `wallMs` of clock time. Needs at least 1.5 s of clock to judge; off means more than 20% away. (Firefox can reset the
 * video to 1× as it starts while YouTube's player still says 1.75×.) */
export function rateIsOff(moved: number, wallMs: number, reported: number): boolean {
  if (wallMs < 1500 || reported <= 0 || moved < 0) return false;
  const real = moved / (wallMs / 1000);
  return Math.abs(real - reported) / reported > 0.2;
}

/** The speeds the player offers when YouTube doesn't list its own. */
export const RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/** The next speed up (dir 1) or down (-1) from `current`; stays put at either end. */
export function stepRate(rates: readonly number[], current: number, dir: 1 | -1): number {
  const list = [...(rates.length ? rates : RATES)].sort((a, b) => a - b);
  if (dir > 0) return list.find((r) => r > current + 1e-9) ?? list[list.length - 1];
  return [...list].reverse().find((r) => r < current - 1e-9) ?? list[0];
}

/** 1 → "Normal", 1.5 → "1.5×". */
export const rateLabel = (r: number) => (r === 1 ? "Normal" : `${r}×`);

/** A player time: 75.9 → "1:15", 3725 → "1:02:05". Negative or missing reads 0:00. */
export function playerTime(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** Whether a time is inside the part to watch (no `from` = the start, no `to` = the end). */
export const inPart = (t: number, from: number | null | undefined, to: number | null | undefined) =>
  t >= (from ?? 0) && (to == null || t <= to);

/** Caption sizes as percentages, the way YouTube's own menu shows them; `size` is the number its player takes
 *  (-2 = 50%, 0 = 100%, 2 = 200%). */
export const CAPTION_SIZES = [
  { size: -2, label: "50%" },
  { size: -1, label: "75%" },
  { size: 0, label: "100%" },
  { size: 1, label: "150%" },
  { size: 2, label: "200%" },
] as const;
const CAPTION_MIN = -2;
const CAPTION_MAX = 2;

/** One caption size up (dir 1) or down (-1); stays put at either end. */
export const stepCaption = (size: number, dir: 1 | -1) =>
  Math.min(CAPTION_MAX, Math.max(CAPTION_MIN, Math.round(size) + dir));

/** "Captions: 150%". */
export const captionLabel = (size: number) =>
  `Captions: ${CAPTION_SIZES.find((c) => c.size === size)?.label ?? "100%"}`;

/** The speed slider (Settings → Videos, Study style, the player's menu): 0.25× to 2× in steps of 0.25. */
export const SPEED = { min: 0.25, max: 2, step: 0.25 } as const;

/** What a new video starts with, from the settings `video_speed`, `video_caption_size`, `video_captions` and
 *  `video_fullscreen` (Settings → Videos, Planner → Study style). Anything missing or odd reads as normal speed,
 *  100% captions, captions off, no fullscreen. A size saved before sizes were percentages (3, "largest") reads 200%. */
export function videoDefaults(
  s: { video_speed?: string; video_caption_size?: string; video_captions?: string; video_fullscreen?: string } = {},
): { rate: number; captionSize: number; captions: boolean; fullscreen: boolean } {
  const rate = Number(s.video_speed);
  const size = Number(s.video_caption_size);
  return {
    rate: RATES.includes(rate) ? rate : 1,
    captionSize: Number.isInteger(size) && size >= CAPTION_MIN && size <= 3 ? Math.min(CAPTION_MAX, size) : 0,
    captions: s.video_captions === "on",
    fullscreen: s.video_fullscreen === "on",
  };
}

// ---- parts: one video, several stretches to watch (a routine step's video, lib/routineFile.ts RoutineLink)

/** A stretch of a video to watch. `to` null = up to the end. Optional parts show in pink, the rest in yellow. */
export interface VideoPart {
  from: number;
  to: number | null;
  optional: boolean;
  note: string | null;
}

/** Where a part ends: its `to`, or the video's end (Infinity while the length isn't known). */
export const partEnd = (p: VideoPart, duration = Infinity) => p.to ?? (duration > 0 ? duration : Infinity);

/** The index of the part the playhead is in, or -1. Parts are in order of `from`; when two overlap, the later. */
export function partAt(parts: readonly VideoPart[], t: number, duration = Infinity): number {
  for (let i = parts.length - 1; i >= 0; i--) if (t >= parts[i].from && t < partEnd(parts[i], duration)) return i;
  return -1;
}

/** The index of the part whose end the playhead just crossed (it was before the end and now is at or past it, in
 *  one small step, not a jump), or -1. */
export function crossedPart(parts: readonly VideoPart[], prev: number, now: number): number {
  return parts.findIndex((p) => crossedEnd(prev, now, p.to));
}

/** The part after the playhead (the first that starts later), of a kind: "main" skips optional parts,
 *  "optional" takes only them, "any" either. -1 if there is none. */
export function nextPart(parts: readonly VideoPart[], t: number, kind: "main" | "optional" | "any" = "any"): number {
  return parts.findIndex(
    (p) => p.from > t + 0.5 && (kind === "any" || (kind === "optional" ? p.optional : !p.optional)),
  );
}

/** The part before: inside a part, the one before it; between parts, the last one that started earlier. -1 if none. */
export function prevPart(parts: readonly VideoPart[], t: number, duration = Infinity): number {
  const at = partAt(parts, t, duration);
  if (at >= 0) return at - 1;
  for (let i = parts.length - 1; i >= 0; i--) if (parts[i].from < t) return i;
  return -1;
}

/** What to offer once part `i` is over (-1 = none). `now`: the part the video plays straight on into, when one starts
 *  right there. `main`: the next main part to skip to, none when `now` is a main part (skipping would miss it).
 *  `optional`: an optional part worth offering (before that main part, or after the last one). `prev`: the part
 *  before `i`. */
export function afterPart(
  parts: readonly VideoPart[],
  i: number,
  duration = Infinity,
): { now: number; main: number; optional: number; prev: number } {
  const end = parts[i] ? partEnd(parts[i], duration) : 0;
  const now = partAt(parts, end + 0.5, duration);
  if (now >= 0 && !parts[now].optional) return { now, main: -1, optional: -1, prev: i - 1 };
  const main = nextPart(parts, end, "main");
  const opt = nextPart(parts, end, "optional");
  return { now, main, optional: opt >= 0 && (main < 0 || parts[opt].from < parts[main].from) ? opt : -1, prev: i - 1 };
}

/** Where the video opens: the first part (optional or not, whichever comes first); 0 with no parts. */
export const firstFrom = (parts: readonly VideoPart[]) => (parts.length ? Math.min(...parts.map((p) => p.from)) : 0);

/** A part as words: "Part 2 · 1:48 to 6:13", "Optional part · 11:33 to 13:45". `n` is its number among its kind. */
export function partLabel(p: VideoPart, n: number, of: number): string {
  const kind = p.optional ? (of > 1 ? `Optional part ${n}` : "Optional part") : of > 1 ? `Part ${n}` : "The part";
  return `${kind} · ${playerTime(p.from)} to ${p.to != null ? playerTime(p.to) : "the end"}`;
}

/** Part i's number among the parts of its kind (main or optional), from 1, and how many of that kind there are. */
export function partNumber(parts: readonly VideoPart[], i: number): { n: number; of: number } {
  const same = parts.filter((p) => p.optional === parts[i]?.optional);
  return { n: same.indexOf(parts[i]) + 1, of: same.length };
}
