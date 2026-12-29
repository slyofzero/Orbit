// check.ts section: routineHills. Run: bun scripts/checks/routineHills.ts
import {
  currentStepPoint,
  mixRoutineHills,
  routineHillsGeometry,
  type RoutineHillQuest,
  type RoutineHillStepSpot,
} from "@/lib/routineHills";
import { landMarkup, meadowMarkup } from "@/lib/routineLand";
import { ok } from "@/scripts/checks/helpers";

console.log("routineHills");
{
  const makeQuests = (questCount: number, stepCount: number): RoutineHillQuest[] =>
    Array.from({ length: questCount }, (_, q) => ({
      id: `q${q}`,
      name: `Quest ${q + 1}`,
      tone: ["red", "blue", "leaf", "plum"][q % 4],
      steps: Array.from({ length: stepCount }, (_, s) => ({
        id: `s${s}`,
        name: `Step ${s + 1}`,
        time: `${String(9 + Math.floor(s / 2)).padStart(2, "0")}:${s % 2 === 0 ? "00" : "30"}`,
        done: s % 2 === 0,
      })),
    }));

  const hasBadNumber = (value: unknown): boolean => {
    if (typeof value === "number") return !Number.isFinite(value);
    if (typeof value === "string") return value.includes("NaN") || value.includes("Infinity");
    if (Array.isArray(value)) return value.some(hasBadNumber);
    if (value && typeof value === "object") return Object.values(value).some(hasBadNumber);
    return false;
  };

  const widths = [320, 480, 768, 900, 1280, 1920, 2560];
  let allFinite = true;
  let allInsideWidth = true;
  let allOnRidge = true;

  for (let questCount = 1; questCount <= 12; questCount++) {
    for (const stepCount of [0, 1, 3, 7, 15]) {
      const quests = makeQuests(questCount, stepCount);
      for (const width of widths) {
        const current = stepCount > 0 ? { questId: "q0", stepId: "s0" } : null;
        const geometry = routineHillsGeometry(quests, width, { showTimes: true, current });

        if (
          hasBadNumber({
            totalWidth: geometry.totalWidth,
            hillHeight: geometry.hillHeight,
            baseY: geometry.baseY,
            gutter: geometry.gutter,
            farPath: geometry.farPath,
            landPath: geometry.landPath,
            ridgePath: geometry.ridgePath,
            bushes: geometry.bushes,
            quests: geometry.quests,
            spots: geometry.spots,
            currentPoint: geometry.currentPoint,
          })
        ) {
          allFinite = false;
        }

        const pathNumbers = geometry.ridgePath.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
        for (let i = 0; i < pathNumbers.length; i += 2) {
          const px = pathNumbers[i];
          if (px < 0 || px > geometry.totalWidth) {
            allInsideWidth = false;
          }
        }

        const stepSpots = geometry.spots.filter((spot): spot is RoutineHillStepSpot => spot.kind === "step");
        if (stepSpots.length !== questCount * stepCount) {
          allFinite = false;
        }

        for (const spot of stepSpots) {
          if (spot.x < 0 || spot.x > geometry.totalWidth) {
            allInsideWidth = false;
          }
          const expectedY = geometry.ridgeY(spot.x);
          if (Math.abs(spot.y - expectedY) > 0.01) {
            allOnRidge = false;
          }
        }

        if (current) {
          const point = currentStepPoint(quests, width, { showTimes: true, current });
          if (!point || Math.abs(point.y - geometry.ridgeY(point.x)) > 0.01) {
            allOnRidge = false;
          }
        }
      }
    }
  }

  ok(allFinite, "all hill geometry values are finite for 1..12 quests and 0..15 steps at widths 320..2560");
  ok(allInsideWidth, "all ridge and step x coordinates stay inside [0, totalWidth]");
  ok(allOnRidge, "every step lamp and currentPoint sits directly on the ridge");

  const emptyGeometry = routineHillsGeometry([], 640);
  ok(
    emptyGeometry.spots.length === 0 && emptyGeometry.quests.length === 0 && emptyGeometry.currentPoint === null,
    "0 quests renders a clean empty landscape with no currentPoint",
  );

  // showing times: the walk reshapes from one shape to the other
  const plan = makeQuests(3, 3);
  const rests = [{ id: "tea", questId: "q1", beforeStepId: "s1", label: "Tea", time: "17:00" }];
  const plain = routineHillsGeometry(plan, 1280, { rests });
  const timed = routineHillsGeometry(plan, 1280, { rests, showTimes: true });
  const half = mixRoutineHills(plain, timed, 0.5);
  const x = (g: typeof half, key: string) => g.spots.find((spot) => spot.key === key)?.x ?? NaN;
  const key = "s-q1-s2";
  ok(mixRoutineHills(plain, timed, 1) === timed, "a finished reshape is exactly the new walk");
  ok(
    Math.abs(x(half, key) - (x(plain, key) + x(timed, key)) / 2) < 0.02 &&
      half.spots.every((spot) => Math.abs(spot.y - half.ridgeY(spot.x)) < 0.02),
    "halfway through, every lamp is halfway along and still on the ground",
  );
  ok(
    mixRoutineHills(plain, timed, 0).spots.find((spot) => spot.kind === "rest")?.opacity === 0 &&
      mixRoutineHills(timed, plain, 0).spots.find((spot) => spot.kind === "rest")?.opacity === 1,
    "a break fades in when it appears and starts out visible when it goes",
  );

  const land = [320, 899, 900, 1440, 2560].flatMap((width) =>
    [[], [200], [200, 260, 700]].map((tops) =>
      landMarkup({ width, height: 900, gutter: 60, tops, quest: 4, step: 7, night: width > 900, stove: true }),
    ),
  );
  ok(
    [...land, meadowMarkup(1440, 138)].every((markup) => !/NaN|undefined|Infinity/.test(markup)),
    "the land and its meadow draw at every width, with no part or several",
  );
}
