// Every cosmic event, in the order /dev/animations lists them. Add a new one here (its own file beside this).
import { aurora } from "@/components/background/cosmos/events/aurora";
import { saturn } from "@/components/background/cosmos/events/saturn";
import { impact } from "@/components/background/cosmos/events/impact";
import { solarStorm } from "@/components/background/cosmos/events/solarStorm";
import { eclipse } from "@/components/background/cosmos/events/eclipse";
import { blackHole } from "@/components/background/cosmos/events/blackHole";
import { pulsar } from "@/components/background/cosmos/events/pulsar";
import { nebula } from "@/components/background/cosmos/events/nebula";
import { meteorShower } from "@/components/background/cosmos/events/meteorShower";
import { galaxies } from "@/components/background/cosmos/events/galaxies";
import { merger } from "@/components/background/cosmos/events/merger";
import { transit } from "@/components/background/cosmos/events/transit";
import { constellation } from "@/components/background/cosmos/events/constellation";
import { satellites } from "@/components/background/cosmos/events/satellites";
import { rocket } from "@/components/background/cosmos/events/rocket";
import type { CosmicEvent } from "@/components/background/cosmos/types";

export const COSMIC_EVENTS: CosmicEvent[] = [
  aurora,
  saturn,
  impact,
  solarStorm,
  eclipse,
  blackHole,
  pulsar,
  nebula,
  meteorShower,
  galaxies,
  merger,
  transit,
  constellation,
  satellites,
  rocket,
];

/** Not in the app yet (only on /dev/animations): the rocket, the asteroid strike and the solar storm. */
const DEV_ONLY = ["rocket", "impact", "solarStorm"];

/** Finished, but held back until their graphics memory is fixed (issue #218), and still on /dev/animations: the black
 *  hole sends a full-screen 2D picture to the graphics chip on every frame, and the nebula leaves a little more memory
 *  behind on most plays. */
const HELD_BACK = ["blackHole", "nebula"];

/** The events the app plays: on their own now and then, and from the "cosmic event" button. */
export const APP_EVENT_IDS = COSMIC_EVENTS.map((e) => e.id).filter((id) => ![...DEV_ONLY, ...HELD_BACK].includes(id));

export const cosmicEventById = (id: string | null) => COSMIC_EVENTS.find((e) => e.id === id) ?? null;
