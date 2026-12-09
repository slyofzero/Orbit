// check.ts section: companion. Run: bun run check
import { BUDDIES, getBuddyById } from "@/components/companion/buddies";
import {
  clockMode,
  petMode,
  specialOf,
  partyActive,
  PARTY_MS,
  petStreak,
  wokenUp,
  WAKE_GAP_MS,
  WAKE_MS,
  WAKE_PETS,
} from "@/components/companion/lib/petMode";
import { ok } from "@/scripts/checks/helpers";
import { COSMIC_CUES, cueOf, type CosmicCue } from "@/components/companion/lib/cosmicCue";
import { COSMIC_EVENTS } from "@/components/background/cosmos/events";
import type { Outcome } from "@/components/companion/types";

console.log("companion and cosmos");
{
  const CUES = Object.keys(COSMIC_CUES) as CosmicCue[];

  // every cosmic event has a cue, and the cue is one of that event's own moments
  for (const e of COSMIC_EVENTS) {
    const cue = COSMIC_CUES[e.id as CosmicCue];
    ok(cue !== undefined, `cosmic event ${e.id}: needs a buddy cue in components/companion/lib/cosmicCue.ts`);
    ok(
      (e.moments ?? []).some((m) => m.id === cue),
      `cosmic event ${e.id}: the buddy cue "${cue}" is not one of its moments`,
    );
  }
  ok(CUES.length === COSMIC_EVENTS.length, "a buddy cue for every cosmic event and no other");
  ok(
    cueOf("saturn", "rings-gone") === "saturn" &&
      cueOf("saturn", "comet") === null &&
      cueOf("saturn", "start") === null &&
      cueOf("toString", "") === null &&
      cueOf("nope", "rings-gone") === null,
    "cueOf: only an event's own cue moment makes the buddy react",
  );

  const OUTCOMES: Outcome[] = ["right", "wrong", "skip", "giveup", "quit", "progress"];

  ok(new Set(BUDDIES.map((b) => b.id)).size === BUDDIES.length, "buddy ids must be unique");
  ok(BUDDIES.length === 8, "exactly 8 buddies in rotation");

  for (const b of BUDDIES) {
    ok(
      b.name && b.lines.chat.length >= 6 && typeof b.art === "function",
      `buddy ${b.id}: needs a name, at least 6 chat lines and art`,
    );

    ok(b.lore.length >= 80, `buddy ${b.id}: needs its lore (the theme its lines come back to)`);
    for (const c of CUES) {
      ok((b.react[c]?.length ?? 0) >= 3, `buddy ${b.id}: needs at least 3 lines for the cosmic event "${c}"`);
    }
    ok(Object.keys(b.react).length === CUES.length, `buddy ${b.id}: a cosmic line only for each cue`);

    for (const o of OUTCOMES) {
      ok((b.lines.outcomes[o]?.length ?? 0) > 0, `buddy ${b.id}: missing outcome lines "${o}"`);
      for (const l of b.lines.outcomes[o]) {
        ok(!/\bGATE\b/.test(l), `buddy ${b.id}: no exam names in outcome "${o}": ${l}`);
      }
    }

    for (const l of [...b.lines.chat, ...Object.values(b.react).flat()]) {
      ok(!/\bGATE\b/.test(l), `buddy ${b.id}: no exam names in buddy lines: ${l}`);
    }

    for (const [name, lines, min] of [
      ["sleep", b.lines.sleep, 3],
      ["night", b.lines.night, 3],
      ["party", b.lines.party, 3],
      ["special", b.lines.special, 3],
    ] as const) {
      ok((lines?.length ?? 0) >= min, `buddy ${b.id}: ${name} needs at least ${min} lines`);
      for (const l of lines ?? []) {
        ok(!/\bGATE\b/.test(l), `buddy ${b.id}: no exam names in ${name}: ${l}`);
      }
    }

    ok(
      b.special && b.special.from !== undefined && b.special.to !== undefined && Boolean(b.special.name),
      `buddy ${b.id}: needs a signature hour in special`,
    );
  }

  const cat = getBuddyById("cat");
  const owl = getBuddyById("owl");

  // Each buddy's own sleep hours; awake, it is active 9-18 and studying at night otherwise (the owl is
  // lively after midnight instead). The scenery keeps the world's clock: asleep 0-9.
  const robot = getBuddyById("robot");
  const ghost = getBuddyById("ghost");
  const mode = (b: typeof cat | undefined) => Array.from({ length: 24 }, (_, h) => clockMode(h, b));
  const asleep = (b: typeof cat | undefined) => mode(b).flatMap((m, h) => (m === "sleep" ? [h] : []));

  ok(
    mode(undefined).join() ===
      [...Array(9).fill("sleep"), ...Array(9).fill("active"), ...Array(6).fill("night")].join(),
    "the scenery sleeps 0-9, is active 9-18 and at night 18-24",
  );
  ok(asleep(robot).length === 0, "the robot never sleeps");
  ok(clockMode(3, robot) === "night" && clockMode(12, robot) === "active", "the robot studies through the night");
  ok(asleep(ghost).join() === "12,13", "the ghost sleeps only at noon, for 2 hours");
  ok(
    asleep(cat).join() === "1,2,3,4,5,6,7,8,9,10,11,17,18,19" &&
      mode(cat)
        .slice(12, 17)
        .every((m) => m === "active") &&
      [20, 21, 22, 23, 0].every((h) => clockMode(h, cat) === "night"),
    "the cat: 3 h asleep, 5 up, 3 asleep, 5 up, the rest asleep",
  );
  ok(asleep(owl).join() === "9,10,11,12,13,14,15,16,17", "the owl sleeps through the day");
  ok(clockMode(0, owl) === "active" && clockMode(20, owl) === "night", "the owl is lively after midnight");
  for (const b of BUDDIES) {
    ok(
      b.sleeps.every(
        ([f, t]) => Number.isInteger(f) && Number.isInteger(t) && f >= 0 && f < 24 && t >= 0 && t <= 24 && f !== t,
      ),
      `buddy ${b.id}: sleep hours are whole hours of the day`,
    );
  }

  // Petting Miso awake: WAKE_PETS pets in a row, then awake for WAKE_MS, then asleep again if it's sleeping time
  ok((cat.wake?.length ?? 0) >= 3, "Miso has wake-up lines");
  ok(
    BUDDIES.filter((b) => b.wake)
      .map((b) => b.id)
      .join() === "cat",
    "only Miso can be petted awake",
  );
  {
    let pets: number[] = [];
    for (let i = 0; i < WAKE_PETS; i++) pets = petStreak(pets, 1000 + i * (WAKE_GAP_MS - 1));
    ok(pets.length === WAKE_PETS, "pets a few seconds apart count as one streak");
    ok(petStreak(pets, pets[pets.length - 1] + WAKE_GAP_MS + 1).length === 1, "a long pause starts a new streak");
    const at = Date.parse("2026-11-20T04:00:00Z");
    ok(
      wokenUp(at, at + WAKE_MS - 1) && !wokenUp(at, at + WAKE_MS) && !wokenUp(0, at),
      "awake for exactly 10 minutes, never when never woken",
    );
  }
  ok(petMode(10, cat, false) === "sleep" && petMode(10, cat, false, true) === "active", "a woken Miso is up");
  ok(petMode(3, cat, false, true) === "night", "woken at night, Miso studies at night");

  ok(petMode(3, cat, true) === "party" && petMode(12, owl, true) === "party", "party mode overrides clock");

  for (const b of BUDDIES) {
    ok(clockMode(b.special.from, b) !== "sleep", `signature hour of ${b.id} does not fall while it sleeps`);
  }

  ok(
    specialOf(21, cat, "night") && !specialOf(21, cat, "party") && !specialOf(3, cat, "sleep"),
    "signature hours apply only while awake and not partying",
  );

  const t0 = Date.parse("2026-11-20T10:00:00Z");
  ok(
    partyActive({ date: "2026-11-20", at: t0 }, "2026-11-20", t0 + PARTY_MS - 1000) &&
      !partyActive({ date: "2026-11-20", at: t0 }, "2026-11-20", t0 + PARTY_MS + 1000),
    "a party lasts exactly 15 minutes",
  );

  ok(
    !partyActive({ date: "2026-11-20", at: 0 }, "2026-11-20", t0) &&
      !partyActive({ date: "2026-11-19", at: t0 }, "2026-11-20", t0 + 1000) &&
      !partyActive(null, "2026-11-20", t0),
    "no party for already complete day, yesterday, or null",
  );
}
