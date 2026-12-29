// Pure geometry for RoutineHills (components/routine/RoutineHills.tsx).
// Every quest is a hill, every step a lamp resting directly on the ridge, and breaks sit between them as cups.

export type RoutineHillStep = {
  id: string;
  name: string;
  time?: string;
  done: boolean;
};

export type RoutineHillQuest = {
  id: string;
  name: string;
  tone: string;
  minutes?: number; // the quest's planned time
  steps: RoutineHillStep[];
};

export type RoutineHillRest = {
  id?: string;
  questId: string;
  beforeStepId?: string;
  label: string;
  time?: string;
};

export type RoutineHillCurrent = {
  questId: string;
  stepId: string;
};

export type RoutineHillPoint = {
  x: number;
  y: number;
};

export type RoutineHillStepSpot = {
  kind: "step";
  key: string;
  questId: string;
  questName: string;
  questTone: string;
  stepIndex: number;
  step: RoutineHillStep;
  x: number;
  y: number;
  labelWidth: number;
  isCurrent: boolean;
  opacity?: number; // while the walk reshapes (mixRoutineHills)
};

export type RoutineHillRestSpot = {
  kind: "rest";
  key: string;
  questId: string;
  rest: RoutineHillRest;
  x: number;
  y: number;
  opacity?: number;
};

export type RoutineHillSpot = RoutineHillStepSpot | RoutineHillRestSpot;

export type RoutineHillQuestBox = {
  id: string;
  name: string;
  tone: string;
  x0: number;
  width: number;
  amp: number;
  minutes: number;
  doneCount: number;
  totalCount: number;
  isCurrent: boolean;
};

export type RoutineHillBush = {
  cx: number;
  cy: number;
  r: number;
};

export type RoutineHillsOptions = {
  rests?: RoutineHillRest[];
  current?: RoutineHillCurrent | null;
  showTimes?: boolean;
};

export type RoutineHillsGeometry = {
  totalWidth: number;
  hillHeight: number;
  baseY: number;
  gutter: number;
  scrolls: boolean;
  farPath: string;
  landPath: string;
  ridgePath: string;
  bushes: RoutineHillBush[];
  quests: RoutineHillQuestBox[];
  spots: RoutineHillSpot[];
  /** Point on the ridge for the active step (where a page can seat the cat), or null if none. */
  currentPoint: RoutineHillPoint | null;
  /** Ridge y coordinate at any horizontal position x. */
  ridgeY: (x: number) => number;
  /** The far hills behind, the same way. */
  farY: (x: number) => number;
};

const HILL_AMPS = [30, 44, 24, 38] as const;

const round2 = (value: number): number => Math.round(value * 100) / 100;

function samplePath(fn: (x: number) => number, maxX: number, step = 10): string {
  const safeMax = Math.max(0, maxX);
  let path = `M0 ${round2(fn(0))}`;
  for (let x = step; x < safeMax; x += step) {
    path += `L${round2(x)} ${round2(fn(x))}`;
  }
  path += `L${round2(safeMax)} ${round2(fn(safeMax))}`;
  return path;
}

/** Computes the side margin matching the routine page layout. */
export function routineHillsGutter(width: number): number {
  const safeWidth = Math.max(320, Number.isFinite(width) ? width : 960);
  if (safeWidth < 900) return 18;
  return round2(Math.max((safeWidth - 1180) / 2, Math.min(120, safeWidth * 0.07)));
}

