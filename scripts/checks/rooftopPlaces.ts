// check.ts section: rooftopPlaces. Run: bun run check
import {
  MOON_RADIUS,
  PLACES,
  SUN_RADIUS,
  cameraAt,
  easeInOut,
  landHeight,
  layerShift,
  moonAtSeat,
  moonRest,
  pageTravel,
  placeOf,
  type Place,
} from "@/lib/rooftopPlaces";
import { ok } from "@/scripts/checks/helpers";

console.log("rooftopPlaces");
{
  const isAllFinite = (value: unknown): boolean => {
    if (typeof value === "number") return Number.isFinite(value);
    if (Array.isArray(value)) return value.every(isAllFinite);
    if (value && typeof value === "object") return Object.values(value).every(isAllFinite);
    return true;
  };

  ok(
    placeOf("/exam") === null && placeOf("/exam?mock=1") === null && placeOf("/exam/run") === null,
    "/exam has no scene",
  );
  ok(
    placeOf("/today") === "today" &&
      placeOf("/routine") === "routine" &&
      placeOf("/plan") === "plan" &&
      placeOf("/practice") === "practice" &&
      placeOf("/practice/session") === "question" &&
      placeOf("/practice/day") === "question" &&
      placeOf("/practice/code") === "question" &&
      placeOf("/progress") === "progress" &&
      placeOf("/focus") === "focus",
    "primary routes map to their places",
  );
  ok(
    [
      "/plan/list",
      "/practice/mocks",
      "/practice/programming",
      "/practice/bookmarks",
      "/practice/pack",
      "/practice/review",
      "/practice/audit",
      "/progress/numbers",
      "/hub",
      "/unknown-route",
    ].every((path) => placeOf(path) === "desk"),
    "secondary and unknown routes map to desk",
  );

  // Camera continuity on today across 1px scroll steps for short and long content
  let smoothScroll = true;
  for (const contentEnd of [200, 900, 2200]) {
    let prev = cameraAt("today", { width: 1440, height: 900, scroll: 0, contentEnd });
    for (let scroll = 1; scroll <= 2400; scroll++) {
      const next = cameraAt("today", { width: 1440, height: 900, scroll, contentEnd });
      if (Math.abs(next.y - prev.y) >= 0.01) {
        smoothScroll = false;
        break;
      }
      prev = next;
    }
  }
  ok(smoothScroll, "today camera y never jumps when scrolling 1px at a time");

  // All numbers finite across viewports
  const viewports = [
    [360, 656],
    [700, 900],
    [1440, 900],
    [2560, 1440],
  ] as const;
  const allPlaces = Object.keys(PLACES) as Place[];
  let finiteOk = true;
  for (const [width, height] of viewports) {
    if (!Number.isFinite(landHeight(width, height))) finiteOk = false;
    for (const place of allPlaces) {
      const camera = cameraAt(place, { width, height, scroll: 300, contentEnd: 1100 });
      const shift = layerShift(camera, { x: 0.25, y: -0.25 }, { width, height });
      const moon = moonRest(place, camera, { width, height });
      if (!isAllFinite(camera) || !isAllFinite(shift) || !isAllFinite(moon)) {
        finiteOk = false;
      }
    }
  }
  ok(finiteOk, "all camera, shift, moon and landHeight values are finite across viewports");

  // moonAtSeat matches moon and sun radii
  const seatedMoon = moonAtSeat({ left: 100, top: 200, width: 124, height: 124 }, MOON_RADIUS);
  const seatedSun = moonAtSeat({ left: 100, top: 200, width: 108, height: 108 }, SUN_RADIUS);
  ok(
    seatedMoon.x === 162 &&
      seatedMoon.y === 262 &&
      seatedMoon.scale === 1 &&
      seatedMoon.opacity === 1 &&
      seatedSun.scale === 1,
    "moonAtSeat centres and scales to moon/sun radius",
  );

  // Travel symmetry and routine behaviour
  let symmetric = true;
  for (const from of allPlaces) {
    for (const to of allPlaces) {
      const forward = pageTravel(from, to);
      const back = pageTravel(to, from);
      if (forward.fades !== back.fades || forward.by[0] !== -back.by[0] || forward.by[1] !== -back.by[1]) {
        symmetric = false;
      }
    }
  }
  const toRoutine = pageTravel("today", "routine");
  ok(
    symmetric && toRoutine.fades && toRoutine.by[1] === 0.7,
    "pageTravel is symmetric and routine both travels and fades",
  );
  ok(
    pageTravel("question", "today").fades && pageTravel("today", "question").fades,
    "question <-> today fades so leaving/arriving pages never overlap mid-transition",
  );

  ok(easeInOut(0) === 0 && easeInOut(0.5) === 0.5 && easeInOut(1) === 1, "easeInOut hits 0, 0.5, 1");
}
