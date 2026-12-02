// Orbit's logo marks, shown side by side at /dev/logos (dev mode only). The app uses them through
// OrbitLogo (components/brand/OrbitLogo.tsx: "◯rbit", the O looping through every mark with `asO`). One folder per logo (components/brand/<logo>/: the component and its
// CSS); shared pieces in components/brand/shared.tsx; the CSS files are pulled in by styles/logos.css.
import type { ReactNode } from "react";
import type { MarkProps } from "@/components/brand/shared";
import { MarkCompanion } from "@/components/brand/companion/companion";
import { MarkSlice } from "@/components/brand/slice/slice";
import { MarkEventHorizon } from "@/components/brand/event-horizon/event-horizon";
import { MarkGravityWell } from "@/components/brand/gravity-well/gravity-well";
import { MarkKepler } from "@/components/brand/kepler/kepler";
import { MarkTrails } from "@/components/brand/trails/trails";
import { MarkAlignment } from "@/components/brand/alignment/alignment";
import { MarkEcliptic } from "@/components/brand/ecliptic/ecliptic";

export { BRAND, type MarkProps } from "@/components/brand/shared";
export {
  MarkCompanion,
  MarkSlice,
  MarkEventHorizon,
  MarkGravityWell,
  MarkKepler,
  MarkTrails,
  MarkAlignment,
  MarkEcliptic,
};

export type LogoIdea = {
  key: string;
  name: string;
  idea: string;
  Mark: (p: MarkProps) => ReactNode;
  /** the mark can stand in for the O of "Orbit": how big it is drawn, as a share of the font size
   *  (marks fill their square differently, so each needs its own) */
  asO?: number;
  /** where the mark's middle sits as the O, in em above the baseline (default 0.36: the middle of the capitals) */
  asOMiddle?: number;
};

export const LOGOS: LogoIdea[] = [
  {
    key: "companion",
    name: "Companion",
    idea: "**Planet and moon.** A small, softly lit violet planet with a gold moon swinging round it, trailing light.",
    Mark: MarkCompanion,
    asO: 1,
  },
  {
    key: "slice",
    name: "Slice",
    idea: "**Planet and moon.** A sunset-gradient planet cut into offset slices; its moon's flat orbit runs through the cut.",
    Mark: MarkSlice,
    asO: 0.92,
  },
  {
    key: "event-horizon",
    name: "Event horizon",
    idea: "**Black hole.** The film look: a wide hot disc across a dark shadow, its far side bent into a bright arc that flares into the disc, and a pale ring beneath.",
    Mark: MarkEventHorizon,
    asO: 0.92,
  },
  {
    key: "gravity-well",
    name: "Gravity well",
    idea: "**Space-time.** A wire mesh sagging into a deep well under a bright star.",
    Mark: MarkGravityWell,
    asO: 0.95,
  },
  {
    key: "kepler",
    name: "Kepler",
    idea: "**Top-down orbit.** One clean orbit with the sun at a focus, as real orbits are, and the planet trailing light.",
    Mark: MarkKepler,
    asO: 0.9,
  },
  {
    key: "trails",
    name: "Trails",
    idea: "**Top-down orbit.** Three planets, each leaving a fading arc of light along its orbit.",
    Mark: MarkTrails,
    asO: 1,
  },
  {
    key: "alignment",
    name: "Alignment",
    idea: "**Solar system.** Swiss-poster style: the sun rising from the corner, planets lined up on its orbits.",
    Mark: MarkAlignment,
    // the quadrant as it is: its flat bottom sits on the baseline
    asO: 0.8,
    asOMiddle: 0.4,
  },
  {
    key: "ecliptic",
    name: "Ecliptic",
    idea: "**Solar system.** Seen almost edge-on: flat orbits round a glowing sun, each planet at its own point, front halves passing in front of the sun.",
    Mark: MarkEcliptic,
    // wide and flat, so a smaller height keeps it from swamping "rbit"
    asO: 0.7,
    asOMiddle: 0.28,
  },
];

/** the marks that can stand in for the O of "Orbit": the ones OrbitLogo and the favicon move between */
export const O_MARKS = LOGOS.filter((l) => l.asO);
