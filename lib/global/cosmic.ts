"use client";
// What the CosmicCanvas plays (components/background/cosmos/CosmicCanvas.tsx). Anything can start an event
// with `play(id)`; /dev/animations also pauses, scrubs, slows down and loops it.

import { useCallback } from "react";
import { atom, useAtom, useAtomValue } from "jotai";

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
