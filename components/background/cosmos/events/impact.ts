// The dinosaur asteroid, as it was in V1 (components/Cosmos.tsx in the "V1" commit), redrawn on the 2D layer as
// a function of progress so it can be paused and scrubbed. Same layers, sizes and timings: the room dims, stars
// fall past as the camera starts to fall, Earth rises from the bottom, and a glowing rock with a fiery
// trail comes in from the top left, growing as it nears. At the strike: a flash, the scene shakes, a fireball,
// a dust cloud rising, three flat shock rings, debris thrown up and falling, and a glow on the ground.
// Refined on top of V1: a jagged, cratered, slowly turning rock whose leading edge glows hotter as it nears; a
// tapered, flickering flame for a trail with a white-hot core and embers shed behind it; Earth drawn with the
// shared 2D Earth (cosmos/earth.ts: lands, clouds, air) instead of V1's plain blue one, its air glowing where the
// rock will hit; a white-hot core in the fireball, smaller puffs round the dust cloud, and short streaks behind
// the flying debris.
import { clamp01, lerp, rgba } from "@/lib/cosmos";
import { drawEarth, earthSetup, type EarthLook } from "@/components/background/cosmos/earth";
import { cosmicEvent } from "@/components/background/cosmos/types";

const TOT = 11800; // ms
const HIT = 7200; // ms: the strike
const ROCK_FROM = 1200; // ms: the rock sets off

type Star = { x: number; y: number; dur: number; delay: number };
type Bit = { w: number; h: number; color: string; sp: number; up: number; land: number; dur: number };
type Ember = { at: number; off: number; size: number };
type Puff = { ox: number; oy: number; r: number; delay: number };
type State = {
  jag: number[]; // the rock's outline: radius at evenly spaced angles
  pits: [number, number, number][]; // craters: x, y, radius (in the rock's 38px frame)
  embers: Ember[];
  earth: EarthLook;
  puffs: Puff[];
  ix: number; // the strike point, as shares of the screen
  sx: number; // where the rock starts (share of the width; it starts 80px above the top)
  stars: Star[];
  shake: [number, number][];
  bits: Bit[];
};

/** CSS cubic-bezier timing: progress x (0..1) → eased progress. */
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (at(x1, x2, mid) < x) lo = mid;
      else hi = mid;
    }
    return at(y1, y2, (lo + hi) / 2);
  };
}
const easeOutCss = bezier(0, 0, 0.58, 1);
const easeInCss = bezier(0.42, 0, 1, 1);
const rockEase = bezier(0.5, 0, 0.85, 0.55);
const ringEase = bezier(0.1, 0.7, 0.3, 1);

/** Progress of a CSS animation that starts at `delay` ms and lasts `dur` ms, at time `ms` (null when not running). */
const local = (ms: number, delay: number, dur: number) => {
  const p = (ms - delay) / dur;
  return p < 0 || p > 1 ? null : p;
};
/** Linear keyframes: values at offsets, read at progress p. */
function keys(p: number, frames: [number, number][]) {
  for (let i = 1; i < frames.length; i++) {
    const [o0, v0] = frames[i - 1];
    const [o1, v1] = frames[i];
    if (p <= o1) return lerp(v0, v1, o1 > o0 ? (p - o0) / (o1 - o0) : 1);
  }
  return frames[frames.length - 1][1];
}

/** A soft round glow like a CSS box-shadow round a circle of radius r: `spread` out, blurred by `blur`. */
function shadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  spread: number,
  blur: number,
  color: string,
  a: number,
) {
  const outer = r + spread + blur / 2;
  if (!(a > 0 && outer > 0)) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, outer);
  g.addColorStop(0, rgba(color, a));
  g.addColorStop(clamp01((r + spread - blur / 2) / outer), rgba(color, a));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - outer, y - outer, outer * 2, outer * 2);
}

