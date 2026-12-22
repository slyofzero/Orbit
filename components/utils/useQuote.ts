"use client";
// The quote on show, shared by every page with a quote banner (components/app/PageQuote.tsx). Kept outside React
// because a page is mounted again when its tab changes (app/(app)/template.tsx): the quote then stays the same.
// A new one comes on going to another page, every half hour, or when asked for.

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { QUOTES, nextQuote, type QuoteTurn } from "@/lib/quotes";

const ROTATE_MS = 30 * 60 * 1000; // v1's half hour

let turn: QuoteTurn | null = null; // null until the browser picks one, so the server's page and the first render agree
let shownAt = 0;
let shownOn: string | null = null; // the page it was picked on
const listeners = new Set<() => void>();

function next() {
  turn = nextQuote(turn, QUOTES.length);
  shownAt = Date.now();
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export function useQuote(): { quote: string | null; next: () => void } {
  const path = usePathname();
  const now = useSyncExternalStore(
    subscribe,
    () => turn,
    () => null,
  );
  useEffect(() => {
    if (shownOn !== path) {
      shownOn = path;
      next();
    }
    const t = setInterval(() => {
      if (!document.hidden && Date.now() - shownAt > ROTATE_MS) next();
    }, 60_000);
    return () => clearInterval(t);
  }, [path]);
  return { quote: now && QUOTES[now.order[now.pos]], next };
}
