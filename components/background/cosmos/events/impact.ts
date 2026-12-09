// The dinosaur asteroid: a tumbling rock crosses space while Earth rises from the bottom; it heats up
// in the air and strikes. One soft flash, a fireball, a shock ring racing over the ground and through
// the air, glowing debris thrown up and falling back, and a dust haze spreading over the planet.
import { clamp01, easeIn, easeOut, envelope, lerp, phase, rgba } from "@/lib/cosmos";
import { disc, glow, lightMode, star, starInk, TAU } from "@/components/background/cosmos/paint";
import { drawEarth, earthSetup, type EarthLook } from "@/components/background/cosmos/earth";
import { cosmicEvent } from "@/components/background/cosmos/types";

const HIT = 0.45; // when it strikes
type Rock = { jag: number[]; pits: [number, number, number][] };
type Debris = { dir: number; speed: number; life: number; size: number };
type State = { earth: EarthLook; rock: Rock; debris: Debris[]; stars: [number, number, number][] };

export const impact = cosmicEvent<State>({
  id: "impact",
  name: "Dinosaur asteroid",
  about: "An asteroid crosses space, Earth rises into view, and it strikes: fireball, shock ring and dust.",
  ms: 18000,
  setup: (rand) => ({
    earth: earthSetup(rand),
    rock: {
      jag: Array.from({ length: 12 }, () => 0.72 + rand() * 0.4),
      pits: Array.from({ length: 4 }, () => [rand() - 0.5, rand() - 0.5, 0.12 + rand() * 0.16]),
    },
    debris: Array.from({ length: 240 }, () => ({
      dir: (rand() - 0.5) * 2.6,
      speed: 0.12 + rand() ** 1.5 * 0.5,
      life: 0.15 + rand() * 0.3,
      size: 0.8 + rand() * 2.2,
    })),
    stars: Array.from({ length: 60 }, () => [rand(), rand() * 0.7, 0.5 + rand() * 1.2]),
  }),
  draw: (ctx, t, st, s) => {
    const { w, h, dark, sec } = st;
    const a = envelope(t, 0.05, 0.1);
    const ER = Math.max(w, h) * 0.6;
    const rise = easeOut(phase(t, 0.08, HIT - 0.03));
    const sink = easeIn(phase(t, 0.88, 1));
    const cx = w * 0.5;
    const cy = h + ER * lerp(1.15, 0.58, rise) + ER * 0.5 * sink;
    const restY = h + ER * 0.58; // where Earth settles: the asteroid aims at that spot
    const hitAng = -Math.PI / 2 + 0.2;
    const ix = cx + ER * Math.cos(hitAng);
    const iy = restY + ER * Math.sin(hitAng) + (cy - restY); // follows Earth as it sinks at the end
    const nx = Math.cos(hitAng);
    const ny = Math.sin(hitAng);

    // a few stars so the rock reads as moving through space
    for (const [sx, sy, r] of s.stars)
      star(ctx, sx * w, sy * h, r, starInk(dark), a * 0.6 * (0.6 + 0.4 * Math.sin(sec * 2 + sx * 40)));

    drawEarth(ctx, cx, cy, ER, sec * 0.03, s.earth, { alpha: a });

    // the asteroid on its way in
    if (t < HIT) {
      const u = phase(t, 0, HIT) ** 1.7;
      const sx0 = w * 0.06;
      const sy0 = h * 0.08;
      const ctlx = w * 0.42;
      const ctly = h * 0.02;
      const bx = (1 - u) ** 2 * sx0 + 2 * (1 - u) * u * ctlx + u * u * ix;
      const by = (1 - u) ** 2 * sy0 + 2 * (1 - u) * u * ctly + u * u * iy;
      const dx = 2 * (1 - u) * (ctlx - sx0) + 2 * u * (ix - ctlx);
      const dy = 2 * (1 - u) * (ctly - sy0) + 2 * u * (iy - ctly);
      const dl = Math.hypot(dx, dy) || 1;
      const heat = phase(t, HIT - 0.09, HIT);
      const size = Math.min(w, h) * lerp(0.012, 0.026, u);
      // trail: dust early, burning plasma in the air
      const len = size * lerp(6, 26, heat);
      const tx = bx - (dx / dl) * len;
      const ty = by - (dy / dl) * len;
      const tail = ctx.createLinearGradient(bx, by, tx, ty);
      tail.addColorStop(0, rgba(heat > 0.05 ? "#fff1c2" : dark ? "#9aa6b8" : "#6b7280", a * lerp(0.35, 0.9, heat)));
      tail.addColorStop(0.3, rgba(heat > 0.05 ? "#ff8a2a" : dark ? "#9aa6b8" : "#6b7280", a * lerp(0.15, 0.6, heat)));
      tail.addColorStop(1, rgba("#ff5a1a", 0));
      lightMode(ctx, dark);
      ctx.strokeStyle = tail;
      ctx.lineCap = "round";
      ctx.lineWidth = size * lerp(0.9, 1.6, heat);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      if (heat > 0) glow(ctx, bx, by, size * 4, "#ffb347", heat * 0.8 * a);
      ctx.globalCompositeOperation = "source-over";
      // the rock itself, tumbling
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(sec * 0.9);
      ctx.beginPath();
      s.rock.jag.forEach((j, k) => {
        const an = (k / s.rock.jag.length) * TAU;
        const px = Math.cos(an) * size * j;
        const py = Math.sin(an) * size * j * 0.85;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      const body = ctx.createLinearGradient(-size, -size, size, size);
      body.addColorStop(0, heat > 0.5 ? "#c9784a" : "#8a7d6e");
      body.addColorStop(1, "#2f2924");
      ctx.globalAlpha = a;
      ctx.fillStyle = body;
      ctx.fill();
      for (const [px, py, pr] of s.rock.pits) disc(ctx, px * size, py * size, pr * size, "rgba(20,16,12,0.45)");
      ctx.restore();
      return;
    }

    const k = (t - HIT) / (1 - HIT); // 0 at the strike, 1 at the end
    const tau = (t - HIT) * 18; // seconds since the strike (at normal speed)

    // dust haze spreading over the planet from the strike
    const dust = easeOut(phase(t, HIT + 0.04, 0.92));
    if (dust > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, ER * 1.04, 0, TAU);
      ctx.clip();
      const g = ctx.createRadialGradient(ix, iy, 0, ix, iy, ER * 2.4 * dust);
      g.addColorStop(0, rgba("#3b2a1f", 0.75 * a));
      g.addColorStop(0.55, rgba("#4a3a2c", 0.5 * a));
      g.addColorStop(1, rgba("#4a3a2c", 0));
      ctx.fillStyle = g;
      ctx.fillRect(cx - ER * 1.1, cy - ER * 1.1, ER * 2.2, ER * 2.2);
      ctx.restore();
    }

    lightMode(ctx, dark);
    // shock ring racing over the ground, and one through the air
    const ring = easeOut(phase(t, HIT, HIT + 0.3));
    if (ring < 1) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, ER, 0, TAU);
      ctx.clip();
      ctx.translate(ix, iy);
      ctx.rotate(hitAng + Math.PI / 2);
      ctx.strokeStyle = rgba("#ffb35c", (1 - ring) * 0.85 * a);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, ER * 1.3 * ring, ER * 0.28 * ring, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = rgba(dark ? "#ffffff" : "#ffcf8a", (1 - ring) * 0.35 * a);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ix, iy, ER * 0.9 * ring, 0, TAU);
      ctx.stroke();
    }

    // the fireball, and the ground still burning after it
    const fire = easeOut(phase(t, HIT, HIT + 0.1)) * (1 - phase(t, HIT + 0.12, 0.8));
    glow(ctx, ix, iy, ER * 0.22 * (0.4 + fire), "#ff9a3c", 0.9 * fire * a);
    glow(ctx, ix, iy, ER * 0.08, "#fff3c4", 0.9 * fire * a);
    glow(ctx, ix, iy, ER * 0.12, "#ff5a1a", 0.5 * (1 - k) * a);

    // debris thrown up, cooling from white to red to grey, falling back
    for (const d of s.debris) {
      const f = clamp01(k / d.life);
      if (f >= 1) continue;
      const ang = hitAng + d.dir;
      const out = (ER * d.speed * (1 - Math.exp(-tau * 1.4))) / 1.4;
      const drop = 0.5 * ER * 0.05 * tau * tau;
      const px = ix + Math.cos(ang) * out - nx * drop;
      const py = iy + Math.sin(ang) * out - ny * drop;
      const col = f < 0.15 ? "#fff3b0" : f < 0.45 ? "#ff9a3c" : f < 0.7 ? "#c2411c" : "#6b5a4e";
      ctx.fillStyle = rgba(col, (1 - f) * a);
      ctx.fillRect(px, py, d.size, d.size);
    }
    ctx.globalCompositeOperation = "source-over";

    // one soft flash at the moment of impact (no strobing)
    const flash = phase(t, HIT, HIT + 0.006) * (1 - phase(t, HIT + 0.006, HIT + 0.09));
    if (flash > 0) {
      ctx.fillStyle = rgba(dark ? "#fff4dc" : "#ffffff", flash * 0.4 * a);
      ctx.fillRect(0, 0, w, h);
      glow(ctx, ix, iy, Math.max(w, h) * 0.5, "#fff1c9", flash * 0.6 * a);
    }
  },
});
