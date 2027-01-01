"use client";
// Every page change: the old page leaves as a picture of itself while the new one arrives, both on the rooftop
// stage's clock (lib/rooftopStage.ts), so they move with the scene behind them. A change of the query string on the
// same path, and the first page after a load, only fade in.

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useStrictState } from "@/lib/global";
import { placeOf, type Place } from "@/lib/rooftopPlaces";
import { stage } from "@/lib/rooftopStage";

/** The page on screen now, to know where the next one comes from. */
let last: { path: string; place: Place | null } | null = null;
let picture: HTMLDivElement | null = null;

function removePicture() {
  picture?.remove();
  picture = null;
}

/** What a plain copy of a page forgets: how far its lists are scrolled and how far its animations have run. */
export function rememberState(page: HTMLElement): (copy: HTMLElement) => void {
  const scrolled: [number, number, number][] = [];
  const nodes = [...page.querySelectorAll("*")];
  const indexOf = new Map<Element | null, number>(nodes.map((node, index) => [node, index]));
  nodes.forEach((node, index) => {
    if (node.scrollLeft || node.scrollTop) scrolled.push([index, node.scrollLeft, node.scrollTop]);
  });
  const nameOf = (animation: Animation, index: number | undefined) => {
    const effect = animation.effect as KeyframeEffect | null;
    return `${index} ${effect?.pseudoElement ?? ""} ${(animation as CSSAnimation).animationName}`;
  };
  const targetOf = (animation: Animation) => (animation.effect as KeyframeEffect | null)?.target ?? null;
  const times = new Map(
    page
      .getAnimations({ subtree: true })
      .map((animation) => [nameOf(animation, indexOf.get(targetOf(animation))), animation.currentTime]),
  );
  return (copy) => {
    const copies = [...copy.querySelectorAll("*")];
    for (const [index, left, top] of scrolled) copies[index]?.scrollTo({ left, top, behavior: "instant" });
    const copyIndex = new Map<Element | null, number>(copies.map((node, index) => [node, index]));
    for (const animation of copy.getAnimations({ subtree: true })) {
      const time = times.get(nameOf(animation, copyIndex.get(targetOf(animation))));
      // one that had already ended (a card popping in) must not play again
      if (time != null) animation.currentTime = time;
      else animation.cancel();
    }
  };
}

/** While a page moves, its `fixed` and `absolute` parts are placed against the page instead of the window (a transform
 *  does that). So the page becomes a box that starts at the window's top and is at least as high as the window: then they
 *  stand where they will stand once it has arrived. Returns what undoes it. */
function fillWindow(page: HTMLElement): () => void {
  const layer = page.parentElement;
  if (!layer) return () => undefined;
  const { paddingTop, paddingBottom } = getComputedStyle(layer);
  // no scrollbars while it moves
  Object.assign(layer.style, { overflow: "clip", minHeight: "100dvh" });
  Object.assign(page.style, {
    minHeight: "100dvh",
    marginTop: `-${paddingTop}`,
    paddingTop,
    marginBottom: `-${paddingBottom}`,
    paddingBottom,
  });
  return () => {
    Object.assign(layer.style, { overflow: "", minHeight: "" });
    Object.assign(page.style, { minHeight: "", marginTop: "", paddingTop: "", marginBottom: "", paddingBottom: "" });
  };
}

