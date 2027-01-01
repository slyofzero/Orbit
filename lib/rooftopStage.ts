// Shared animation engine for the rooftop scene and page travel.
// Plain TypeScript, no React, safe to import on the server (touches window/document only inside methods).

import {
  MOON_RADIUS,
  PLACES,
  SUN_RADIUS,
  cameraAt,
  easeInOut,
  layerShift,
  moonAtSeat,
  moonRest,
  pageTravel,
  type Camera,
  type Look,
  type MoonPose,
  type Place,
} from "@/lib/rooftopPlaces";

export type StageLayers = {
  sky: HTMLElement | null;
  town: HTMLElement | null;
  terrace: HTMLElement | null;
  stairs: SVGGElement | null;
  moon: HTMLElement | null;
  veil: HTMLElement | null;
  kites: Element | null;
  clouds: Element | null;
};

type CameraMove = {
  start: number;
  duration: number;
  offset: Camera;
  veilOffset: number;
  kitesOffset: number;
  cloudsOffset: number;
};

type MoonMove = {
  start: number;
  duration: number;
  offset: MoonPose;
};

type TravelMove = {
  start: number;
  duration: number;
  arriving: HTMLElement;
  leaving: HTMLElement | null;
  by: readonly [number, number];
  fades: boolean;
  onDone?: () => void;
};

const CAMERA_MS = 1250;
const SEAT_MS = 1000;
const GROUND_MS = 700;
/** The page growing or shrinking by more than this moves the wall in a glide, not a jump. */
const GROUND_JUMP = 40;
/** A frame counts for at most this long: while a heavy page draws, a move waits instead of jumping ahead. */
const LONGEST_FRAME_MS = 34;
const LOOK_EPSILON = 0.001;
const LOOK_LERP = 0.14;

function isReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function readThemeRadius(): number {
  if (typeof document === "undefined" || typeof window === "undefined") return MOON_RADIUS;
  const theme = document.documentElement.getAttribute("data-theme");
  if (theme === "dark") return MOON_RADIUS;
  if (theme === "light") return SUN_RADIUS;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? MOON_RADIUS : SUN_RADIUS;
}

function setStyleTransform(el: Element | null, transform: string) {
  if (!el) return;
  const styled = el as HTMLElement | SVGElement;
  styled.style.transform = transform;
}

function setStyleOpacity(el: Element | null, opacity: number) {
  if (!el) return;
  const styled = el as HTMLElement | SVGElement;
  styled.style.opacity = String(opacity);
}