export const impact = cosmicEvent<State>({
  id: "impact",
  name: "Dinosaur asteroid",
  about:
    "The room dims, Earth rises, and a burning asteroid comes in and strikes: flash, shake, fireball, shock rings and dust.",
  ms: TOT,
  setup: (rand) => {
    const r = (a: number, b: number) => a + rand() * (b - a);
    return {
      jag: Array.from({ length: 14 }, () => r(0.8, 1.12)),
      pits: Array.from({ length: 5 }, () => [r(-9, 9), r(-9, 9), r(2, 4.5)]),
      embers: Array.from({ length: 26 }, () => ({ at: rand(), off: r(-1, 1), size: r(1.5, 3.2) })),
      earth: earthSetup(rand),
      puffs: Array.from({ length: 4 }, () => ({ ox: r(-130, 130), oy: r(-60, 40), r: r(70, 120), delay: r(150, 700) })),
      ix: r(0.42, 0.58),
      sx: r(0.1, 0.25),
      stars: Array.from({ length: 70 }, () => ({ x: rand(), y: r(-0.2, 0.8), dur: r(5000, HIT), delay: r(0, 2500) })),
      shake: Array.from({ length: 14 }, (_, i) =>
        i === 13 ? [0, 0] : [r(-16, 16) * (1 - i / 14), r(-16, 16) * (1 - i / 14)],
      ),
      bits: Array.from({ length: 46 }, (_, i) => ({
        w: r(4, 9),
        h: r(4, 9),
        color: ["#ffd27a", "#ff7a3a", "#ffffff", "#b9a894"][i % 4],
        sp: r(-1, 1),
        up: r(140, 520),
        land: r(0, 120),
        dur: r(2400, 4200),
      })),
    };
  },
  draw: (ctx, t, st, s) => {
    const { w, h, dark, sec } = st;
    const T = t * TOT; // ms since the start
    const k = dark ? 1 : 0.85;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const ix = w * s.ix;
    const iy = h * 0.74;
    const sx = w * s.sx;
    const sy = -80;
    const dx = ix - sx;
    const dy = iy - sy;

    // the scene shakes for 1.9 s after the strike
    const shake = local(T, HIT, 1900);
    if (shake !== null) {
      const x = shake * 13;
      const i = Math.min(12, Math.floor(x));
      const f = x - i;
      ctx.translate(lerp(s.shake[i][0], s.shake[i + 1][0], f), lerp(s.shake[i][1], s.shake[i + 1][1], f));
    }

    // the room dims
    ctx.fillStyle = rgba(
      "#030510",
      0.7 *
        keys(t, [
          [0, 0],
          [0.1, k],
          [0.86, k],
          [1, 0],
        ]),
    );
    ctx.fillRect(-40, -40, w + 80, h + 80);

    // stars fall past as the camera starts to fall
    for (const p of s.stars) {
      const q = local(T, p.delay, p.dur);
      if (q === null) continue;
      const e = easeInCss(q);
      const a = keys(e, [
        [0, 0],
        [0.2, k],
        [1, 0],
      ]);
      const sc = lerp(0.6, 2.2, e);
      const x = p.x * w;
      const y = p.y * h + h * 0.5 * e;
      shadow(ctx, x, y, 1.5 * sc, 1 * sc, 5 * sc, "#ffffff", 0.8 * a);
      ctx.fillStyle = rgba("#ffffff", a);
      ctx.beginPath();
      ctx.arc(x, y, 1.5 * sc, 0, Math.PI * 2);
      ctx.fill();
    }

    // Earth rises into view, holds, and sinks at the end
    const E = Math.max(w * 1.7, 1400);
    const R = E / 2;
    const lift = keys(easeOutCss(t), [
      [0, 0.62 * h],
      [0.55, 0],
      [0.87, 0],
      [1, 0.62 * h],
    ]);
    const ex = w / 2;
    const ey = iy + lift + R; // its centre
    drawEarth(ctx, ex, ey, R, sec * 0.03, s.earth);
    // its air starts to glow where the rock will hit
    const warn = Math.max(0, Math.min(1, (T - (HIT - 1600)) / 1600)) ** 2;
    if (warn > 0 && T < HIT) {
      ctx.save();
      ctx.translate(ix, iy);
      ctx.scale(190, 34);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, rgba("#ffb060", 0.7 * warn));
      g.addColorStop(1, rgba("#ff6a2a", 0));
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }

    // the asteroid with the camera riding along: it grows as it comes in
    const rq = local(T, ROCK_FROM, HIT - ROCK_FROM);
    if (rq !== null && T < HIT) {
      const e = rockEase(rq);
      const a = keys(e, [
        [0, 0],
        [0.04, 1],
        [1, 1],
      ]);
      const sc = lerp(0.3, 3, e);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(sx + dx * e, sy + dy * e);
      ctx.scale(sc, sc);
      const ang = Math.atan2(dy, dx);
      const heat = e ** 1.5; // hotter as it nears
      // the trail: a tapered flame pointing back along its path, flickering, with a white-hot core
      const L = 520 * (0.96 + 0.04 * Math.sin(sec * 13) + 0.02 * Math.sin(sec * 31));
      ctx.save();
      ctx.rotate(ang);
      ctx.filter = `blur(${3 * sc * dpr}px)`;
      const flame = (len: number, half: number, stops: [number, string][]) => {
        const g = ctx.createLinearGradient(-len, 0, 0, 0);
        for (const [o, c] of stops) g.addColorStop(o, c);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(4, -half);
        ctx.quadraticCurveTo(-len * 0.3, -half * 0.95, -len, 0);
        ctx.quadraticCurveTo(-len * 0.3, half * 0.95, 4, half);
        ctx.quadraticCurveTo(half * 0.9, 0, 4, -half);
        ctx.fill();
      };
      flame(L, 17, [
        [0, "rgba(255,120,30,0)"],
        [0.55, "rgba(255,120,30,0.55)"],
        [1, "rgba(255,240,170,0.98)"],
      ]);
      flame(L * 0.45, 7, [
        [0, "rgba(255,250,220,0)"],
        [1, `rgba(255,252,235,${0.5 + 0.45 * heat})`],
      ]);
      ctx.restore();
      // embers shed behind it, drifting off the trail as they cool
      ctx.save();
      ctx.rotate(ang);
      for (const m of s.embers) {
        const f = (m.at + sec * 0.7) % 1;
        const x = -L * (0.08 + 0.85 * f);
        const y = m.off * (8 + 30 * f) + Math.sin(sec * 3 + m.at * 20) * 3 * f;
        ctx.fillStyle = rgba(f < 0.35 ? "#ffe6a0" : "#ff7a3a", 0.9 * (1 - f));
        ctx.beginPath();
        ctx.arc(x, y, m.size * (1 - 0.5 * f), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      // its glow
      shadow(ctx, 0, 0, 19, 30, 90, "#ff5a1e", 0.5);
      shadow(ctx, 0, 0, 19, 12, 34, "#ff963c", 0.85);
      // the rock: jagged and cratered, turning slowly, lit from the upper left
      const spin = sec * 0.6;
      const outline = () => {
        ctx.beginPath();
        s.jag.forEach((j, i) => {
          const an = (i / s.jag.length) * Math.PI * 2 + spin;
          const x = Math.cos(an) * 19 * j;
          const y = Math.sin(an) * 18 * j;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.closePath();
      };
      outline();
      const body = ctx.createRadialGradient(-5.7, -7.6, 0, -5.7, -7.6, 36.3);
      body.addColorStop(0, "#b9a894");
      body.addColorStop(0.55, "#6a5646");
      body.addColorStop(1, "#2c211a");
      ctx.fillStyle = body;
      ctx.fill();
      ctx.save();
      outline();
      ctx.clip();
      for (const [px, py, pr] of s.pits) {
        const x = px * Math.cos(spin) - py * Math.sin(spin);
        const y = px * Math.sin(spin) + py * Math.cos(spin);
        ctx.fillStyle = "rgba(225,205,180,0.22)"; // the lit far rim
        ctx.beginPath();
        ctx.arc(x + pr * 0.25, y + pr * 0.25, pr, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(26,18,12,0.55)";
        ctx.beginPath();
        ctx.arc(x, y, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      // its leading edge glowing hot
      const hx = Math.cos(ang) * 16;
      const hy = Math.sin(ang) * 16;
      const hot = ctx.createRadialGradient(hx, hy, 0, hx, hy, 26);
      hot.addColorStop(0, rgba("#fff0c0", 0.9 * heat));
      hot.addColorStop(0.35, rgba("#ff8a2a", 0.7 * heat));
      hot.addColorStop(1, rgba("#ff5a1a", 0));
      ctx.fillStyle = hot;
      ctx.fillRect(-30, -30, 60, 60);
      ctx.restore();
      ctx.restore();
    }

    if (T < HIT) return;

    // the flash
    const fq = local(T, HIT, 1500);
    if (fq !== null) {
      ctx.fillStyle = rgba(
        "#fff4e0",
        0.95 *
          k *
          keys(easeOutCss(fq), [
            [0, 0],
            [0.12, 1],
            [1, 0],
          ]),
      );
      ctx.fillRect(-40, -40, w + 80, h + 80);
    }

    // the fireball
    const bq = local(T, HIT, 3200);
    if (bq !== null) {
      const e = easeOutCss(bq);
      const a = keys(e, [
        [0, 1],
        [0.3, 1],
        [1, 0],
      ]);
      const r =
        210 *
        keys(e, [
          [0, 0.2],
          [0.3, 1.8],
          [1, 2.8],
        ]);
      const reach = r * Math.SQRT2;
      const g = ctx.createRadialGradient(ix, iy - 80, 0, ix, iy - 80, reach);
      g.addColorStop(0, rgba("#fff6c8", a));
      g.addColorStop(0.35, rgba("#ffa13a", a));
      g.addColorStop(0.6, rgba("#ff3c14", 0.6 * a));
      g.addColorStop(0.72, rgba("#ff3c14", 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ix, iy - 80, r, 0, Math.PI * 2);
      ctx.fill();
      // a white-hot core that burns out first
      const core = (1 - Math.min(1, bq / 0.4)) * a;
      if (core > 0) {
        const cr = r * 0.4;
        const c = ctx.createRadialGradient(ix, iy - 60, 0, ix, iy - 60, cr);
        c.addColorStop(0, rgba("#ffffff", core));
        c.addColorStop(1, rgba("#fff6c8", 0));
        ctx.fillStyle = c;
        ctx.fillRect(ix - cr, iy - 60 - cr, cr * 2, cr * 2);
      }
    }

    // the dust cloud rising, with smaller puffs boiling round it
    const cloud = (x: number, y0: number, r0: number, delay: number) => {
      const q = local(T, HIT + delay, 5600 - delay);
      if (q === null) return;
      const e = easeOutCss(q);
      const a = keys(e, [
        [0, 0],
        [0.2, 0.9],
        [1, 0],
      ]);
      const r = r0 * lerp(0.4, 2.6, e);
      const cy = y0 - 260 * e;
      const g = ctx.createRadialGradient(x, cy, 0, x, cy, r * Math.SQRT2);
      // soft all the way to its edge, so it needs no blur filter (a blur this big drops frames)
      g.addColorStop(0, rgba("#5a3c30", 0.85 * a));
      g.addColorStop(0.5, rgba("#281c18", 0.5 * a));
      g.addColorStop(0.62, rgba("#281c18", 0.2 * a));
      g.addColorStop(0.72, rgba("#281c18", 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, cy, r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const p of s.puffs) cloud(ix + p.ox, iy - 160 + p.oy, p.r, p.delay);
    cloud(ix, iy - 160, 180, 0);

    // three flat shock rings
    [0, 300, 650].forEach((d, i) => {
      const q = local(T, HIT + d, 3200);
      if (q === null) return;
      const e = ringEase(q);
      const sc = lerp(0.2, 22 + i * 5, e);
      const bw = 4 - i;
      ctx.save();
      ctx.globalAlpha = 1 - e;
      ctx.translate(ix, iy);
      ctx.scale(sc, sc);
      ctx.beginPath();
      ctx.ellipse(0, 0, 60 - bw / 2, 14 - bw / 2, 0, 0, Math.PI * 2);
      // its glow: a few wide, faint strokes (a canvas shadow this big costs far too much every frame)
      for (const [extra, glowA] of [
        [22, 0.12],
        [12, 0.22],
        [5, 0.35],
      ]) {
        ctx.strokeStyle = rgba("#ff963c", glowA);
        ctx.lineWidth = bw + extra;
        ctx.stroke();
      }
      ctx.strokeStyle = ["#fff3c0", "#ffb04a", "#ff6a3a"][i];
      ctx.lineWidth = bw;
      ctx.stroke();
      ctx.restore();
    });

    // debris thrown up, then falling away, each piece trailing a short streak
    const bitAt = (b: Bit, q: number) => {
      const e = easeOutCss(q);
      if (e <= 0.4) return { x: b.sp * 360 * (e / 0.4), y: -b.up * (e / 0.4), a: 1 };
      const f = easeInCss((e - 0.4) / 0.6);
      return { x: lerp(b.sp * 360, b.sp * 560, f), y: lerp(-b.up, b.land, f), a: 1 - f };
    };
    ctx.lineCap = "round";
    for (const b of s.bits) {
      const q = local(T, HIT, b.dur);
      if (q === null) continue;
      const now = bitAt(b, q);
      const was = bitAt(b, Math.max(0, q - 0.035));
      const px = ix + now.x + b.w / 2;
      const py = iy + now.y + b.h / 2;
      ctx.strokeStyle = rgba("#ffb060", 0.45 * now.a);
      ctx.lineWidth = Math.min(b.w, b.h) * 0.7;
      ctx.beginPath();
      ctx.moveTo(ix + was.x + b.w / 2, iy + was.y + b.h / 2);
      ctx.lineTo(px, py);
      ctx.stroke();
      shadow(ctx, px, py, Math.max(b.w, b.h) / 2, 3, 12, "#ff963c", 0.85 * now.a);
      ctx.fillStyle = rgba(b.color, now.a);
      ctx.beginPath();
      ctx.roundRect(px - b.w / 2, py - b.h / 2, b.w, b.h, Math.min(b.w, b.h) * 0.4);
      ctx.fill();
    }

    // the glow on the ground
    const gq = local(T, HIT, 4300);
    if (gq !== null) {
      const a = keys(gq, [
        [0, 1],
        [0.5, 0.8],
        [1, 0],
      ]);
      const sc = lerp(1, 1.6, gq);
      ctx.save();
      ctx.translate(ix, iy);
      ctx.scale(120 * sc, 20 * sc);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.SQRT2);
      g.addColorStop(0, rgba("#ff8c32", 0.95 * a));
      g.addColorStop(0.35, rgba("#ff8c32", 0.6 * a));
      g.addColorStop(0.7, rgba("#ff8c32", 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  },
});
