"use client";
// Times each question of a sitting (docs/STATS.md §2): the question on screen is the one whose clock runs, from the
// moment it is shown until it is answered or left. Being idle, another tab or another window never pauses it. Every
// question keeps its own clock for the whole sitting, so coming back to it adds to the time. Practice stops a question's
// clock the moment it is answered (`freeze`) and starts a fresh one when a skipped question is opened again (`restart`).
// The clock itself is lib/activeClock.ts.

import { useCallback, useEffect, useRef } from "react";
import { ActiveClock } from "@/lib/activeClock";

export interface SittingClock {
  /** ms so far on that question */
  timeOf: (id: string) => number;
  /** stops the question's clock for good (it was answered); nothing more counts until `restart` */
  freeze: (id: string) => void;
  /** a new attempt (a skipped question opened again): the time starts from 0 and runs while the question is on screen */
  restart: (id: string) => void;
}

/** `currentId` = the question on screen (null = none, nothing runs). */
export function useSittingClock(currentId: string | null): SittingClock {
  const clocks = useRef(new Map<string, ActiveClock>());
  const frozen = useRef(new Set<string>());
  const current = useRef(currentId);
  current.current = currentId;
  const clockOf = useCallback((id: string) => {
    let c = clocks.current.get(id);
    if (!c) clocks.current.set(id, (c = new ActiveClock()));
    return c;
  }, []);

  useEffect(() => {
    if (!currentId) return;
    if (!frozen.current.has(currentId)) clockOf(currentId).start(Date.now());
    // look the clock up again: `restart` swaps in a new one
    return () => clockOf(currentId).stop(Date.now());
  }, [currentId, clockOf]);

  const timeOf = useCallback((id: string) => clockOf(id).elapsed(Date.now()), [clockOf]);
  const freeze = useCallback(
    (id: string) => {
      clockOf(id).stop(Date.now());
      frozen.current.add(id);
    },
    [clockOf],
  );
  const restart = useCallback((id: string) => {
    frozen.current.delete(id);
    const c = new ActiveClock();
    clocks.current.set(id, c);
    if (current.current === id) c.start(Date.now());
  }, []);
  return { timeOf, freeze, restart };
}