/** 0 to 1 with a soft start and end. */
function smooth(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function clearTravelStyles(el: HTMLElement | null) {
  if (!el) return;
  el.style.transform = "";
  el.style.opacity = "";
  el.style.willChange = "";
}

export function createStage() {
  let layers: StageLayers | null = null;
  let place: Place = "today";
  let initialized = false;

  let currentCamera: Camera = { x: 0, y: 0, town: 0, sky: 0 };
  let currentVeil = 0.8;
  let currentKites = 0;
  let currentClouds = 0.3;
  let currentMoon: MoonPose = { x: 0, y: 0, scale: 1, opacity: 1 };

  let cameraMove: CameraMove | null = null;
  let moonMove: MoonMove | null = null;
  let travelMove: TravelMove | null = null;

  /** How far the arriving page is drawn from its place right now, to take off a seat's measured rect. */
  let drawnShift: readonly [number, number] = [0, 0];

  let look: Look = { x: 0, y: 0 };
  let lookTarget: Look = { x: 0, y: 0 };

  let seatEl: HTMLElement | null = null;
  let groundEl: HTMLElement | null = null;
  let lastRadius = MOON_RADIUS;
  let lastEnd: number | null = null;

  let rafId: number | null = null;
  /** The stage's own time, which every move is measured in. */
  let clock = 0;
  let lastFrame = 0;
  let sizeObserver: ResizeObserver | null = null;
  let themeObserver: MutationObserver | null = null;
  let darkQuery: MediaQueryList | null = null;
  let reducedTimer: number | null = null;

  function ensureSizeObserver(): ResizeObserver | null {
    if (typeof ResizeObserver === "undefined") return null;
    if (!sizeObserver) {
      sizeObserver = new ResizeObserver(() => requestFrame());
    }
    return sizeObserver;
  }

  function readViewportAndDOM() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const scroll = window.scrollY || window.pageYOffset || 0;
    const contentEnd = groundEl ? groundEl.getBoundingClientRect().bottom + scroll : null;
    const seatRect = seatEl ? seatEl.getBoundingClientRect() : null;
    const radius = readThemeRadius();
    return { width, height, scroll, contentEnd, seatRect, radius };
  }

  function travelProgress(now: number): { raw: number; progress: number; left: number; done: boolean } {
    if (!travelMove) return { raw: 1, progress: 1, left: 0, done: true };
    const raw = (now - travelMove.start) / travelMove.duration;
    if (raw >= 1) return { raw: 1, progress: 1, left: 0, done: true };
    const progress = easeInOut(Math.max(0, raw));
    return { raw: Math.max(0, raw), progress, left: 1 - progress, done: false };
  }

  function applyTravelFrame(now: number, width: number, height: number): boolean {
    if (!travelMove) return false;
    const { raw, progress, left, done } = travelProgress(now);
    const { arriving, leaving, by, fades } = travelMove;

    if (done) {
      const finish = travelMove.onDone;
      clearTravelStyles(arriving);
      drawnShift = [0, 0];
      travelMove = null;
      finish?.();
      return false;
    }

    const arriveX = by[0] * width * left;
    const arriveY = by[1] * height * left;
    drawnShift = [arriveX, arriveY];
    arriving.style.transform =
      arriveX === 0 && arriveY === 0 ? "" : `translate3d(${arriveX.toFixed(2)}px, ${arriveY.toFixed(2)}px, 0)`;

    if (leaving) {
      const leaveX = -by[0] * width * progress;
      const leaveY = -by[1] * height * progress;
      leaving.style.transform =
        leaveX === 0 && leaveY === 0 ? "" : `translate3d(${leaveX.toFixed(2)}px, ${leaveY.toFixed(2)}px, 0)`;
    }

    if (fades) {
      // on plain time: the camera's curve does nearly all its way in the middle, which made the fades a blink
      const leaveOpacity = 1 - smooth(raw / 0.5);
      const arriveOpacity = smooth((raw - 0.3) / 0.5);
      arriving.style.opacity = String(arriveOpacity);
      if (leaving) leaving.style.opacity = String(leaveOpacity);
    } else {
      arriving.style.opacity = "";
      if (leaving) leaving.style.opacity = "";
    }

    return true;
  }

  function computeMoonTarget(
    nextCamera: Camera,
    view: { width: number; height: number },
    seatRect: DOMRect | null,
    radius: number,
  ): MoonPose {
    if (seatRect) {
      const { width, height } = seatRect;
      return moonAtSeat(
        { left: seatRect.left - drawnShift[0], top: seatRect.top - drawnShift[1], width, height },
        radius,
      );
    }
    return moonRest(place, nextCamera, view);
  }

  function writeLayers(width: number, height: number) {
    if (!layers) return;
    const shift = layerShift(currentCamera, look, { width, height });
    setStyleTransform(layers.sky, `translate3d(${shift.sky[0].toFixed(2)}px, ${shift.sky[1].toFixed(2)}px, 0)`);
    setStyleTransform(layers.town, `translate3d(${shift.town[0].toFixed(2)}px, ${shift.town[1].toFixed(2)}px, 0)`);
    setStyleTransform(
      layers.terrace,
      `translate3d(${shift.terrace[0].toFixed(2)}px, ${shift.terrace[1].toFixed(2)}px, 0)`,
    );
    setStyleTransform(layers.stairs, `translate3d(${shift.stairs.toFixed(2)}px, 0, 0)`);
    setStyleTransform(
      layers.moon,
      `translate3d(${currentMoon.x.toFixed(2)}px, ${currentMoon.y.toFixed(2)}px, 0) scale(${currentMoon.scale.toFixed(4)})`,
    );
    setStyleOpacity(layers.moon, currentMoon.opacity);
    setStyleOpacity(layers.veil, currentVeil);
    setStyleOpacity(layers.kites, currentKites);
    setStyleOpacity(layers.clouds, currentClouds);
  }

  function tick(frame: number) {
    rafId = null;
    clock += Math.max(0, Math.min(LONGEST_FRAME_MS, frame - lastFrame));
    lastFrame = frame;
    const now = clock;
    if (typeof document !== "undefined" && document.hidden) return;
    if (typeof window === "undefined") return;

    const { width, height, scroll, contentEnd, seatRect, radius } = readViewportAndDOM();
    const spec = PLACES[place];
    const targetCamera = cameraAt(place, { width, height, scroll, contentEnd });
    const reduced = isReducedMotion();

    let moving = false;

    // the page got longer or shorter (its questions loaded, a dialog's change): the wall glides to its new place
    const grew = lastEnd !== null && contentEnd !== null && Math.abs(contentEnd - lastEnd) > GROUND_JUMP;
    lastEnd = contentEnd;
    if (grew && initialized && !reduced && !cameraMove) {
      cameraMove = {
        start: now,
        duration: GROUND_MS,
        offset: {
          x: currentCamera.x - targetCamera.x,
          y: currentCamera.y - targetCamera.y,
          town: currentCamera.town - targetCamera.town,
          sky: currentCamera.sky - targetCamera.sky,
        },
        veilOffset: currentVeil - spec.veil,
        kitesOffset: currentKites - spec.kites,
        cloudsOffset: currentClouds - spec.clouds,
      };
    }

    if (!initialized || reduced) {
      currentCamera = targetCamera;
      currentVeil = spec.veil;
      currentKites = spec.kites;
      currentClouds = spec.clouds;
      cameraMove = null;
      look = { x: 0, y: 0 };
      lookTarget = { x: 0, y: 0 };
      currentMoon = computeMoonTarget(targetCamera, { width, height }, seatRect, radius);
      moonMove = null;
      initialized = true;
      lastRadius = radius;
      if (travelMove && reduced) {
        const finish = travelMove.onDone;
        clearTravelStyles(travelMove.arriving);
        clearTravelStyles(travelMove.leaving);
        travelMove = null;
        drawnShift = [0, 0];
        finish?.();
      }
    } else {
      // Camera move
      if (cameraMove) {
        const raw = (now - cameraMove.start) / cameraMove.duration;
        if (raw >= 1) {
          currentCamera = targetCamera;
          currentVeil = spec.veil;
          currentKites = spec.kites;
          currentClouds = spec.clouds;
          cameraMove = null;
        } else {
          const left = 1 - easeInOut(Math.max(0, raw));
          currentCamera = {
            x: targetCamera.x + cameraMove.offset.x * left,
            y: targetCamera.y + cameraMove.offset.y * left,
            town: targetCamera.town + cameraMove.offset.town * left,
            sky: targetCamera.sky + cameraMove.offset.sky * left,
          };
          currentVeil = spec.veil + cameraMove.veilOffset * left;
          currentKites = spec.kites + cameraMove.kitesOffset * left;
          currentClouds = spec.clouds + cameraMove.cloudsOffset * left;
          moving = true;
        }
      } else {
        currentCamera = targetCamera;
        currentVeil = spec.veil;
        currentKites = spec.kites;
        currentClouds = spec.clouds;
      }

      // Look easing toward pointer
      const dx = lookTarget.x - look.x;
      const dy = lookTarget.y - look.y;
      if (Math.abs(dx) > LOOK_EPSILON || Math.abs(dy) > LOOK_EPSILON) {
        look = {
          x: look.x + dx * LOOK_LERP,
          y: look.y + dy * LOOK_LERP,
        };
        moving = true;
      } else if (dx !== 0 || dy !== 0) {
        look = { x: lookTarget.x, y: lookTarget.y };
      }

      // Theme radius change with a seat mounted triggers a seat move
      if (radius !== lastRadius) {
        lastRadius = radius;
        if (seatEl) {
          const newTarget = computeMoonTarget(targetCamera, { width, height }, seatRect, radius);
          moonMove = {
            start: now,
            duration: SEAT_MS,
            offset: {
              x: currentMoon.x - newTarget.x,
              y: currentMoon.y - newTarget.y,
              scale: currentMoon.scale - newTarget.scale,
              opacity: currentMoon.opacity - newTarget.opacity,
            },
          };
        }
      }

      // Moon move
      // from where the camera is going, not where it is: the move's offset already holds the way there
      const targetMoon = computeMoonTarget(targetCamera, { width, height }, seatRect, radius);
      if (moonMove) {
        const raw = (now - moonMove.start) / moonMove.duration;
        if (raw >= 1) {
          currentMoon = targetMoon;
          moonMove = null;
        } else {
          const left = 1 - easeInOut(Math.max(0, raw));
          currentMoon = {
            x: targetMoon.x + moonMove.offset.x * left,
            y: targetMoon.y + moonMove.offset.y * left,
            scale: targetMoon.scale + moonMove.offset.scale * left,
            opacity: targetMoon.opacity + moonMove.offset.opacity * left,
          };
          moving = true;
        }
      } else {
        currentMoon = targetMoon;
      }

      // Travel move on the same clock
      if (applyTravelFrame(now, width, height)) {
        moving = true;
      }
    }

    writeLayers(width, height);

    if (moving) {
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function requestFrame() {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    if (document.hidden) return;
    if (rafId !== null) return;
    rafId = window.requestAnimationFrame(tick);
  }

  function startMoonMove(durationMs: number) {
    if (typeof window === "undefined" || !initialized || isReducedMotion()) {
      moonMove = null;
      requestFrame();
      return;
    }
    const now = clock;
    const { width, height, scroll, contentEnd, seatRect, radius } = readViewportAndDOM();
    const targetCamera = cameraAt(place, { width, height, scroll, contentEnd });
    const targetMoon = computeMoonTarget(targetCamera, { width, height }, seatRect, radius);
    moonMove = {
      start: now,
      duration: durationMs,
      offset: {
        x: currentMoon.x - targetMoon.x,
        y: currentMoon.y - targetMoon.y,
        scale: currentMoon.scale - targetMoon.scale,
        opacity: currentMoon.opacity - targetMoon.opacity,
      },
    };
    requestFrame();
  }

  function go(nextPlace: Place) {
    if (nextPlace === place && initialized) return;
    place = nextPlace;

    if (typeof window === "undefined" || !initialized || isReducedMotion()) {
      cameraMove = null;
      moonMove = null;
      requestFrame();
      return;
    }

    const now = clock;
    const { width, height, scroll, contentEnd, seatRect, radius } = readViewportAndDOM();
    const spec = PLACES[place];
    const targetCamera = cameraAt(place, { width, height, scroll, contentEnd });
    const targetMoon = computeMoonTarget(targetCamera, { width, height }, seatRect, radius);

    cameraMove = {
      start: now,
      duration: CAMERA_MS,
      offset: {
        x: currentCamera.x - targetCamera.x,
        y: currentCamera.y - targetCamera.y,
        town: currentCamera.town - targetCamera.town,
        sky: currentCamera.sky - targetCamera.sky,
      },
      veilOffset: currentVeil - spec.veil,
      kitesOffset: currentKites - spec.kites,
      cloudsOffset: currentClouds - spec.clouds,
    };

    moonMove = {
      start: now,
      duration: CAMERA_MS,
      offset: {
        x: currentMoon.x - targetMoon.x,
        y: currentMoon.y - targetMoon.y,
        scale: currentMoon.scale - targetMoon.scale,
        opacity: currentMoon.opacity - targetMoon.opacity,
      },
    };

    requestFrame();
  }

  function setSeat(element: HTMLElement | null, onlyIfCurrent?: HTMLElement) {
    if (element === null && onlyIfCurrent && seatEl !== onlyIfCurrent) return;
    if (seatEl === element) return;
    const observer = typeof window !== "undefined" ? ensureSizeObserver() : null;
    if (seatEl && observer) observer.unobserve(seatEl);
    seatEl = element;
    if (seatEl && observer) observer.observe(seatEl);
    startMoonMove(SEAT_MS);
  }

  function setGround(element: HTMLElement | null) {
    if (groundEl === element) return;
    const observer = typeof window !== "undefined" ? ensureSizeObserver() : null;
    if (groundEl && observer) observer.unobserve(groundEl);
    groundEl = element;
    if (groundEl && observer) observer.observe(groundEl);
    requestFrame();
  }

  function startTravel(
    arriving: HTMLElement,
    leaving: HTMLElement | null,
    fromPlace: Place,
    toPlace: Place,
    onDone?: () => void,
  ) {
    if (travelMove) {
      const prevDone = travelMove.onDone;
      clearTravelStyles(travelMove.arriving);
      clearTravelStyles(travelMove.leaving);
      travelMove = null;
      drawnShift = [0, 0];
      prevDone?.();
    }

    if (typeof window === "undefined") {
      onDone?.();
      return;
    }

    if (isReducedMotion()) {
      clearTravelStyles(arriving);
      clearTravelStyles(leaving);
      if (reducedTimer !== null) window.clearTimeout(reducedTimer);
      arriving.style.opacity = "0";
      arriving.style.transition = "opacity 200ms ease-out";
      window.requestAnimationFrame(() => {
        arriving.style.opacity = "1";
      });
      reducedTimer = window.setTimeout(() => {
        reducedTimer = null;
        arriving.style.transition = "";
        clearTravelStyles(arriving);
        onDone?.();
      }, 220);
      return;
    }

    const plan = pageTravel(fromPlace, toPlace);
    arriving.style.willChange = "transform, opacity";
    travelMove = {
      start: clock,
      duration: CAMERA_MS,
      arriving,
      leaving,
      by: plan.by,
      fades: plan.fades,
      onDone,
    };

    // Place arriving page at its start position before the first painted frame.
    applyTravelFrame(travelMove.start, window.innerWidth, window.innerHeight);
    requestFrame();
  }

  function attachLeaving(leaving: HTMLElement | null): boolean {
    if (!travelMove || !leaving) return false;
    travelMove.leaving = leaving;
    if (typeof window !== "undefined") {
      applyTravelFrame(clock, window.innerWidth, window.innerHeight);
      requestFrame();
    }
    return true;
  }

  function cancelTravel() {
    if (!travelMove) return;
    const finish = travelMove.onDone;
    clearTravelStyles(travelMove.arriving);
    clearTravelStyles(travelMove.leaving);
    travelMove = null;
    drawnShift = [0, 0];
    finish?.();
  }

  function attach(nextLayers: StageLayers): () => void {
    layers = nextLayers;
    if (typeof window === "undefined" || typeof document === "undefined") {
      return () => {
        if (layers === nextLayers) layers = null;
      };
    }

    const onScroll = () => requestFrame();
    const onResize = () => requestFrame();
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || isReducedMotion()) return;
      const width = window.innerWidth || 1;
      const height = window.innerHeight || 1;
      lookTarget = {
        x: Math.max(-0.5, Math.min(0.5, event.clientX / width - 0.5)),
        y: Math.max(-0.5, Math.min(0.5, event.clientY / height - 0.5)),
      };
      requestFrame();
    };
    const onVisibility = () => {
      if (document.hidden) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        requestFrame();
      }
    };
    const onThemeChange = () => requestFrame();

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    // the end of the page moves when anything above it grows
    ensureSizeObserver()?.observe(document.body);
    themeObserver = new MutationObserver(onThemeChange);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
    darkQuery.addEventListener("change", onThemeChange);

    // First paint stands at its target immediately.
    if (!initialized) {
      tick(performance.now());
    } else {
      const { width, height } = readViewportAndDOM();
      writeLayers(width, height);
      requestFrame();
    }

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibility);
      sizeObserver?.unobserve(document.body);
      themeObserver?.disconnect();
      themeObserver = null;
      darkQuery?.removeEventListener("change", onThemeChange);
      darkQuery = null;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (layers === nextLayers) {
        layers = null;
      }
    };
  }

  return {
    attach,
    go,
    setSeat,
    setGround,
    startTravel,
    attachLeaving,
    cancelTravel,
  };
}

export const stage = createStage();
