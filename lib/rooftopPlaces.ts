// Pure camera, moon, travel and place geometry for the rooftop scene behind every app page.

export type Place = "today" | "routine" | "plan" | "desk" | "question" | "practice" | "progress" | "focus";

export type PlaceSpec = {
  x: number;
  y: number;
  seat: readonly [number, number];
  moon: number;
  kites: number;
  clouds: number;
  veil: number;
};

export type Camera = {
  x: number;
  y: number;
  town: number;
  sky: number;
};

export type ViewState = {
  width: number;
  height: number;
  scroll: number;
  contentEnd: number | null;
};

export type Look = {
  x: number;
  y: number;
};

export type MoonPose = {
  x: number;
  y: number;
  scale: number;
  opacity: number;
};

export type LayerShift = {
  terrace: readonly [number, number];
  town: readonly [number, number];
  sky: readonly [number, number];
  stairs: number;
};

export type PageTravelPlan = {
  fades: boolean;
  by: readonly [number, number];
};

export const MOON_RADIUS = 62;
export const SUN_RADIUS = 54;

export const PLACES: Record<Place, PlaceSpec> = {
  today: { x: 0, y: 0, seat: [0, 0], moon: 1, kites: 0, clouds: 0.3, veil: 0 },
  routine: { x: 0, y: 1, seat: [0, 0.7], moon: 0.3, kites: 0, clouds: 0.3, veil: 0 },
  plan: { x: 0, y: 1, seat: [0, -1.02], moon: 1, kites: 0.16, clouds: 0.16, veil: 0 },
  desk: { x: 0, y: 1, seat: [0, -1.02], moon: 0.16, kites: 0, clouds: 0.22, veil: 0 },
  question: { x: 0, y: 1, seat: [0, -1.02], moon: 1, kites: 0, clouds: 0.22, veil: 0 },
  practice: { x: 1, y: 0, seat: [1, 0], moon: 1, kites: 1, clouds: 1, veil: 0 },
  progress: { x: -1, y: 0, seat: [-1, 0], moon: 1, kites: 1, clouds: 1, veil: 0 },
  focus: { x: 0, y: 0, seat: [0, 0], moon: 1, kites: 1, clouds: 1, veil: 0 },
};

/** Maps a route pathname to its rooftop place, or null where no scene should show: a running mock test (`inTest`).
 *  A test's instructions are on /exam too, and have the sky. */
export function placeOf(pathname: string, inTest = true): Place | null {
  const clean = pathname.split(/[?#]/, 1)[0].replace(/\/+$/, "") || "/";
  if (clean === "/exam" || clean.startsWith("/exam/")) return inTest ? null : "desk";
  if (clean === "/today") return "today";
  if (clean === "/routine") return "routine";
  if (clean === "/plan") return "plan";
  if (clean === "/practice") return "practice";
  if (clean === "/practice/session" || clean === "/practice/day" || clean === "/practice/code") return "question";
  if (clean === "/progress") return "progress";
  if (clean === "/focus") return "focus";
  return "desk";
}

/** Empty space a page leaves below its content so it can scroll down to the rooftop wall. */
export function landHeight(width: number, height: number): number {
  const small = width < 900;
  const wall = height * (small ? 0.46 : 0.62);
  const room = small ? 110 : 140;
  return room + height - wall - (small ? height * 0.2 : 0);
}

/** Camera target for a place and viewport/scroll state. */
export function cameraAt(place: Place, view: ViewState): Camera {
  const small = view.width < 900;
  if (place !== "today") {
    const spec = PLACES[place];
    return {
      x: spec.x,
      y: spec.y,
      town: spec.x === 1 ? (small ? 0 : -0.16) : spec.y * 0.55,
      sky: spec.y * 0.36,
    };
  }
  const safeHeight = Math.max(1, view.height);
  const wall = safeHeight * (small ? 0.46 : 0.62);
  const room = small ? 110 : 140;
  const drop = view.contentEnd === null ? 0 : Math.max(0, view.contentEnd + room - view.scroll - wall);
  const y = view.contentEnd === null ? 1.15 : Math.min(1.15, drop / safeHeight / 1.02);
  const town = Math.min(y * 1.02, small ? 0.62 : 0.45 - 40 / safeHeight);
  return { x: 0, y, town, sky: 0.3 };
}

/** Pixel offsets for each parallax layer given camera position, pointer look (-0.5..0.5) and viewport size. */
export function layerShift(camera: Camera, look: Look, view: { width: number; height: number }): LayerShift {
  const { width, height } = view;
  const clampedX = Math.max(0, Math.min(1, camera.x));
  return {
    terrace: [-camera.x * width + look.x * 14, camera.y * height * 1.02 + look.y * 6],
    town: [-camera.x * width * 0.2 + look.x * 6, camera.town * height + look.y * 3],
    sky: [-camera.x * width * 0.04 + look.x * 2, camera.sky * height],
    stairs: 84 * (1 - clampedX),
  };
}

/** Resting moon/sun pose (centre in window px, scale, opacity) for a place. */
export function moonRest(place: Place, camera: Camera, view: { width: number; height: number }): MoonPose {
  const { width, height } = view;
  const small = width < 900;
  const x =
    width * (small ? 0.6 : 0.79) -
    camera.x * width * 0.04 +
    (small && place === "plan" ? width : 0) +
    (place === "progress" && !small ? -width * 0.25 : 0);
  // on Today's lists it rests high at the right, where the sky's own drop doesn't reach it
  const y =
    place === "today" && !small ? height * 0.235 : height * ((small ? 0.925 : 0.86) - 0.6) + camera.sky * height;
  const scale = small ? 0.42 : Math.min(1, height / 850);
  // on a phone Today's lists run right over it, so it stays faint there
  const opacity = small && place === "today" ? 0.2 : PLACES[place].moon;
  return { x, y, scale, opacity };
}

/** Moon/sun pose centred behind a seat element's rect, scaled to match its width. */
export function moonAtSeat(
  rect: { left: number; top: number; width: number; height: number },
  radius: number,
): MoonPose {
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    scale: radius > 0 ? rect.width / 2 / radius : 0,
    opacity: 1,
  };
}

/** Travel behaviour when moving between two places (windows for `by`). */
export function pageTravel(from: Place, to: Place): PageTravelPlan {
  const fromSeat = PLACES[from].seat;
  const toSeat = PLACES[to].seat;
  const same = fromSeat[0] === toSeat[0] && fromSeat[1] === toSeat[1];
  const isFocus = from === "focus" || to === "focus";
  const isRoutine = from === "routine" || to === "routine";
  const isQuestion = from === "question" || to === "question";
  if (same || isFocus) {
    return { fades: true, by: [0, 0] };
  }
  return {
    fades: isRoutine || isQuestion,
    by: [toSeat[0] - fromSeat[0], toSeat[1] - fromSeat[1]],
  };
}

/** power3.inOut easing curve (quartic symmetry matching GSAP power3.inOut). */
export function easeInOut(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5 ? 8 * clamped * clamped * clamped * clamped : 1 - 8 * (1 - clamped) ** 4;
}
