// What was heard last and how far it got, so the play button carries on from there after a reload (localStorage).

const KEY = "orbit.audio.last";

export type LastAudio =
  | { source: "ambient"; soundId?: string; positionSec?: number }
  | { source: "local"; trackId: string; playlistId: string | null; positionSec: number };

const seconds = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v * 10) / 10) : undefined;

export function readLastAudio(): LastAudio | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Record<string, unknown> | null;
    const positionSec = seconds(raw?.positionSec);
    if (raw?.source === "ambient") {
      return {
        source: "ambient",
        ...(typeof raw.soundId === "string" ? { soundId: raw.soundId } : {}),
        ...(positionSec !== undefined ? { positionSec } : {}),
      };
    }
    if (raw?.source === "local" && typeof raw.trackId === "string") {
      return {
        source: "local",
        trackId: raw.trackId,
        playlistId: typeof raw.playlistId === "string" ? raw.playlistId : null,
        positionSec: positionSec ?? 0,
      };
    }
  } catch {
    // no storage here, or not ours
  }
  return null;
}

export function saveLastAudio(last: LastAudio) {
  try {
    const positionSec = seconds(last.positionSec);
    localStorage.setItem(KEY, JSON.stringify({ ...last, ...(positionSec !== undefined ? { positionSec } : {}) }));
  } catch {
    // no storage here, or it is full
  }
}

export function forgetLastAudio() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // no storage here
  }
}
