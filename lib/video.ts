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

/** Caption sizes, as YouTube's player numbers them (-1 smallest, 0 its normal size, 3 largest). */
export const CAPTION_SIZES = [
  { size: -1, label: "Small" },
  { size: 0, label: "Normal" },
  { size: 1, label: "Large" },
  { size: 2, label: "Larger" },
  { size: 3, label: "Largest" },
] as const;

/** One caption size up (dir 1) or down (-1); stays put at either end. */
export const stepCaption = (size: number, dir: 1 | -1) => Math.min(3, Math.max(-1, Math.round(size) + dir));

/** "Captions: Large". */
export const captionLabel = (size: number) =>
  `Captions: ${CAPTION_SIZES.find((c) => c.size === size)?.label ?? "Normal"}`;

/** What a new video starts with, from the settings `video_speed`, `video_caption_size` and `video_captions`
 *  (Planner → Study style). Anything missing or odd reads as normal speed, normal size, captions off. */
export function videoDefaults(s: { video_speed?: string; video_caption_size?: string; video_captions?: string } = {}): {
  rate: number;
  captionSize: number;
  captions: boolean;
} {
  const rate = Number(s.video_speed);
  const size = Number(s.video_caption_size);
  return {
    rate: RATES.includes(rate) ? rate : 1,
    captionSize: Number.isInteger(size) && size >= -1 && size <= 3 ? size : 0,
    captions: s.video_captions === "on",
  };
}
