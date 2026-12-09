// Which moment of each cosmic event the study buddy reacts to: the event's big beat. Every buddy has one line
// per event in `react` (components/companion/types.ts), said as playback passes that moment.
// A new cosmic event needs a cue here and a line in every buddy; scripts/checks/companion.ts checks both.

export const COSMIC_CUES = {
  aurora: "surge",
  saturn: "rings-gone",
  impact: "strike",
  solarStorm: "earth-hit",
  eclipse: "totality",
  blackHole: "overhead",
  pulsar: "starquake",
  nebula: "star-born",
  meteorShower: "peak",
  galaxies: "collide",
  merger: "merge",
  transit: "middle",
  constellation: "named",
  satellites: "glints",
  rocket: "liftoff",
} as const;

/** A cosmic event the buddies react to (its id). */
export type CosmicCue = keyof typeof COSMIC_CUES;

/** The event the buddy should react to when playback passes `moment` of `event`, or null to stay quiet. */
export function cueOf(event: string, moment: string): CosmicCue | null {
  return Object.hasOwn(COSMIC_CUES, event) && COSMIC_CUES[event as CosmicCue] === moment ? (event as CosmicCue) : null;
}

/** How long after the moment the buddy speaks (ms): long enough to look as if it saw it. */
export const CUE_DELAY_MS = 600;
