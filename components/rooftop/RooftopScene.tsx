"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { City } from "@/components/rooftop/City";
import { Moon } from "@/components/rooftop/Moon";
import { Sky } from "@/components/rooftop/Sky";
import { Terrace } from "@/components/rooftop/Terrace";
import type { Place } from "@/lib/rooftopPlaces";
import { stage } from "@/lib/rooftopStage";

const RESIZE_DEBOUNCE_MS = 150;

/** The drawn rooftop behind every app page, driven by lib/rooftopStage.ts. */
export function RooftopScene({
  place,
  twinkle = true,
  children,
}: {
  place: Place;
  /** off: the twinkling stars are left out (Settings → Look) */
  twinkle?: boolean;
  children?: ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const skyRef = useRef<HTMLDivElement>(null);
  const moonRef = useRef<HTMLDivElement>(null);
  const townRef = useRef<HTMLDivElement>(null);
  const terraceRef = useRef<HTMLDivElement>(null);
  const stairsRef = useRef<SVGGElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);

  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [shown, setShown] = useState(false);
  const [paused, setPaused] = useState(false);

  // Measure the viewport with ResizeObserver; redraw 150 ms after the last resize.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let timer: number | null = null;
    const readSize = () => {
      const rect = root.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      setSize((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
    };

    readSize();
    const observer = new ResizeObserver(() => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        readSize();
      }, RESIZE_DEBOUNCE_MS);
    });
    observer.observe(root);

    return () => {
      observer.disconnect();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);

  // Fade the whole scene in over 600 ms after the first measure.
  useEffect(() => {
    if (!size || shown) return;
    let raf = window.requestAnimationFrame(() => {
      raf = window.requestAnimationFrame(() => setShown(true));
    });
    return () => window.cancelAnimationFrame(raf);
  }, [size, shown]);

  // Pause CSS animations while the tab is hidden.
  useEffect(() => {
    const update = () => setPaused(document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  // Attach layers to the shared stage (re-run once SVGs are mounted so kites & clouds refs resolve).
  useLayoutEffect(() => {
    if (!size) return;
    const skyEl = skyRef.current;
    return stage.attach({
      sky: skyEl,
      town: townRef.current,
      terrace: terraceRef.current,
      stairs: stairsRef.current,
      moon: moonRef.current,
      veil: veilRef.current,
      kites: skyEl?.querySelector(".rt-kites") ?? null,
      clouds: skyEl?.querySelector(".rt-drift") ?? null,
    });
  }, [size]);

  // Move the camera whenever the route's place changes.
  useLayoutEffect(() => {
    stage.go(place);
  }, [place]);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      data-paused={paused ? "" : undefined}
      data-stars={twinkle ? undefined : "off"}
      className="rt-scene pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{ opacity: shown ? 1 : 0 }}
    >
      {size && (
        <>
          <div ref={skyRef} className="rt-layer rt-sky-layer pointer-events-none absolute">
            <div className="day rt-sky-grad-day absolute inset-0" />
            <div className="night rt-sky-grad-night absolute inset-0" />
            <svg
              width={size.width}
              height={size.height * 1.6}
              className="absolute top-0 overflow-visible"
              style={{ left: "7.1428%" }}
            >
              <Sky width={size.width} height={size.height} />
            </svg>
          </div>
          <div
            ref={moonRef}
            className="rt-layer pointer-events-none absolute top-0 left-0"
            style={{ transformOrigin: "0 0" }}
          >
            <svg width={1} height={1} className="absolute top-0 left-0 overflow-visible">
              <Moon />
            </svg>
          </div>
        </>
      )}
      {children}
      {size && (
        <>
          <div ref={townRef} className="rt-layer pointer-events-none absolute inset-0">
            <svg
              width={size.width * 1.5}
              height={size.height}
              className="absolute top-0 overflow-visible"
              style={{ left: "-25%" }}
            >
              <City width={size.width} height={size.height} />
            </svg>
          </div>
          <div ref={terraceRef} className="rt-layer pointer-events-none absolute inset-0">
            <svg
              width={size.width * 3}
              height={size.height}
              className="absolute top-0 overflow-visible"
              style={{ left: "-100%" }}
            >
              <Terrace width={size.width} height={size.height} stairsRef={stairsRef} />
            </svg>
          </div>
        </>
      )}
      <div ref={veilRef} className="rt-veil pointer-events-none absolute inset-0 bg-pad" />
    </div>
  );
}