/** Puts a lifeless copy of the page where it stood, just behind the new one. */
function showPicture(
  copy: HTMLElement,
  rect: DOMRect,
  view: { width: number; scrolled: number },
  restore: (copy: HTMLElement) => void,
) {
  removePicture();
  for (const element of [copy, ...copy.querySelectorAll("[id],[name]")]) {
    element.removeAttribute("id");
    element.removeAttribute("name");
  }
  copy.className = "";
  // a page left while it was still coming in is still the box fillWindow made of it
  const { minHeight, paddingTop, paddingBottom } = copy.style;
  copy.style.cssText = `width:${rect.width}px;margin:${rect.top + view.scrolled}px 0 0 ${rect.left}px`;
  if (minHeight) Object.assign(copy.style, { position: "relative", minHeight, paddingTop, paddingBottom });
  const moving = document.createElement("div");
  // as big as the window was (the next page may bring a scrollbar), so the page's `fixed` parts stay where they were
  moving.style.cssText = `position:absolute;inset:0 auto 0 0;width:${view.width}px;will-change:transform,opacity`;
  // stands for the scrolled document, for the page's `absolute` parts
  const sheet = document.createElement("div");
  sheet.style.cssText = `position:absolute;left:0;top:${-view.scrolled}px;width:100%;min-height:100%`;
  sheet.appendChild(copy);
  moving.appendChild(sheet);
  picture = document.createElement("div");
  picture.className = "pointer-events-none fixed inset-0 z-10 overflow-hidden";
  picture.setAttribute("aria-hidden", "true");
  picture.setAttribute("inert", "");
  picture.appendChild(moving);
  // behind the page layer, so the bottom menu stays in front of it
  (document.getElementById("leaving-page") ?? document.body).appendChild(picture);
  // a first block with a margin of its own pulls the copy along: put it back
  const pulled = rect.top - copy.getBoundingClientRect().top;
  if (pulled) copy.style.marginTop = `${rect.top + view.scrolled + pulled}px`;
  restore(copy);
  // only keep the clone if a travel move actually took ownership of it to fade/slide and remove it
  if (!stage.attachLeaving(moving)) removePicture();
}

function pageKey(pathname: string, raw: string): string {
  // Most pages keep tabs, filters, open books, and steps in the query string and update them in place:
  // keying on them would unmount the whole page and replay the fade on every click. Only key on query params
  // that represent a genuinely different screen or sitting.
  const params = new URLSearchParams(raw);
  if (pathname === "/exam") {
    return `${pathname}?mock=${params.get("mock") ?? ""}&attempt=${params.get("attempt") ?? ""}`;
  }
  if (pathname === "/practice/session" || pathname === "/practice/day") {
    params.delete("q");
    return `${pathname}?${params}`;
  }
  if (pathname === "/practice/code" || pathname === "/practice/review") {
    return `${pathname}?${params}`;
  }
  return pathname;
}

export function PageTravel({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const raw = useSearchParams().toString();
  const params = new URLSearchParams(raw);
  // keyed, because the template is not made again between two pages of one folder (/practice and /practice/mocks)
  return (
    <TravellingPage key={pageKey(pathname, raw)} path={pathname} place={placeOf(pathname, params.has("attempt"))}>
      {children}
    </TravellingPage>
  );
}

function TravellingPage({ path, place, children }: { path: string; place: Place | null; children: ReactNode }) {
  const pageRef = useRef<HTMLDivElement>(null);
  const strict = useStrictState() !== "off";
  // decided once: a later render must not swap the class, which would start the fade halfway
  const [travels] = useState(
    () => last !== null && last.path !== path && last.place !== null && place !== null && !strict,
  );
  const started = useRef(false);
  const strictRef = useRef(strict);
  strictRef.current = strict;

  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    // React runs effects twice in development: the second run must not start a move from this page to itself
    if (!started.current) {
      started.current = true;
      const from = last?.place;
      last = { path, place };
      stage.cancelTravel();
      if (travels && from && place) {
        const undo = fillWindow(page);
        stage.startTravel(page, null, from, place, () => {
          removePicture();
          undo();
        });
      } else removePicture();
    }
    return () => {
      if (place === null || strictRef.current) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const rect = page.getBoundingClientRect();
      const copy = page.cloneNode(true) as HTMLElement;
      const view = { width: document.documentElement.clientWidth, scrolled: window.scrollY };
      const restore = rememberState(page);
      queueMicrotask(() => {
        if (page.isConnected || !last || last.path === path || last.place === null) return;
        showPicture(copy, rect, view, restore);
      });
    };
  }, [path, place, travels]);

  return (
    <div ref={pageRef} className={travels ? "rt-page-travel" : "rt-page-fade"}>
      {children}
    </div>
  );
}