/** Computes every hill, ridge path, lamp coordinate, rest cup and quest bar for a given container width. */
export function routineHillsGeometry(
  quests: RoutineHillQuest[],
  rawWidth: number,
  options: RoutineHillsOptions = {},
): RoutineHillsGeometry {
  const width = Math.max(320, Number.isFinite(rawWidth) ? rawWidth : 960);
  const small = width < 900;
  const gutter = routineHillsGutter(width);
  const perItem = small ? 124 : 132;
  const hillHeight = small ? 138 : 150;
  const baseY = hillHeight - 12;
  const showTimes = options.showTimes ?? false;
  const rests = options.rests ?? [];
  const current = options.current ?? null;

  type DraftItem =
    | { kind: "step"; step: RoutineHillStep; stepIndex: number }
    | { kind: "rest"; rest: RoutineHillRest; restIndex: number };

  const drafts = quests.map((quest, questIndex) => {
    const items: DraftItem[] = [];
    const questRests = showTimes ? rests.filter((rest) => rest.questId === quest.id) : [];

    quest.steps.forEach((step, stepIndex) => {
      questRests.forEach((rest, restIndex) => {
        if (rest.beforeStepId === step.id) {
          items.push({ kind: "rest", rest, restIndex });
        }
      });
      items.push({ kind: "step", step, stepIndex });
    });

    questRests.forEach((rest, restIndex) => {
      if (!rest.beforeStepId || !quest.steps.some((step) => step.id === rest.beforeStepId)) {
        items.push({ kind: "rest", rest, restIndex });
      }
    });

    const minQuestWidth = small ? 190 : 200;
    const need = Math.max(minQuestWidth, items.length * perItem + 20);
    return { quest, questIndex, items, need };
  });

  const avail = Math.max(1, width - 2 * gutter);
  const totalNeed = drafts.reduce((sum, draft) => sum + draft.need, 0);
  const scale = totalNeed > 0 ? Math.max(1, avail / totalNeed) : 1;
  const totalWidth = drafts.length === 0 ? width : Math.max(width, Math.round(totalNeed * scale + 2 * gutter));

  let cursor = gutter;
  const questBoxes: RoutineHillQuestBox[] = drafts.map((draft, i) => {
    const qWidth = round2(draft.need * scale);
    const x0 = round2(cursor);
    cursor += qWidth;
    const doneCount = draft.quest.steps.filter((step) => step.done).length;
    return {
      id: draft.quest.id,
      name: draft.quest.name,
      tone: draft.quest.tone,
      x0,
      width: qWidth,
      amp: HILL_AMPS[i % HILL_AMPS.length],
      minutes: draft.quest.minutes ?? 0,
      doneCount,
      totalCount: draft.quest.steps.length,
      isCurrent: current?.questId === draft.quest.id,
    };
  });
  const endX = round2(cursor);

  const ridgeY = (x: number): number => {
    const clampedX = Math.max(0, Math.min(totalWidth, x));
    const host = questBoxes.find((box) => clampedX >= box.x0 && clampedX <= box.x0 + box.width && box.width > 0);
    if (host) {
      const ratio = (clampedX - host.x0) / host.width;
      return round2(baseY - (host.amp * (1 - Math.cos(ratio * Math.PI * 2))) / 2);
    }
    const distance = clampedX < gutter ? gutter - clampedX : clampedX - endX;
    return round2(baseY + 5 * Math.sin(distance / 40));
  };

  const farY = (x: number): number => round2(baseY - 34 - 22 * Math.sin(x / 170 + 1) - 12 * Math.sin(x / 71));

  const ridgeLine = samplePath(ridgeY, totalWidth, 10);
  const farLine = samplePath(farY, totalWidth, 12);
  const closeBottom = `V${hillHeight + 2}H0Z`;

  const bushes: RoutineHillBush[] = [];
  const bushAnchors = questBoxes.length === 0 ? [gutter, totalWidth - gutter] : [...questBoxes.map((b) => b.x0), endX];
  for (const anchor of bushAnchors) {
    const bx1 = Math.max(0, Math.min(totalWidth, round2(anchor - 6)));
    const bx2 = Math.max(0, Math.min(totalWidth, round2(anchor + 15)));
    bushes.push({ cx: bx1, cy: round2(ridgeY(bx1) - 11 * 0.45), r: 11 });
    bushes.push({ cx: bx2, cy: round2(ridgeY(bx2) - 7 * 0.2), r: 7 });
  }

  const spots: RoutineHillSpot[] = [];
  let currentPoint: RoutineHillPoint | null = null;

  drafts.forEach((draft, i) => {
    const box = questBoxes[i];
    const count = draft.items.length;
    if (count === 0) return;

    draft.items.forEach((item, index) => {
      const px = round2(Math.max(0, Math.min(totalWidth, box.x0 + (box.width * (index + 0.5)) / count)));
      const py = ridgeY(px);

      if (item.kind === "step") {
        const isCurrent = current?.questId === draft.quest.id && current?.stepId === item.step.id;
        if (isCurrent) {
          currentPoint = { x: px, y: py };
        }
        spots.push({
          kind: "step",
          key: `s-${draft.quest.id}-${item.step.id}`,
          questId: draft.quest.id,
          questName: draft.quest.name,
          questTone: draft.quest.tone,
          stepIndex: item.stepIndex,
          step: item.step,
          x: px,
          y: py,
          labelWidth: round2(Math.max(88, Math.min(box.width / count - 8, 240))),
          isCurrent,
        });
      } else {
        spots.push({
          kind: "rest",
          key: `r-${draft.quest.id}-${item.rest.id ?? item.restIndex}`,
          questId: draft.quest.id,
          rest: item.rest,
          x: px,
          y: py,
        });
      }
    });
  });

  return {
    totalWidth,
    hillHeight,
    baseY,
    gutter,
    scrolls: totalWidth > width + 1,
    farPath: `${farLine}${closeBottom}`,
    landPath: `${ridgeLine}${closeBottom}`,
    ridgePath: ridgeLine,
    bushes,
    quests: questBoxes,
    spots,
    currentPoint,
    ridgeY,
    farY,
  };
}

