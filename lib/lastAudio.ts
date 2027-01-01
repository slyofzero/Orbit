// What was heard last and how far it got, so the play button carries on from there after a reload (localStorage). With
// `closed` the user shut the player: it stays away, also after a reload, until something plays again.

import { liveStore } from "@/lib/liveStore";

const KEY = "orbit.audio.last";

export type LastAudio = (
  | { source: "ambient"; soundId?: string; positionSec?: number }
  | { source: "local"; trackId: string; playlistId: string | null; positionSec: number }
) & { closed?: true };

const seconds = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v * 10) / 10) : undefined;

export function readLastAudio(): LastAudio | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Record<string, unknown> | null;
    const positionSec = seconds(raw?.positionSec);
    const closed = raw?.closed === true ? { closed: true as const } : {};
    if (raw?.source === "ambient") {
      return {
        source: "ambient",
        ...(typeof raw.soundId === "string" ? { soundId: raw.soundId } : {}),
        ...(positionSec !== undefined ? { positionSec } : {}),
        ...closed,
      };
    }
    if (raw?.source === "local" && typeof raw.trackId === "string") {
      return {
        source: "local",
        trackId: raw.trackId,
        playlistId: typeof raw.playlistId === "string" ? raw.playlistId : null,
        positionSec: positionSec ?? 0,
        ...closed,
      };
    }
  } catch {
    // no storage here, or not ours
  }
  return null;
}

const waitingIn = (last: LastAudio | null) =>
  last?.source === "ambient" && !last.closed ? (last.soundId ?? null) : null;
const waiting = liveStore<{ soundId: string | null }>({ soundId: waitingIn(readLastAudio()) }, { soundId: null });
/** The sound of Orbit's own that the player shows while nothing plays; null once the player was closed. */
export const useWaitingSound = () => waiting.use().soundId;

export function saveLastAudio(last: LastAudio) {
  waiting.put({ soundId: waitingIn(last) });
  try {
    const positionSec = seconds(last.positionSec);
    localStorage.setItem(KEY, JSON.stringify({ ...last, ...(positionSec !== undefined ? { positionSec } : {}) }));
  } catch {
    // no storage here, or it is full
  }
}

/** The player was closed. The play button still carries on with this one. */
export function closeLastAudio() {
  const last = readLastAudio();
  if (last) saveLastAudio({ ...last, closed: true });
}
