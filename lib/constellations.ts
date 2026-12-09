// Constellations for the "Constellation" cosmic event (components/background/cosmos/events/constellation.ts):
// real star positions (J2000 right ascension and declination, from memory of the standard charts, good to a
// fraction of a degree), how bright each star is, a tint for its colour, and the lines of the usual figure.
// `chart` flattens one onto a page as seen looking up (north up, east on the left); `drawPlan` works out the
// order a pen of light traces it in, one star at a time. Tested in scripts/checks/constellations.ts.

/** [right ascension in hours, declination in degrees, magnitude, tint from -1 (blue) through 0 (white) to 1 (red)] */
export type SkyStar = [ra: number, dec: number, mag: number, tint?: number];
export type Constellation = { name: string; nick: string; stars: SkyStar[]; lines: [number, number][] };

export const CONSTELLATIONS: Constellation[] = [
  {
    name: "Orion",
    nick: "the Hunter",
    stars: [
      [5.919, 7.407, 0.5, 1], // 0 Betelgeuse
      [5.242, -8.202, 0.13, -0.7], // 1 Rigel
      [5.419, 6.35, 1.64, -0.6], // 2 Bellatrix
      [5.533, -0.299, 2.23, -0.6], // 3 Mintaka
      [5.604, -1.202, 1.69, -0.7], // 4 Alnilam
      [5.679, -1.943, 1.77, -0.7], // 5 Alnitak
      [5.796, -9.67, 2.06, -0.6], // 6 Saiph
      [5.586, 9.934, 3.39, -0.5], // 7 Meissa
      [5.59, -5.91, 2.77, -0.6], // 8 Hatysa, the sword
    ],
    lines: [
      [7, 0],
      [7, 2],
      [0, 2],
      [0, 5],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [3, 1],
      [6, 1],
    ],
  },
  {
    name: "Big Dipper",
    nick: "the Plough",
    stars: [
      [11.062, 61.751, 1.79, 0.6], // 0 Dubhe
      [11.031, 56.382, 2.37], // 1 Merak
      [11.897, 53.695, 2.44], // 2 Phecda
      [12.257, 57.033, 3.31], // 3 Megrez
      [12.9, 55.96, 1.77, -0.1], // 4 Alioth
      [13.399, 54.925, 2.27], // 5 Mizar
      [13.792, 49.313, 1.86, -0.4], // 6 Alkaid
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [3, 4],
      [4, 5],
      [5, 6],
    ],
  },
  {
    name: "Cassiopeia",
    nick: "the Queen",
    stars: [
      [0.153, 59.15, 2.27, 0.1], // 0 Caph
      [0.675, 56.537, 2.24, 0.7], // 1 Schedar
      [0.945, 60.717, 2.15, -0.5], // 2 Navi
      [1.43, 60.235, 2.68], // 3 Ruchbah
      [1.907, 63.67, 3.37, -0.5], // 4 Segin
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
  },
  {
    name: "Cygnus",
    nick: "the Swan",
    stars: [
      [20.691, 45.28, 1.25, -0.1], // 0 Deneb
      [20.37, 40.257, 2.23, 0.2], // 1 Sadr
      [20.77, 33.97, 2.48, 0.5], // 2 Gienah
      [19.75, 45.131, 2.87, -0.3], // 3 Fawaris
      [19.938, 35.083, 3.89, 0.5], // 4 eta Cygni
      [19.512, 27.96, 3.08, 0.6], // 5 Albireo
      [21.216, 30.227, 3.2, 0.4], // 6 zeta Cygni
    ],
    lines: [
      [0, 1],
      [1, 4],
      [4, 5],
      [3, 1],
      [1, 2],
      [2, 6],
    ],
  },
  {
    name: "Scorpius",
    nick: "the Scorpion",
    stars: [
      [16.49, -26.432, 1.06, 1], // 0 Antares
      [16.091, -19.806, 2.62, -0.5], // 1 Graffias
      [16.006, -22.622, 2.29, -0.5], // 2 Dschubba
      [15.981, -26.114, 2.89, -0.5], // 3 pi Scorpii
      [16.353, -25.593, 2.89, -0.5], // 4 Alniyat
      [16.598, -28.216, 2.82, -0.6], // 5 tau Scorpii
      [16.836, -34.293, 2.29, 0.6], // 6 Larawag
      [16.864, -38.048, 3.0, -0.5], // 7 mu Scorpii
      [16.91, -42.362, 3.62, 0.6], // 8 zeta Scorpii
      [17.203, -43.239, 3.33], // 9 eta Scorpii
      [17.622, -42.998, 1.86, 0.1], // 10 Sargas
      [17.793, -40.127, 2.99], // 11 iota Scorpii
      [17.708, -39.03, 2.39, -0.5], // 12 Girtab
      [17.56, -37.104, 1.62, -0.6], // 13 Shaula
      [17.513, -37.296, 2.7, -0.5], // 14 Lesath
    ],
    lines: [
      [1, 2],
      [2, 3],
      [2, 4],
      [4, 0],
      [0, 5],
      [5, 6],
      [6, 7],
      [7, 8],
      [8, 9],
      [9, 10],
      [10, 11],
      [11, 12],
      [12, 13],
      [13, 14],
    ],
  },
  {
    name: "Leo",
    nick: "the Lion",
    stars: [
      [10.14, 11.967, 1.35, -0.5], // 0 Regulus
      [10.122, 16.763, 3.5], // 1 eta Leonis
      [10.333, 19.842, 2.08, 0.6], // 2 Algieba
      [10.278, 23.417, 3.44], // 3 Adhafera
      [9.879, 26.007, 3.88, 0.5], // 4 Rasalas
      [9.764, 23.774, 2.98, 0.4], // 5 Ras Elased
      [11.235, 20.524, 2.56], // 6 Zosma
      [11.237, 15.43, 3.33], // 7 Chertan
      [11.818, 14.572, 2.13, -0.2], // 8 Denebola
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [2, 6],
      [6, 8],
      [8, 7],
      [7, 0],
      [7, 6],
    ],
  },
  {
    name: "Lyra",
    nick: "the Lyre",
    stars: [
      [18.616, 38.784, 0.03, -0.3], // 0 Vega
      [18.739, 39.67, 4.7], // 1 epsilon Lyrae, the double double
      [18.746, 37.605, 4.36], // 2 zeta Lyrae
      [18.835, 33.363, 3.5, -0.3], // 3 Sheliak
      [18.983, 32.69, 3.25, -0.4], // 4 Sulafat
      [18.908, 36.899, 4.3, 0.7], // 5 delta Lyrae
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 0],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 2],
    ],
  },
  {
    name: "Gemini",
    nick: "the Twins",
    stars: [
      [7.577, 31.888, 1.58, -0.2], // 0 Castor
      [7.755, 28.026, 1.14, 0.6], // 1 Pollux
      [6.629, 16.399, 1.93, -0.2], // 2 Alhena
      [6.732, 25.131, 2.98, 0.4], // 3 Mebsuta
      [6.383, 22.514, 2.87, 0.8], // 4 Tejat
      [6.248, 22.507, 3.3, 0.8], // 5 Propus
      [7.335, 21.982, 3.53], // 6 Wasat
      [7.069, 20.57, 3.9, 0.3], // 7 Mekbuda
      [7.186, 30.245, 4.4, 0.5], // 8 tau Geminorum
    ],
    lines: [
      [0, 1],
      [0, 8],
      [8, 3],
      [3, 4],
      [4, 5],
      [1, 6],
      [6, 7],
      [7, 2],
    ],
  },
  {
    name: "Taurus",
    nick: "the Bull",
    stars: [
      [4.599, 16.509, 0.85, 0.9], // 0 Aldebaran
      [5.438, 28.608, 1.65, -0.5], // 1 Elnath
      [5.627, 21.143, 3.0, -0.5], // 2 zeta Tauri
      [4.478, 15.871, 3.4], // 3 theta Tauri
      [4.33, 15.628, 3.65, 0.5], // 4 gamma Tauri
      [4.382, 17.543, 3.76, 0.5], // 5 delta Tauri
      [4.477, 19.18, 3.53, 0.5], // 6 epsilon Tauri
      [4.011, 12.49, 3.4, -0.5], // 7 lambda Tauri
      [3.791, 24.105, 2.87, -0.7], // 8 Alcyone, the Pleiades
      [3.819, 24.053, 3.6, -0.7], // 9 Atlas
      [3.749, 24.113, 3.7, -0.7], // 10 Electra
      [3.763, 24.368, 3.9, -0.7], // 11 Maia
      [3.773, 23.948, 4.2, -0.7], // 12 Merope
      [3.754, 24.467, 4.3, -0.7], // 13 Taygeta
    ],
    lines: [
      [2, 0],
      [0, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 1],
      [4, 7],
    ],
  },
  {
    name: "Crux",
    nick: "the Southern Cross",
    stars: [
      [12.443, -63.099, 0.77, -0.6], // 0 Acrux
      [12.795, -59.689, 1.25, -0.6], // 1 Mimosa
      [12.519, -57.113, 1.6, 1], // 2 Gacrux
      [12.253, -58.749, 2.8, -0.5], // 3 Imai
      [12.356, -60.401, 3.6, 0.6], // 4 Ginan
    ],
    lines: [
      [0, 2],
      [1, 3],
    ],
  },
  {
    name: "Pegasus",
    nick: "the Winged Horse",
    stars: [
      [23.079, 15.205, 2.48, -0.2], // 0 Markab
      [23.063, 28.083, 2.42, 0.9], // 1 Scheat
      [0.221, 15.184, 2.83, -0.5], // 2 Algenib
      [0.14, 29.091, 2.06, -0.4], // 3 Alpheratz
      [21.737, 9.875, 2.39, 0.7], // 4 Enif
      [22.691, 10.831, 3.4, -0.2], // 5 Homam
      [22.17, 6.198, 3.5], // 6 Biham
      [22.717, 30.221, 2.94, 0.5], // 7 Matar
      [22.833, 24.601, 3.5, 0.6], // 8 Sadalbari
      [22.776, 23.566, 3.95, 0.4], // 9 lambda Pegasi
    ],
    lines: [
      [0, 1],
      [1, 3],
      [3, 2],
      [2, 0],
      [0, 5],
      [5, 6],
      [6, 4],
      [1, 7],
      [1, 8],
      [8, 9],
    ],
  },
  {
    name: "Sagittarius",
    nick: "the Archer",
    stars: [
      [18.403, -34.385, 1.85, -0.2], // 0 Kaus Australis
      [18.35, -29.828, 2.7, 0.6], // 1 Kaus Media
      [18.466, -25.422, 2.8, 0.5], // 2 Kaus Borealis
      [18.921, -26.297, 2.05, -0.5], // 3 Nunki
      [19.044, -29.88, 2.6], // 4 Ascella
      [18.761, -26.991, 3.17, -0.4], // 5 phi Sagittarii
      [19.116, -27.671, 3.3, 0.6], // 6 tau Sagittarii
      [18.097, -30.424, 2.98, 0.6], // 7 Alnasl
    ],
    lines: [
      [7, 1],
      [7, 0],
      [1, 0],
      [0, 4],
      [4, 5],
      [5, 1],
      [1, 2],
      [2, 5],
      [5, 3],
      [3, 6],
      [6, 4],
    ],
  },
  {
    name: "Corona Borealis",
    nick: "the Northern Crown",
    stars: [
      [15.549, 31.359, 4.1, -0.2], // 0 theta
      [15.464, 29.106, 3.66], // 1 Nusakan
      [15.578, 26.715, 2.22, -0.3], // 2 Alphecca
      [15.712, 26.296, 3.81], // 3 gamma
      [15.827, 26.068, 4.6, 0.3], // 4 delta
      [15.96, 26.878, 4.15, 0.7], // 5 epsilon
      [16.024, 29.851, 4.98], // 6 iota
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
    ],
  },
  {
    name: "Aquila",
    nick: "the Eagle",
    stars: [
      [19.846, 8.868, 0.76, -0.1], // 0 Altair
      [19.771, 10.613, 2.72, 0.8], // 1 Tarazed
      [19.922, 6.407, 3.71, 0.5], // 2 Alshain
      [19.425, 3.115, 3.36], // 3 delta Aquilae
      [19.09, 13.863, 2.99], // 4 Okab
      [20.188, -0.821, 3.23, -0.2], // 5 theta Aquilae
      [19.104, -4.883, 3.43, -0.2], // 6 lambda Aquilae
      [19.875, 1.006, 3.9, 0.5], // 7 eta Aquilae
    ],
    lines: [
      [4, 1],
      [1, 0],
      [0, 2],
      [0, 3],
      [3, 6],
      [2, 7],
      [7, 5],
    ],
  },
  {
    name: "Canis Major",
    nick: "the Great Dog",
    stars: [
      [6.752, -16.716, -1.46, -0.3], // 0 Sirius
      [6.378, -17.956, 1.98, -0.6], // 1 Mirzam
      [7.14, -26.393, 1.83, 0.3], // 2 Wezen
      [6.977, -28.972, 1.5, -0.6], // 3 Adhara
      [7.402, -29.303, 2.45, -0.4], // 4 Aludra
      [7.05, -23.833, 3.0, -0.5], // 5 omicron-2
      [7.029, -27.934, 3.47, 0.8], // 6 sigma
      [6.339, -30.064, 3.0, -0.6], // 7 Furud
      [7.063, -15.633, 4.1, -0.5], // 8 Muliphein
      [6.936, -17.054, 4.4, -0.5], // 9 iota
    ],
    lines: [
      [1, 0],
      [0, 9],
      [9, 8],
      [0, 5],
      [5, 2],
      [2, 4],
      [2, 6],
      [6, 3],
      [3, 7],
    ],
  },
  {
    name: "Ursa Minor",
    nick: "the Little Bear",
    stars: [
      [2.53, 89.264, 1.98, 0.2], // 0 Polaris
      [17.537, 86.586, 4.35], // 1 Yildun
      [16.766, 82.037, 4.2, 0.5], // 2 epsilon
      [15.734, 77.795, 4.3], // 3 zeta
      [14.845, 74.156, 2.08, 0.8], // 4 Kochab
      [15.346, 71.834, 3.05], // 5 Pherkad
      [16.292, 75.755, 4.95], // 6 eta
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 3],
    ],
  },
  {
    name: "Boötes",
    nick: "the Herdsman",
    stars: [
      [14.261, 19.182, -0.05, 0.8], // 0 Arcturus
      [14.75, 27.074, 2.37, 0.6], // 1 Izar
      [15.258, 33.315, 3.47, 0.5], // 2 delta
      [15.032, 40.39, 3.5, 0.5], // 3 Nekkar
      [14.535, 38.308, 3.03], // 4 Seginus
      [14.531, 30.371, 3.58, 0.6], // 5 rho
      [13.911, 18.398, 2.68, 0.3], // 6 Muphrid
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 0],
      [0, 6],
    ],
  },
  {
    name: "Delphinus",
    nick: "the Dolphin",
    stars: [
      [20.661, 15.912, 3.77, -0.4], // 0 Sualocin
      [20.626, 14.595, 3.63, 0.2], // 1 Rotanev
      [20.778, 16.124, 4.27, 0.4], // 2 gamma
      [20.725, 15.075, 4.43], // 3 delta
      [20.554, 11.303, 4.03, -0.4], // 4 epsilon
    ],
    lines: [
      [4, 1],
      [1, 0],
      [0, 2],
      [2, 3],
      [3, 1],
    ],
  },
];