/** The walk partway between two shapes (p from 0 to 1), for when times are shown or hidden: the hills reshape and
 *  everything on them walks along the ground to its new place. What is new fades in late, what goes fades out early. */
export function mixRoutineHills(from: RoutineHillsGeometry, to: RoutineHillsGeometry, p: number): RoutineHillsGeometry {
  if (p >= 1) return to;
  const mix = (a: number, b: number) => a + (b - a) * p;
  const part = (a: number, z: number) => Math.max(0, Math.min(1, (p - a) / (z - a)));
  const totalWidth = Math.max(from.totalWidth, to.totalWidth);
  const ridgeY = (x: number) => round2(mix(from.ridgeY(x), to.ridgeY(x)));
  const farY = (x: number) => round2(mix(from.farY(x), to.farY(x)));
  const ridgePath = samplePath(ridgeY, totalWidth, 10);
  const closeBottom = `V${to.hillHeight + 2}H0Z`;
  const before = new Map(from.spots.map((spot) => [spot.key, spot]));
  const after = new Set(to.spots.map((spot) => spot.key));

  const spots: RoutineHillSpot[] = to.spots.map((spot) => {
    const old = before.get(spot.key);
    const x = old ? round2(mix(old.x, spot.x)) : spot.x;
    const opacity = old ? mix(old.opacity ?? 1, 1) : part(0.45, 1);
    if (spot.kind === "rest") return { ...spot, x, y: ridgeY(x), opacity };
    const labelWidth = old?.kind === "step" ? round2(mix(old.labelWidth, spot.labelWidth)) : spot.labelWidth;
    return { ...spot, x, y: ridgeY(x), opacity, labelWidth };
  });
  for (const spot of from.spots) {
    if (!after.has(spot.key))
      spots.push({ ...spot, y: ridgeY(spot.x), opacity: (spot.opacity ?? 1) * (1 - part(0, 0.45)) });
  }

  const current = spots.find((spot) => spot.kind === "step" && spot.isCurrent);
  return {
    ...to,
    totalWidth,
    scrolls: from.scrolls || to.scrolls,
    farPath: `${samplePath(farY, totalWidth, 12)}${closeBottom}`,
    landPath: `${ridgePath}${closeBottom}`,
    ridgePath,
    bushes: to.bushes.map((bush, i) => {
      const old = from.bushes[i] ?? bush;
      const cx = round2(mix(old.cx, bush.cx));
      return { ...bush, cx, cy: round2(ridgeY(cx) - (to.ridgeY(bush.cx) - bush.cy)) };
    }),
    quests: to.quests.map((quest) => {
      const old = from.quests.find((item) => item.id === quest.id) ?? quest;
      return { ...quest, x0: round2(mix(old.x0, quest.x0)), width: round2(mix(old.width, quest.width)) };
    }),
    spots,
    currentPoint: current ? { x: current.x, y: current.y } : null,
    ridgeY,
    farY,
  };
}

/** Returns just the current step's point on the ridge, so a page can place the cat there. */
export function currentStepPoint(
  quests: RoutineHillQuest[],
  width: number,
  options: RoutineHillsOptions = {},
): RoutineHillPoint | null {
  return routineHillsGeometry(quests, width, options).currentPoint;
}
