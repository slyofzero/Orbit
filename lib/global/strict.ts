"use client";
// Strict practice (components/practice/StrictMode.tsx) takes the whole window: while it is on, AppFrame hides the rail
// and Settings, and a routine reminder doesn't offer a way out while it runs.

import { useLayoutEffect } from "react";
import { atom, useAtomValue, useSetAtom } from "jotai";

/** off · held = its start screen shows · paused = its pause screen shows · running = questions on screen, in full screen */
export type StrictState = "off" | "held" | "paused" | "running";
const strictAtom = atom<StrictState>("off");

export const useStrictState = () => useAtomValue(strictAtom);

/** Says what the calling screen is doing; "off" again when it is left. */
export function useStrictWindow(state: StrictState) {
  const set = useSetAtom(strictAtom);
  useLayoutEffect(() => set(state), [set, state]);
  useLayoutEffect(() => () => set("off"), [set]);
}

const reviewAtom = atom(false);
export const useInReview = () => useAtomValue(reviewAtom);

/** Marks a practice screen as read-only review mode so Focus timer stays enabled and idle hints can fire. */
export function useReviewWindow(active: boolean) {
  const set = useSetAtom(reviewAtom);
  useLayoutEffect(() => set(active), [set, active]);
  useLayoutEffect(() => () => set(false), [set]);
}

export type PracticeWindowMode = "none" | "practice" | "review";
const practiceModeAtom = atom<PracticeWindowMode>("none");
export const usePracticeWindowMode = () => useAtomValue(practiceModeAtom);

/** Tells FocusFloat whether a loaded sitting is active practice or read-only review (prevents pausing while loading). */
export function usePracticeWindow(mode: PracticeWindowMode) {
  const set = useSetAtom(practiceModeAtom);
  useLayoutEffect(() => set(mode), [set, mode]);
  useLayoutEffect(() => () => set("none"), [set]);
}
