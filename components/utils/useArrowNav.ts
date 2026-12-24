"use client";
// ← / → move to the previous / next question on a one-question-at-a-time screen, like its Previous / Next buttons,
// on the live mock exam screen (components/exam/ExamScreen.tsx: Back / Next, nothing saved),
// or to the previous / next day on the Planner's week strip (components/planner/WeekStrip.tsx).
// Ignored while typing (a field, the code editor, anything editable), on controls that use arrows themselves
// (sliders, lists, menus, grids), with a modifier held, and while a dialog is open (e.g. Edit question).
// Choices (tabs, segmented switches, radio buttons) do NOT keep the arrows: after a click on one, ← / → still move
// the page (owner's rule, 14 Dec 2026: arrows switching the option trapped the user). Native radios move their own
// selection on arrows, so they call `freeArrows` to stop that and still let this hook run.

import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from "react";

const OWNS_ARROWS =
  'input:not([type="radio"]):not([type="checkbox"]), textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"], [role="slider"], [role="listbox"], [role="menu"], [role="grid"]';

const freed = new WeakSet<Event>();

/** On a native radio's keydown: arrows don't change the choice (the browser's default), but still reach the page. */
export function freeArrows(e: ReactKeyboardEvent) {
  if (!e.key.startsWith("Arrow")) return;
  e.preventDefault();
  freed.add(e.nativeEvent);
}

/** `prev` / `next` run on ← / →; pass undefined when there is nowhere to go. */
export function useArrowNav(prev: (() => void) | undefined, next: (() => void) | undefined) {
  const ref = useRef({ prev, next });
  ref.current = { prev, next };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if ((e.defaultPrevented && !freed.has(e)) || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return;
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest(OWNS_ARROWS)) return;
      if (document.querySelector('dialog[open], [role="dialog"], [aria-modal="true"]')) return;
      const go = e.key === "ArrowLeft" ? ref.current.prev : ref.current.next;
      if (!go) return;
      e.preventDefault();
      go();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
}
