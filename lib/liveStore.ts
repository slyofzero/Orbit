"use client";
// A small value outside React that screens can follow: only the components that call `use` redraw when it changes.

import { useSyncExternalStore } from "react";

export function liveStore<T extends object>(initial: T, server: T = initial) {
  let state = initial;
  const listeners = new Set<() => void>();
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  };
  const get = () => state;
  return {
    get,
    /** Changes some fields. Nothing redraws when they already had these values. */
    put(patch: Partial<T>) {
      if ((Object.keys(patch) as (keyof T)[]).every((k) => Object.is(patch[k], state[k]))) return;
      state = { ...state, ...patch };
      for (const l of listeners) l();
    },
    use: () => useSyncExternalStore(subscribe, get, () => server),
  };
}
