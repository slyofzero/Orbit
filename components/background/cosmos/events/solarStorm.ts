// Solar storm into northern lights: a loop of fire rises off the Sun's edge and snaps, a cloud of particles
// flies at a small Earth, its magnetic field lights up and bends the cloud around it, green rings glow at the
// poles, and then the northern lights fill the sky.
import { easeInOut, easeOut, fade, FADE_IN, lerp, phase, rgba } from "@/lib/cosmos";
import { disc, glow, lightMode, TAU } from "@/components/background/cosmos/paint";
import { drawEarth, earthSetup, type EarthLook } from "@/components/background/cosmos/earth";
import { auroraSetup, drawAurora, type AuroraState } from "@/components/background/cosmos/events/aurora";
import { cosmicEvent } from "@/components/background/cosmos/types";

type Bit = { spread: number; speed: number; lag: number; size: number; side: number };
type State = { earth: EarthLook; aurora: AuroraState; bits: Bit[]; spots: [number, number, number][] };

export const solarStorm = cosmicEvent<State>({
  id: "solarStorm",
  name: "Solar storm",
  about: "The Sun throws a cloud of particles at Earth; its magnetic field lights up, then the northern lights.",
  ms: 24000,
  moments: [
    { id: "eruption", about: "A loop of fire snaps off the Sun and a cloud of particles flies out", at: 0.27 },
    { id: "earth-hit", about: "The solar storm reaches Earth's magnetic field", at: 0.52 },
    { id: "aurora", about: "The northern lights fill the sky", at: 0.64 },
  ],
  setup: (rand) => ({
    earth: earthSetup(rand),
    aurora: auroraSetup(rand),
    bits: Array.from({ length: 520 }, () => ({
      spread: (rand() - 0.5) * 2,
      speed: 0.85 + rand() * 0.3,
      lag: rand() * 0.06,
      size: 0.8 + rand() * 1.6,
      side: rand() < 0.5 ? -1 : 1,
    })),
    spots: Array.from({ length: 5 }, () => [rand() * 0.6 - 0.3, rand() * 0.8 - 0.4, 0.02 + rand() * 0.03]),
  }),
  draw: (ctx, t, st, s) => {
    const { w, h, dark, sec } = st;
    const scene = fade(t, 24000, FADE_IN, 0) * (1 - phase(t, 0.7, 0.84));
    const SR = h * 0.5;
    const sx = -SR * 0.55;
    const sy = h * 0.48;
    const er = Math.min(w, h) * 0.045;
    const ex = w * 0.82;
    const ey = h * 0.5;
    const limbX = sx + SR;

    if (scene > 0) {
      // the Sun's edge
      lightMode(ctx, dark);
      glow(ctx, sx, sy, SR * 1.45, "#ff9a3c", 0.45 * scene);
      ctx.globalCompositeOperation = "source-over";
      const body = ctx.createRadialGradient(sx, sy, SR * 0.2, sx, sy, SR);
      body.addColorStop(0, "#fff6d0");
      body.addColorStop(0.75, "#ffc04a");
      body.addColorStop(1, "#ff7a1a");
      ctx.globalAlpha = scene;
      disc(ctx, sx, sy, SR, body);
      for (const [dx, dy, r] of s.spots)
        disc(ctx, sx + SR * (0.55 + dx * 0.4), sy + SR * dy, SR * r, "rgba(140,60,10,0.35)");
      ctx.globalAlpha = 1;

      // the loop of fire, rising and snapping
      lightMode(ctx, dark);
      const grow = easeOut(phase(t, 0.1, 0.27));
      const snap = phase(t, 0.27, 0.32);
      if (grow > 0 && snap < 1) {
        const p0 = [sx + SR * Math.cos(-0.2), sy + SR * Math.sin(-0.2)];
        const p1 = [sx + SR * Math.cos(0.2), sy + SR * Math.sin(0.2)];
        const reach = SR * (1 + 0.45 * grow);
        ctx.strokeStyle = rgba("#ff6a2a", (1 - snap) * 0.9 * scene);
        ctx.lineWidth = 5 + 4 * grow;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p0[0], p0[1]);
        ctx.quadraticCurveTo(sx + reach, sy + Math.sin(sec * 2) * 6, p1[0], p1[1]);
        ctx.stroke();
        ctx.strokeStyle = rgba("#ffd27a", (1 - snap) * 0.7 * scene);
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      const flare = phase(t, 0.24, 0.28) * (1 - phase(t, 0.28, 0.4));
      glow(ctx, limbX, sy, SR * 0.5, "#fff1c2", 0.8 * flare * scene);

      // Earth's magnetic field: squeezed on the Sun's side, stretched into a tail behind
      const hit = phase(t, 0.52, 0.58) * (1 - phase(t, 0.66, 0.78));
      ctx.lineWidth = 1.2;
      for (let L = 2; L <= 5; L++) {
        ctx.strokeStyle = rgba(dark ? "#7fb8ff" : "#2f6fd0", (0.18 + 0.55 * hit) * scene * (1 - (L - 2) * 0.12));
        for (const side of [-1, 1]) {
          ctx.beginPath();
          for (let i = 0; i <= 40; i++) {
            const lat = -Math.PI / 2 + (i / 40) * Math.PI;
            const r = L * er * Math.cos(lat) ** 2;
            const stretch = side < 0 ? 0.7 : 1.7 + hit * 0.4;
            const px = ex + side * r * Math.cos(lat) * stretch;
            const py = ey - r * Math.sin(lat);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      }
      // the bow wave in front of it
      ctx.strokeStyle = rgba(dark ? "#bcd9ff" : "#2f6fd0", (0.1 + 0.6 * hit) * scene);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(ex + er * 1.2, ey, er * 4.4, er * 5.5, 0, Math.PI * 0.62, Math.PI * 1.38);
      ctx.stroke();

      // the particle cloud: leaves the Sun, spreads, and is pushed round Earth
      const D = ex - limbX;
      for (const b of s.bits) {
        const u = phase(t, 0.28 + b.lag, 0.6 + b.lag) * b.speed;
        if (u <= 0) continue;
        let px = limbX + D * u * 1.25;
        let py = sy + b.spread * (12 + D * 0.35 * u) + (ey - sy) * u;
        const dx = px - ex;
        const dy = py - ey;
        const near = Math.max(0, 1 - Math.hypot(dx, dy) / (er * 5));
        if (dx > -er * 6) {
          // swept round the field, over the top or under the bottom
          const push = Math.min(1, (dx + er * 6) / (er * 6));
          py += (b.spread >= 0 ? 1 : -1) * push * er * 4 * (1 - Math.abs(b.spread) * 0.5);
          px += push * er * 2;
        }
        const fade = 1 - phase(u, 0.95, 1.2);
        ctx.fillStyle = rgba(near > 0.3 ? "#9fe8ff" : "#ffb86b", (0.75 - near * 0.3) * fade * scene);
        ctx.fillRect(px, py, b.size, b.size);
      }
      ctx.globalCompositeOperation = "source-over";

      drawEarth(ctx, ex, ey, er, sec * 0.15, s.earth, { sun: [-0.9, -0.15], alpha: scene });

      // green rings at the poles while the storm hits
      lightMode(ctx, dark);
      const ovals = phase(t, 0.55, 0.62) * (1 - phase(t, 0.72, 0.84));
      if (ovals > 0) {
        for (const pole of [-1, 1]) {
          ctx.strokeStyle = rgba(dark ? "#43ffa0" : "#0e9e66", ovals * 0.9 * scene);
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(ex, ey + pole * er * 0.82, er * 0.45, er * 0.13, 0, 0, TAU);
          ctx.stroke();
          glow(ctx, ex, ey + pole * er * 0.85, er * 0.9, dark ? "#43ffa0" : "#0e9e66", ovals * 0.4 * scene);
        }
      }
      ctx.globalCompositeOperation = "source-over";
    }

    // and then the sky lights up
    const sky = easeInOut(phase(t, 0.64, 0.78)) * (1 - easeInOut(phase(t, 0.88, 1)));
    drawAurora(ctx, st, s.aurora, sky * lerp(0.6, 1, phase(t, 0.7, 0.8)));
  },
});
