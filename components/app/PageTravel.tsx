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

/** Puts a lifeless copy of the page where it stood, just behind the new one. */
function showPicture(copy: HTMLElement, rect: DOMRect) {
  removePicture();
  for (const element of [copy, ...copy.querySelectorAll("[id],[name]")]) {
    element.removeAttribute("id");
    element.removeAttribute("name");
  }
  copy.className = "";
  copy.removeAttribute("style");
  const moving = document.createElement("div");
  moving.style.cssText = `position:absolute;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;will-change:transform,opacity`;
  moving.appendChild(copy);
  picture = document.createElement("div");
  picture.className = "pointer-events-none fixed inset-0 z-10 overflow-hidden";
  picture.setAttribute("aria-hidden", "true");
  picture.setAttribute("inert", "");
  picture.appendChild(moving);
  // behind the page layer, so the bottom menu stays in front of it
  (document.getElementById("leaving-page") ?? document.body).appendChild(picture);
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
        const layer = page.parentElement;
        if (layer) layer.style.overflow = "clip";
        stage.startTravel(page, null, from, place, () => {
          removePicture();
          if (layer) layer.style.overflow = "";
        });
      } else removePicture();
    }
    return () => {
      if (place === null || strictRef.current) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const rect = page.getBoundingClientRect();
      const copy = page.cloneNode(true) as HTMLElement;
      queueMicrotask(() => {
        if (page.isConnected || !last || last.path === path || last.place === null) return;
        showPicture(copy, rect);
      });
    };
  }, [path, place, travels]);

  return (
    <div ref={pageRef} className={travels ? "rt-page-travel" : "rt-page-fade"}>
      {children}
    </div>
  );
}
