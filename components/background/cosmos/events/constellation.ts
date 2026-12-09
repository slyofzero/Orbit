// A constellation: its stars twinkle on one by one, lines join them up, its name fades in, then it all fades.
// One of a few well-known star patterns is picked each time.
import { envelope, lerp, phase, rgba } from "@/lib/cosmos";
import { glow, lightMode, star, starInk } from "@/components/background/cosmos/paint";
import { cosmicEvent } from "@/components/background/cosmos/types";

/** Stars as [x, y, brightness 0..1] in a unit box (east on the left, as seen in the sky), and the lines. */
type Pattern = { name: string; stars: [number, number, number][]; lines: [number, number][]; wide: number };

const PATTERNS: Pattern[] = [
  {
    name: "Orion",
    wide: 0.8,
    stars: [
      [0.18, 0.12, 1],
      [0.62, 0.17, 0.75],
      [0.42, 0.0, 0.45],
      [0.33, 0.52, 0.75],
      [0.42, 0.49, 0.8],
      [0.5, 0.46, 0.7],
      [0.28, 0.9, 0.7],
      [0.72, 0.86, 1],
    ],
    lines: [
      [0, 2],
      [2, 1],
      [0, 3],
      [1, 5],
      [3, 4],
      [4, 5],
      [3, 6],
      [5, 7],
    ],
  },
  {
    name: "Big Dipper",
    wide: 1,
    stars: [
      [0.0, 0.28, 0.8],
      [0.17, 0.18, 0.8],
      [0.31, 0.2, 0.85],
      [0.46, 0.28, 0.5],
      [0.5, 0.52, 0.7],
      [0.8, 0.54, 0.75],
      [0.82, 0.25, 0.9],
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
    name: "Cassiopeia",
    wide: 1,
    stars: [
      [0.0, 0.32, 0.7],
      [0.24, 0.7, 0.75],
      [0.5, 0.42, 0.85],
      [0.75, 0.72, 0.8],
      [1.0, 0.25, 0.65],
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
    wide: 0.85,
    stars: [
      [0.5, 0.0, 1],
      [0.5, 0.34, 0.8],
      [0.47, 0.62, 0.5],
      [0.44, 1.0, 0.7],
      [0.1, 0.52, 0.65],
      [0.88, 0.22, 0.65],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [4, 1],
      [1, 5],
    ],
  },
  {
    name: "Scorpius",
    wide: 0.8,
    stars: [
      [0.08, 0.0, 0.6],
      [0.04, 0.16, 0.65],
      [0.1, 0.32, 0.6],
      [0.3, 0.3, 1],
      [0.4, 0.46, 0.6],
      [0.44, 0.62, 0.6],
      [0.5, 0.78, 0.6],
      [0.62, 0.92, 0.6],
      [0.78, 0.96, 0.65],
      [0.9, 0.86, 0.8],
      [0.86, 0.72, 0.7],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [1, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 8],
      [8, 9],
      [9, 10],
    ],
  },
];

type State = { pattern: Pattern; spot: [number, number]; ph: number[] };

export const constellation = cosmicEvent<State>({
  id: "constellation",
  name: "Constellation",
  about: "Stars twinkle on one by one, lines join them into a known pattern, and its name appears.",
  ms: 15000,
  setup: (rand) => {
    const pattern = PATTERNS[Math.floor(rand() * PATTERNS.length)];
    const spots: [number, number][] = [
      [0.56, 0.12],
      [0.62, 0.3],
      [0.08, 0.14],
    ];
    return { pattern, spot: spots[Math.floor(rand() * spots.length)], ph: pattern.stars.map(() => rand() * 10) };
  },
  draw: (ctx, t, st, s) => {
    const { w, h, dark, sec } = st;
    const a = envelope(t, 0.001, 0.15);
    const size = Math.min(w, h) * 0.42;
    const ox = s.spot[0] * w;
    const oy = s.spot[1] * h;
    const p = s.pattern;
    const at = (i: number): [number, number] => [ox + p.stars[i][0] * size * p.wide, oy + p.stars[i][1] * size];
    const ink = starInk(dark);
    const line = dark ? "#9ec4ff" : "#3a5fc8";
    lightMode(ctx, dark);
    // lines draw themselves one after another
    ctx.lineWidth = 1.3;
    ctx.lineCap = "round";
    p.lines.forEach(([i, j], n) => {
      const start = lerp(0.3, 0.58, n / p.lines.length);
      const f = phase(t, start, start + 0.28 / p.lines.length + 0.02);
      if (f <= 0) return;
      const [x0, y0] = at(i);
      const [x1, y1] = at(j);
      ctx.strokeStyle = rgba(line, 0.55 * a);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(lerp(x0, x1, f), lerp(y0, y1, f));
      ctx.stroke();
    });
    // stars twinkle on one by one
    p.stars.forEach(([, , b], i) => {
      const on = phase(t, 0.04 + (i / p.stars.length) * 0.24, 0.1 + (i / p.stars.length) * 0.24);
      if (on <= 0) return;
      const [x, y] = at(i);
      const pop = 1 + 0.8 * (1 - on) * on * 4; // a little burst as it appears
      const tw = 0.8 + 0.2 * Math.sin(sec * 2 + s.ph[i]);
      glow(ctx, x, y, 10 + b * 10, ink, 0.35 * on * a * tw);
      star(ctx, x, y, (0.9 + b * 1.3) * pop, ink, on * a * tw);
    });
    ctx.globalCompositeOperation = "source-over";
    // the name
    const name = phase(t, 0.55, 0.68);
    if (name > 0) {
      const ys = p.stars.map(([, y]) => y);
      const bottom = oy + Math.max(...ys) * size + 34;
      ctx.font = `600 ${Math.round(Math.max(14, size * 0.07))}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = rgba(line, 0.8 * name * a);
      ctx.fillText(p.name.toUpperCase().split("").join(" "), ox + size * p.wide * 0.5, bottom);
    }
  },
});
