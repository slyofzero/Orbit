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
