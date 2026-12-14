"use client";
// ← / → move to the previous / next question on a one-question-at-a-time screen, like its Previous / Next buttons,
// or to the previous / next day on the Planner's week strip (components/planner/WeekStrip.tsx).
// Ignored while typing (a field, the code editor, anything editable), on controls that use arrows themselves (tabs,
// radio groups, sliders, lists, menus), with a modifier held, and while a dialog is open (e.g. Edit question).

import { useEffect, useRef } from "react";

const OWNS_ARROWS =
  'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"], [role="radiogroup"], [role="radio"], [role="tablist"], [role="tab"], [role="slider"], [role="listbox"], [role="menu"], [role="grid"]';

/** `prev` / `next` run on ← / →; pass undefined when there is nowhere to go. */
export function useArrowNav(prev: (() => void) | undefined, next: (() => void) | undefined) {
  const ref = useRef({ prev, next });
  ref.current = { prev, next };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return;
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
