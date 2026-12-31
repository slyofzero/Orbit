"use client";
// Quiet for videos and mock tests: while anything on the page hushes, the players of this tab (Orbit's own sounds in
// lib/ambient.ts, uploaded music in lib/localLibrary.ts) fall silent. They come back by themselves afterwards.

import { useEffect } from "react";

const hushers = new Set<object>();
const listeners = new Set<(hushed: boolean) => void>();

export const isHushed = () => hushers.size > 0;

/** Calls `f` when it gets quiet and when the quiet ends. */
export const onHushChange = (f: (hushed: boolean) => void) => void listeners.add(f);

/** Asks for quiet; call what it returns to end it. */
export function hush(): () => void {
  const me = {};
  const change = (f: () => void) => {
    const before = isHushed();
    f();
    if (isHushed() !== before) for (const l of listeners) l(!before);
  };
  change(() => hushers.add(me));
  return () => change(() => hushers.delete(me));
}

/** While `on`, the music is quiet. */
export function useHush(on: boolean) {
  useEffect(() => (on ? hush() : undefined), [on]);
}
