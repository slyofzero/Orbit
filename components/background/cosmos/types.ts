// A cosmic event: a short animation on the CosmicCanvas (a three.js / WebGL canvas), behind every page.
// Each one lives in its own file in components/background/cosmos/events/ and is listed in events/index.ts.
// An event can use the 3D scene (`frame`), the 2D layer (`draw`), or both; the 2D layer is shown over the 3D one.
import type * as THREE from "three";

/** What a frame is drawn on. Sizes are CSS pixels (the canvas handles the device pixel ratio). */
export type Stage = {
  w: number;
  h: number;
  dark: boolean;
  /** seconds since the event started at normal speed (t × length): for twinkles and wobbles */
  sec: number;
};

/** The three.js module. Events get it from `Space` instead of importing it, so three.js only loads on first play. */
export type Three = typeof THREE;

/** The 3D side of one play: a fresh, empty scene and camera. Everything in the scene is disposed when it ends. */
export type Space = {
  THREE: Three;
  scene: THREE.Scene;
  /** Perspective camera at (0, 0, 10) looking at the origin, 40° tall field of view. Its aspect follows the
   *  window; an event may move or retarget it. At z = 0 the screen is about 7.3 units tall. */
  camera: THREE.PerspectiveCamera;
};

/** A turning point in an event (the last ring falls, the galaxies have merged). When playback passes it the
 *  canvas sends it out (lib/global/cosmic.ts, `useCosmicMoment`) so the rest of the page can react to it. */
export type CosmicMoment<S = unknown> = {
  /** short and stable, e.g. "rings-gone"; it may repeat when the same thing happens more than once */
  id: string;
  /** what just happened, in a few words; a function when it depends on the play (the figure drawn) */
  about: string | ((state: S) => string);
  /** the progress t (0..1) it happens at; a function when it depends on the play (a random place or time) */
  at: number | ((state: S) => number);
};

export type CosmicEvent<S = unknown> = {
  id: string;
  /** shown on the /dev/animations button */
  name: string;
  /** one line about what happens */
  about: string;
  /** length at normal speed */
  ms: number;
  /** Made once per play with a seeded random generator, so a scrubbed frame always looks the same.
   *  Build 3D objects here and add them to `space.scene`. Keep 2D positions as shares of the screen (0..1),
   *  since the window can be resized while it plays. */
  setup: (rand: () => number, space: Space) => S;
  /** 3D: update the scene for progress t (0..1). The scene is rendered after this call. */
  frame?: (t: number, stage: Stage, state: S, space: Space) => void;
  /** 2D: draw the frame at progress t (0..1) on the 2D layer, which is cleared before each call. */
  draw?: (ctx: CanvasRenderingContext2D, t: number, stage: Stage, state: S) => void;
  /** Its turning points, sent out as playback passes them. Every play also sends "start" and "end". */
  moments?: CosmicMoment<S>[];
};

/** Lets every event keep its own state type while sitting in one list. */
export function cosmicEvent<S>(e: CosmicEvent<S>): CosmicEvent {
  return e as unknown as CosmicEvent;
}
