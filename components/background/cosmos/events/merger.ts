// Two dead stars merge: a pair of neutron stars circle each other faster and closer, sending out ripples in
// space (gravitational waves) that make the stars around them wobble, and a two-armed spiral of waves; they
// merge in a soft orange glow (a kilonova) and one last ripple rolls out.
import { clamp01, envelope, phase, rgba } from "@/lib/cosmos";
import { glow, lightMode, star, starInk, TAU } from "@/components/background/cosmos/paint";
import { cosmicEvent } from "@/components/background/cosmos/types";

const MERGE = 0.6; // when they touch
const TURNS = 64; // radians turned on the way in
type State = { stars: [number, number, number, number][] };

/** How far apart (0..1 of the start) and how far round they are at progress t. */
function orbit(t: number) {
  const x = Math.min(t / MERGE, 1);
  const left = 1 - x;
  return { sep: left ** 0.25, angle: TURNS * (1 - left ** 0.625) };
}

export const merger = cosmicEvent<State>({
  id: "merger",
  name: "Stars merge",
  about: "Two dead stars spiral together, rippling space and the stars around them, then merge.",
  ms: 16000,
  setup: (rand) => ({
    stars: Array.from({ length: 240 }, () => [rand(), rand(), 0.5 + rand() * 1.3, rand() * 10]),
  }),
  draw: (ctx, t, st, s) => {
    const { w, h, dark, sec } = st;
    const a = envelope(t, 0.1, 0.12);
    const cx = w * 0.64;
    const cy = h * 0.4;
    const A0 = Math.min(w, h) * 0.07;
    const speed = Math.hypot(w, h) / 2.4; // ripples cross the screen in about 2.4 s
    const dur = 16;
    const now = orbit(t);
    // strength (0..1) of the waves that left at time tt: stronger as they close in, ringing down after the merge
    const strength = (tt: number) => {
      if (tt < 0) return 0;
      if (tt <= MERGE) return 0.04 + 0.96 * (0.12 / Math.max(0.12, orbit(tt).sep)) ** 2;
      return Math.exp(-(tt - MERGE) * 40);
    };
    const ink = starInk(dark);
    // the stars wobble as the ripples pass
    for (const [x, y, r, ph] of s.stars) {
      const px = x * w;
      const py = y * h;
      const dx = px - cx;
      const dy = py - cy;
      const d = Math.hypot(dx, dy) || 1;
      const back = t - d / speed / dur;
      const amp = strength(back) * 16 * Math.min(1, 140 / d) ** 0.5;
      const push = amp * Math.cos(2 * Math.atan2(dy, dx) - 2 * orbit(back).angle);
      star(ctx, px + (dx / d) * push, py + (dy / d) * push, r, ink, a * (0.55 + 0.35 * Math.sin(sec * 1.7 + ph)));
    }
    lightMode(ctx, dark);
    // the two-armed spiral of waves
    ctx.lineWidth = 1.4;
    for (const arm of [0, Math.PI]) {
      let prev: [number, number] | null = null;
      for (let d = A0 * 0.6; d < Math.hypot(w, h); d += 6) {
        const back = t - d / speed / dur;
        const str = strength(back);
        if (str <= 0) break;
        const ang = orbit(back).angle + arm;
        const p: [number, number] = [cx + Math.cos(ang) * d, cy + Math.sin(ang) * d];
        if (prev) {
          ctx.strokeStyle = rgba(dark ? "#9ec4ff" : "#3a5fc8", clamp01(0.12 + str * 0.7) * a * Math.min(1, 300 / d));
          ctx.beginPath();
          ctx.moveTo(prev[0], prev[1]);
          ctx.lineTo(p[0], p[1]);
          ctx.stroke();
        }
        prev = p;
      }
    }
    // the last ripple after the merge
    const ring = phase(t, MERGE, MERGE + 0.25);
    if (ring > 0 && ring < 1) {
      ctx.strokeStyle = rgba(dark ? "#d6e6ff" : "#3a5fc8", (1 - ring) * 0.5 * a);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, ring * Math.hypot(w, h) * 0.6, 0, TAU);
      ctx.stroke();
    }
    // the pair, then the kilonova
    if (t < MERGE) {
      const sep = (now.sep * A0) / 2;
      for (const side of [0, Math.PI]) {
        const x = cx + Math.cos(now.angle + side) * sep;
        const y = cy + Math.sin(now.angle + side) * sep;
        glow(ctx, x, y, 16, dark ? "#cfe0ff" : "#3a62d8", 0.9 * a);
        glow(ctx, x, y, 4, "#ffffff", a);
      }
    }
    const nova = phase(t, MERGE, MERGE + 0.03) * (1 - phase(t, MERGE + 0.05, 0.95));
    glow(ctx, cx, cy, A0 * 2.6, dark ? "#ff9a4a" : "#d0621a", 0.75 * nova * a);
    glow(ctx, cx, cy, A0 * 0.8, "#fff1d6", 0.8 * nova * a);
    ctx.globalCompositeOperation = "source-over";
  },
});
