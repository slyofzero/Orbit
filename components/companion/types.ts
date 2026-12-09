import type { ReactNode } from "react";
import type { CosmicCue } from "@/components/companion/lib/cosmicCue";

export type Scene = "forest" | "matrix" | "tokyo" | "space" | "sea" | "london" | "paris" | "cake";

export type PetMode = "active" | "night" | "sleep" | "party";

export type Outcome = "right" | "wrong" | "skip" | "giveup" | "quit" | "progress";

export type PartyRec = { date: string; at: number } | null;

export interface BuddySpecial {
  name: string;
  from: number; // IST hour [from, to)
  to: number;
}

export interface BuddyLines {
  chat: string[];
  sleep: string[];
  night: string[];
  party: string[];
  special: string[];
  outcomes: Record<Outcome, string[]>;
}

export interface Buddy {
  id: string;
  name: string;
  scene: Scene;
  special: BuddySpecial;
  /** Its sleep hours (IST), each [from, to); `to` below `from` runs past midnight. Empty: never sleeps. */
  sleeps: [number, number][];
  /** Its first words when petted awake (WAKE_PETS pets in a row); a buddy without them can't be woken. */
  wake?: string[];
  /** awake after midnight it is lively ("active"), not studying at night */
  nocturnal?: boolean;
  art: () => ReactNode;
  /** Its story and the one theme every line it says comes back to (the T-rex and the asteroid, the ghost
   *  and cake). Not shown in the app: it is here so new lines stay in character. */
  lore: string;
  /** what it says when a cosmic event reaches its big moment (components/companion/lib/cosmicCue.ts); one is
   *  picked at random */
  react: Record<CosmicCue, string[]>;
  lines: BuddyLines;
}
