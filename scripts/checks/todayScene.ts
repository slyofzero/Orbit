// check.ts section: todayScene. Run: bun run check
import {
  dayClockGeometry,
  formatMinutesShort,
  lampCapacity,
  lampPhoneWire,
  lampSet,
  lampSetRanges,
  lampWireRow,
  lampsPerRow,
  moonOrbitPoint,
  moonPhasePath,
  rangoliDots,
  rangoliPetals,
  rangoliShape,
  SKY_ROOM,
  skyPick,
  skyRest,
  skySides,
  weekWirePoints,
} from "@/lib/todayScene";
import { ok } from "@/scripts/checks/helpers";

console.log("todayScene");
{
  const hasBadNumber = (value: unknown): boolean => {
    if (typeof value === "number") return !Number.isFinite(value);
    if (typeof value === "string") return value.includes("NaN") || value.includes("Infinity");
    if (Array.isArray(value)) return value.some(hasBadNumber);
    if (value && typeof value === "object") return Object.values(value).some(hasBadNumber);
    return false;
  };

  // Every task appears exactly once across all sets for 0 to 60 tasks.
  let exactOnce = true;
  for (const capacity of [6, 8, 10]) {
    for (let total = 0; total <= 60; total++) {
      const ranges = lampSetRanges(total, capacity);
      const seen = new Array<number>(total).fill(0);
      for (const range of ranges) {
        if (lampSet(range.start, total, capacity) !== range.start) exactOnce = false;
        for (let index = range.start; index < range.end; index++) {
          if (index < 0 || index >= total) exactOnce = false;
          else seen[index]++;
        }
      }
      if (seen.some((count) => count !== 1)) exactOnce = false;
    }
  }
  ok(exactOnce, "every task appears exactly once over all sets for 0 to 60 tasks");

  // Moon phase path has no NaN for 0, 0.5, 1 (and edge values).
  const phaseZero = moonPhasePath(0);
  const phaseHalf = moonPhasePath(0.5);
  const phaseFull = moonPhasePath(1);
  ok(
    phaseZero.kind === "empty" &&
      phaseZero.path === "" &&
      phaseHalf.kind === "arc" &&
      !hasBadNumber(phaseHalf) &&
      phaseFull.kind === "full" &&
      !hasBadNumber(moonPhasePath(0.25)) &&
      !hasBadNumber(moonPhasePath(0.75)) &&
      !hasBadNumber(moonPhasePath(Number.NaN)),
    "moon phase path has no NaN for 0, 0.5, 1",
  );

  // Wire points stay finite for widths 320 to 2560.
  let wiresFinite = true;
  for (let width = 320; width <= 2560; width += 80) {
    const cap = lampCapacity(width);
    const perRow = lampsPerRow(width);
    if (cap <= 0 || perRow <= 0) wiresFinite = false;
    for (let row = 0; row < 2; row++) {
      if (hasBadNumber(lampWireRow(perRow, row))) wiresFinite = false;
    }
    for (let index = 0; index < cap; index++) {
      if (hasBadNumber(lampPhoneWire(index, index < cap - 1))) wiresFinite = false;
    }
  }
  for (let weeks = 0; weeks <= 30; weeks++) {
    if (hasBadNumber(weekWirePoints(weeks))) wiresFinite = false;
  }
  ok(wiresFinite, "wire points stay finite for widths 320 to 2560 and 0 to 30 weeks");

  // Orbit and clock sanity checks.
  ok(
    !hasBadNumber(moonOrbitPoint(0, 0)) &&
      !hasBadNumber(moonOrbitPoint(3, 5)) &&
      !hasBadNumber(moonOrbitPoint(5, 5)) &&
      !hasBadNumber(dayClockGeometry(1300, 140)) &&
      formatMinutesShort(45) === "45 min" &&
      formatMinutesShort(120) === "2 hr" &&
      formatMinutesShort(135) === "2 hr 15 min",
    "orbit, clock and duration helpers produce clean values",
  );
}

{
  // The sky holds eight pieces; a longer day shows the next seven and one piece for the rest.
  const day = (total: number, doneCount: number) => Array.from({ length: total }, (_, index) => index < doneCount);
  let fits = true;
  let counted = true;
  for (let total = 0; total <= 60; total++) {
    for (let doneCount = 0; doneCount <= total; doneCount++) {
      const done = day(total, doneCount);
      const shown = skyPick(done);
      const rest = skyRest(done, shown);
      const pieces = shown.length + (rest ? 1 : 0);
      if (pieces !== Math.min(total, SKY_ROOM) || new Set(shown).size !== shown.length) fits = false;
      if (shown.some((index, at) => at > 0 && shown[at - 1] >= index)) fits = false;
      if (total <= SKY_ROOM !== (rest === null)) fits = false;
      const shownLeft = shown.filter((index) => !done[index]).length;
      const restLeft = rest?.endsWith("to do") ? Number.parseInt(rest, 10) : 0;
      if (shownLeft + restLeft !== total - doneCount) counted = false;
    }
  }
  ok(fits, "sky: never more than eight pieces, in plan order, none twice");
  ok(counted, "sky: the pieces and the last one count every unfinished task");
  ok(
    skyPick(day(50, 12)).join() === "12,13,14,15,16,17,18" &&
      skyRest(day(50, 12), skyPick(day(50, 12))) === "31 more to do",
    "sky: 50 tasks with 12 done show the next seven and 31 more",
  );
  ok(
    skyPick([true, false, true, false, true, true, true, true, true, true]).join() === "1,3,5,6,7,8,9",
    "sky: finished ones fill up",
  );
  ok(skyRest(day(12, 12), skyPick(day(12, 12))) === "5 more, all done", "sky: a finished long day");
  ok(
    skySides([1, 2, 3])
      .map((side) => side.join())
      .join("|") === "1,2|3",
    "sky: the left side gets the odd one",
  );

  const petals = (total: number, doneCount: number) => rangoliPetals(day(total, doneCount));
  ok(petals(0, 0).length === 8 && petals(0, 0).every((p) => !p.on), "rangoli: an empty day is eight open petals");
  ok(petals(1, 1).length === 8 && petals(5, 0).length === 10 && petals(50, 0).length === 50, "rangoli: petals per day");
  ok(petals(4, 2).filter((p) => p.on).length === 4, "rangoli: half the tasks fill half the petals");
  ok(
    petals(200, 199).some((p) => !p.on) && petals(200, 200).every((p) => p.on) && petals(200, 0).length === 60,
    "rangoli: a huge day is full only when everything is done",
  );
  ok(
    [0, 1, 8, 50, 60, NaN].every((count) => !/NaN|Infinity/.test(JSON.stringify(rangoliShape(count)))),
    "rangoli: shapes have no bad numbers",
  );
  const lit = (answered: number, total: number) => rangoliDots(answered, total).filter((dot) => dot.on).length;
  ok(lit(0, 0) === 0 && rangoliDots(0, 0).length === 24, "rangoli: no items, no lit dots");
  ok(lit(3, 10) === 3 && lit(449, 450) === 39 && lit(450, 450) === 40, "rangoli: dots follow the items answered");
}
