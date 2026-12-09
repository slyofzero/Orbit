"use client";
// Decides what the CosmicCanvas plays in the app (it sits in the Backdrop beside it). One event turns up on its
// own within the first minute, then one 10 to 15 minutes after the last ended, in a shuffled order
// (lib/cosmicSchedule.ts). The "cosmic event" button and the buddy queue more with `useCosmicRequest()`; they
// play one after another, at most 3 playing or waiting. None turns up on its own during a mock test or while
// the tab is hidden. Renders nothing.

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useAtom } from "jotai";
import { APP_EVENT_IDS } from "@/components/background/cosmos/events";
import { ANY_EVENT, draw, FIRST_WAIT, NEXT_WAIT, waitMs } from "@/lib/cosmicSchedule";
import { cosmicAtom, cosmicQueueAtom, useCosmicRequest } from "@/lib/global";

/** How often a held-back event looks again (tab hidden, mock test running), in ms. */
const RETRY_MS = 30_000;

export function CosmicDirector() {
  const [playback, setPlayback] = useAtom(cosmicAtom);
  const [queue, setQueue] = useAtom(cosmicQueueAtom);
  const request = useCosmicRequest();
  const path = usePathname();
  const pathRef = useRef(path);
  pathRef.current = path;
  const bag = useRef<string[]>([]);
  const last = useRef<string | null>(null);
  const started = useRef(false); // has any event played yet (the first wait is the short one)
  const busy = playback.id !== null;

  // the next one waiting starts as soon as the screen is free
  useEffect(() => {
    if (busy || !queue.length) return;
    const [ask, ...rest] = queue;
    let id = ask;
    if (ask === ANY_EVENT || !APP_EVENT_IDS.includes(ask)) {
      const d = draw(bag.current, APP_EVENT_IDS, Math.random, last.current);
      bag.current = d.bag;
      id = d.id;
    }
    last.current = id;
    started.current = true;
    setQueue(rest);
    setPlayback((p) => ({ ...p, id, run: p.run + 1, speed: 1, paused: false, loop: false, seek: null }));
  }, [busy, queue, setQueue, setPlayback]);

  // on its own: the wait starts again whenever the screen goes quiet
  useEffect(() => {
    if (busy || queue.length) return;
    let timer = setTimeout(
      function due() {
        const exam = pathRef.current === "/exam" || pathRef.current.startsWith("/exam/");
        if (document.hidden || exam) timer = setTimeout(due, RETRY_MS);
        else request(ANY_EVENT);
      },
      waitMs(Math.random, started.current ? NEXT_WAIT : FIRST_WAIT),
    );
    return () => clearTimeout(timer);
  }, [busy, queue.length, request]);

  // the buddy asks for one by name when it gets dizzy (components/companion/Companion.tsx)
  useEffect(() => {
    const now = (e: Event) => request(String((e as CustomEvent).detail ?? ANY_EVENT));
    window.addEventListener("gate-cosmos-now", now);
    return () => window.removeEventListener("gate-cosmos-now", now);
  }, [request]);

  return null;
}