const RAD = Math.PI / 180;

/** The stars on a flat chart as seen looking up (north up, east on the left, y down), centred on 0, the longer
 *  side 1 long. A gnomonic projection about the stars' mean direction, so it is right near the pole too. */
export function chart(c: Constellation): [number, number][] {
  const v = c.stars.map(([ra, dec]) => {
    const a = ra * 15 * RAD;
    const d = dec * RAD;
    return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
  });
  const m = [0, 1, 2].map((k) => v.reduce((s, p) => s + p[k], 0));
  const len = Math.hypot(m[0], m[1], m[2]);
  const mid = m.map((x) => x / len);
  const ra0 = Math.atan2(mid[1], mid[0]);
  const dec0 = Math.asin(mid[2]);
  const east = [-Math.sin(ra0), Math.cos(ra0), 0];
  const north = [-Math.sin(dec0) * Math.cos(ra0), -Math.sin(dec0) * Math.sin(ra0), Math.cos(dec0)];
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const flat = v.map((p): [number, number] => {
    const k = dot(p, mid);
    return [-dot(p, east) / k, -dot(p, north) / k];
  });
  const xs = flat.map((p) => p[0]);
  const ys = flat.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1;
  return flat.map(([x, y]) => [(x - cx) / size, (y - cy) / size]);
}

