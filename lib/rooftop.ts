// Pure geometry and seeded randomness for the drawn rooftop scene (components/rooftop/).
// Seeds and call order match the reference scene.js so every drawing stays identical.

/** Deterministic linear congruential generator (Park-Miller). */
export function createSeededRandom(initialSeed: number) {
  let seed = initialSeed;
  return (max = 1, min = 0): number => {
    seed = (seed * 16807) % 2147483647;
    return min + (seed / 2147483647) * (max - min);
  };
}

/** Four-point curved star path centred on (x, y) with radius r. */
export function starPath(x: number, y: number, r: number): string {
  const inner = r * 0.3;
  return `M${x} ${y - r}Q${x + inner * 0.5} ${y - inner * 0.5} ${x + r} ${y}Q${x + inner * 0.5} ${y + inner * 0.5} ${x} ${y + r}Q${x - inner * 0.5} ${y + inner * 0.5} ${x - r} ${y}Q${x - inner * 0.5} ${y - inner * 0.5} ${x} ${y - r}Z`;
}

export type SkyStar = {
  cx: number;
  cy: number;
  r: number;
  fill: string;
  opacity: number;
  twinkle: boolean;
  delaySeconds: number;
};

export type SkyStarsData = {
  milkyWay: SkyStar[];
  stars: SkyStar[];
  fullHeight: number;
};

/** Generates the milky way dust and main star field for Sky (seed 11). */
export function skyStars(width: number, height: number): SkyStarsData {
  const next = createSeededRandom(11);
  const fullHeight = height * 1.6;
  const milkyWay: SkyStar[] = [];
  for (let i = 0; i < 130; i++) {
    milkyWay.push({
      cx: next(width * 1.15, -width * 0.15),
      cy: height * 0.75 + (next() + next() - 1) * height * 0.13,
      r: next(1.1, 0.4),
      fill: "#e9e2ff",
      opacity: Number(next(0.8, 0.25).toFixed(2)),
      twinkle: false,
      delaySeconds: 0,
    });
  }
  const stars: SkyStar[] = [];
  for (let i = 0; i < 170; i++) {
    const cy = next(fullHeight * 0.83);
    const r = next() < 0.1 ? next(2.1, 1.5) : next(1.3, 0.5);
    stars.push({
      cx: next(width),
      cy,
      r,
      fill: i % 7 ? "#fff6e2" : "#ffd3a8",
      opacity: Number((1 - (cy / fullHeight) * 0.7).toFixed(2)),
      twinkle: i % 8 === 0,
      delaySeconds: i % 5,
    });
  }
  return { milkyWay, stars, fullHeight };
}

export type CityWindow = {
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
};

export type CityBuildingRoof = "tank" | "temple" | "antenna" | "plain";

export type CityBuilding = {
  x: number;
  y: number;
  width: number;
  roof: CityBuildingRoof;
  windows: CityWindow[];
};

export type CityData = {
  fullWidth: number;
  horizonY: number;
  unit: number;
  ridgeBackPath: string;
  ridgeFrontPath: string;
  buildings: CityBuilding[];
};

function ridgePath(
  fullWidth: number,
  height: number,
  viewWidth: number,
  base: number,
  amp: number,
  factor: number,
): string {
  let path = `M0 ${height * 1.2}V${base}`;
  const segments = 6;
  const step = fullWidth / segments;
  const scaledAmp = viewWidth < 900 ? amp * 0.5 : amp;
  for (let i = 0; i < segments; i++) {
    path += `C${i * step + step * 0.35} ${base - scaledAmp * (i % 2 ? 0.2 : 1) * factor} ${i * step + step * 0.65} ${base - scaledAmp * (i % 2 ? 1 : 0.3)} ${(i + 1) * step} ${base - scaledAmp * 0.25 * (i % 3)}`;
  }
  return `${path}V${height * 1.2}Z`;
}

