"use client";
// What the CosmicCanvas plays (components/background/cosmos/CosmicCanvas.tsx). Anything can start an event
// with `play(id)`; /dev/animations also pauses, scrubs, slows down and loops it.

import { useCallback, useEffect, useRef } from "react";
import { atom, useAtom, useAtomValue, useSetAtom } from "jotai";
import { ANY_EVENT, enqueue } from "@/lib/cosmicSchedule";

export type CosmicPlayback = {
  /** the event playing (an id from components/background/cosmos/events), or null */
  id: string | null;
  /** goes up on every play, so playing the same event again restarts it (and seeds it afresh) */
  run: number;
  speed: number;
  paused: boolean;
  loop: boolean;
  /** jump to this progress (0..1); `n` goes up on every jump */
  seek: { t: number; n: number } | null;
};

export const cosmicAtom = atom<CosmicPlayback>({ id: null, run: 0, speed: 1, paused: false, loop: false, seek: null });

/** Events waiting to play in the app, oldest first: ids, or ANY_EVENT for the next in the shuffle.
 *  The CosmicDirector plays them one after another (lib/cosmicSchedule.ts). */
export const cosmicQueueAtom = atom<string[]>([]);

const requestAtom = atom(null, (get, set, request: string) => {
  const next = enqueue(get(cosmicQueueAtom), get(cosmicAtom).id !== null, request);
  if (next) set(cosmicQueueAtom, next);
});

/** Asks for a cosmic event in the app (the "cosmic event" button): the next in the shuffle, or `id`. It waits
 *  its turn behind the one playing; asks beyond COSMIC_MAX playing or waiting are dropped. */
export function useCosmicRequest() {
  const request = useSetAtom(requestAtom);
  return useCallback((id: string = ANY_EVENT) => request(id), [request]);
}

/** Progress of the event playing (0..1), updated a few times a second by the canvas. */
export const cosmicProgressAtom = atom(0);

export function useCosmic() {
  const [playback, set] = useAtom(cosmicAtom);
  const progress = useAtomValue(cosmicProgressAtom);
  const play = useCallback(
    (id: string) => set((p) => ({ ...p, id, run: p.run + 1, paused: false, seek: null })),
    [set],
  );
  const stop = useCallback(() => set((p) => ({ ...p, id: null, paused: false })), [set]);
  const update = useCallback(
    (patch: Partial<Pick<CosmicPlayback, "speed" | "paused" | "loop">>) => set((p) => ({ ...p, ...patch })),
    [set],
  );
  const seek = useCallback(
    (t: number) => set((p) => ({ ...p, paused: true, seek: { t, n: (p.seek?.n ?? 0) + 1 } })),
    [set],
  );
  return { playback, progress, play, stop, update, seek };
}

/** A moment of a cosmic event that playback just passed (see `moments` in components/background/cosmos/types.ts),
 *  or "start" / "end" of a play. */
export type CosmicMomentSignal = {
  /** the event's id, e.g. "saturn" */
  event: string;
  /** the moment's id, e.g. "rings-gone", or "start" / "end" */
  moment: string;
  /** what just happened, in a few words */
  about: string;
  /** which play it belongs to (`CosmicPlayback.run`) */
  run: number;
};

type MomentListener = (m: CosmicMomentSignal) => void;
const momentListeners = new Set<MomentListener>();

/** Sends a moment to everything listening. Only the CosmicCanvas calls this. */
export function emitCosmicMoment(m: CosmicMomentSignal) {
  for (const l of momentListeners) l(m);
}

/** Listens for cosmic moments outside React; returns the function that stops listening. */
export function onCosmicMoment(listener: MomentListener): () => void {
  momentListeners.add(listener);
  return () => void momentListeners.delete(listener);
}

/** Calls `listener` whenever a cosmic event passes one of its moments, e.g.
 *  `useCosmicMoment((m) => m.moment === "rings-gone" && wobble())`. Pass `event` to hear only that event.
 *  The listener may change on every render; it is not re-subscribed. */
export function useCosmicMoment(listener: MomentListener, event?: string) {
  const latest = useRef(listener);
  latest.current = listener;
  useEffect(() => onCosmicMoment((m) => (event === undefined || m.event === event) && latest.current(m)), [event]);
}