/** One stroke of the pen: a line drawn from star `from` to star `to` between `start` and `end` (seconds).
 *  `lights` says it ends by lighting `to` (false when it closes a loop between two stars already lit). */
export type Stroke = { from: number; to: number; start: number; end: number; lights: boolean };
/** When each star lights (seconds from the first), the strokes, and when the last star lights. */
export type DrawPlan = { lit: number[]; strokes: Stroke[]; last: number };

/** How a constellation is drawn: a pen of light starts at its brightest star and traces the figure, lighting
 *  one star at a time (depth first, nearest neighbour first, so it reads as one hand drawing). A stroke takes
 *  longer the longer its line, a lit star holds a beat before the pen moves on, a separate piece of the figure
 *  starts on its own brightest star, and stars on no line (a cluster, say) light one after another at the end.
 *  The whole plan is stretched or squeezed to end by `budget` seconds (never slowed more than 1.5×). */
export function drawPlan(pts: [number, number][], mags: number[], lines: [number, number][], budget: number): DrawPlan {
  const n = pts.length;
  const near: number[][] = pts.map(() => []);
  for (const [a, b] of lines) {
    near[a].push(b);
    near[b].push(a);
  }
  const dist = (a: number, b: number) => Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]);
  for (let i = 0; i < n; i++) near[i].sort((a, b) => dist(i, a) - dist(i, b));
  const lit: number[] = new Array(n).fill(-1);
  const drawn = new Set<string>();
  const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const strokes: Stroke[] = [];
  let now = 0;
  const brightest = (pool: number[]) => pool.reduce((best, i) => (mags[i] < mags[best] ? i : best), pool[0]);

  const visit = (u: number) => {
    for (const v of near[u]) {
      if (drawn.has(key(u, v))) continue;
      drawn.add(key(u, v));
      const d = dist(u, v);
      if (lit[v] < 0) {
        const end = now + 0.32 + 0.55 * d;
        strokes.push({ from: u, to: v, start: now, end, lights: true });
        lit[v] = end;
        now = end + 0.24;
        visit(v);
      } else {
        const end = now + 0.26 + 0.4 * d;
        strokes.push({ from: u, to: v, start: now, end, lights: false });
        now = end + 0.1;
      }
    }
  };
  for (;;) {
    const pool = [...Array(n).keys()].filter((i) => lit[i] < 0 && near[i].length);
    if (!pool.length) break;
    const s = brightest(pool);
    if (strokes.length || lit.some((x) => x >= 0)) now += 0.35;
    lit[s] = now;
    now += 0.45;
    visit(s);
  }
  // stars on no line: a quick ripple of lights at the end
  const loose = [...Array(n).keys()].filter((i) => lit[i] < 0).sort((a, b) => mags[a] - mags[b]);
  if (loose.length) now += 0.2;
  for (const i of loose) {
    lit[i] = now;
    now += 0.2;
  }
  const last = Math.max(...lit);
  const k = last > 0 ? Math.min(1.5, budget / last) : 1;
  return {
    lit: lit.map((x) => x * k),
    strokes: strokes.map((s) => ({ ...s, start: s.start * k, end: s.end * k })),
    last: last * k,
  };
}