/** Generates the two distant hill ridges and town silhouette for City (seed 23). */
export function cityBuildings(width: number, height: number): CityData {
  const next = createSeededRandom(23);
  const fullWidth = width * 1.5;
  const horizonY = height * (width < 900 ? 0.4 : 0.55);
  const unit = Math.min(1, height / 800);
  const ridgeBackPath = ridgePath(fullWidth, height, width, horizonY - 36 * unit, 110 * unit, 1);
  const ridgeFrontPath = ridgePath(fullWidth, height, width, horizonY + 4 * unit, 78 * unit, 1.2);
  const buildings: CityBuilding[] = [];
  for (let x = -20; x < fullWidth; ) {
    const bw = next(96, 48) * unit;
    const bh = next(92, 34) * unit;
    const by = horizonY + 34 * unit - bh;
    const roll = next();
    const roof: CityBuildingRoof = roll < 0.3 ? "tank" : roll < 0.42 ? "temple" : roll < 0.56 ? "antenna" : "plain";
    const windows: CityWindow[] = [];
    for (let wy = by + 13 * unit; wy < horizonY + 30 * unit; wy += 19 * unit) {
      for (let wx = x + 9; wx < x + bw - 12; wx += 17 * unit) {
        if (next() < 0.33) {
          windows.push({
            x: wx,
            y: wy,
            width: 7 * unit,
            height: 9 * unit,
            opacity: Number(next(1, 0.5).toFixed(2)),
          });
        }
      }
    }
    buildings.push({ x, y: by, width: bw, roof, windows });
    x += bw + next(10, -2);
  }
  return { fullWidth, horizonY, unit, ridgeBackPath, ridgeFrontPath, buildings };
}

export type StringLightPoint = {
  t: number;
  x: number;
  y: number;
};

export type StringLightsGeometry = {
  wirePath: string;
  points: StringLightPoint[];
  scale: number;
};

/** Computes the twin-sag wire path and evenly spaced bulb positions inside [startX, endX]. */
export function stringLightPoints(
  count: number,
  width: number,
  small = width < 900,
  startX = 0,
  endX = width,
): StringLightsGeometry {
  const y0 = small ? 62 : 60;
  const sag = small ? 10 : 24;
  const pointY = (t: number) => y0 + sag * 4 * ((t * 2) % 1) * (1 - ((t * 2) % 1));
  let wirePath = `M${startX} ${y0}`;
  for (let t = 0.01; t < 1.001; t += 0.01) {
    wirePath += `L${startX + (endX - startX) * t} ${pointY(Math.min(t, 0.9999))}`;
  }
  const points: StringLightPoint[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    points.push({
      t,
      x: startX + (endX - startX) * t,
      y: pointY(t),
    });
  }
  return { wirePath, points, scale: small ? 0.62 : 1 };
}

export const POT_LOOKS = 210;

export const POT_FINISHES = [
  "Dripping glaze",
  "Painted zigzag",
  "Woven basket",
  "Speckled stone",
  "Ribbed clay",
  "Mosaic",
] as const;

export type PotFinishName = (typeof POT_FINISHES)[number];

export type PotColour = {
  col: string;
  ink: string;
  deep: string;
  name: string;
};

const POT_COLOURS: readonly PotColour[] = [
  { col: "var(--brick)", ink: "var(--cream)", deep: "#8a2f1c", name: "brick" },
  { col: "var(--cream)", ink: "var(--brick)", deep: "#c9a777", name: "cream" },
  { col: "var(--pond)", ink: "var(--cream)", deep: "#22536e", name: "pond" },
  { col: "var(--wood-light)", ink: "#6b3a25", deep: "#8c5530", name: "wood" },
  { col: "var(--plum)", ink: "var(--glow)", deep: "#5a3150", name: "plum" },
];

export type PotLook = {
  index: number;
  colourIndex: number;
  finishIndex: number;
  finish: PotFinishName;
  shape: number;
  colour: PotColour;
};

/** 5 colours, 6 finishes and 7 plant shapes share no factor, so 0..209 all differ. */
export function potLook(n: number): PotLook {
  const index = ((Math.trunc(n) % POT_LOOKS) + POT_LOOKS) % POT_LOOKS;
  const colourIndex = index % 5;
  const finishIndex = index % 6;
  const shape = index % 7;
  return {
    index,
    colourIndex,
    finishIndex,
    finish: POT_FINISHES[finishIndex],
    shape,
    colour: POT_COLOURS[colourIndex],
  };
}
