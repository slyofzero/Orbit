// Pulsar: a tiny spinning star in a soft nebula sweeps two beams round like a lighthouse, with its magnetic
// field turning with them. The beams sweep slowly (well under 3 times a second) so nothing strobes.
import { envelope, lerp, phase, rgba } from "@/lib/cosmos";
import { glow, lightMode, TAU } from "@/components/background/cosmos/paint";
import { cosmicEvent } from "@/components/background/cosmos/types";

type Cloud = { dx: number; dy: number; r: number; tint: number };
type State = { clouds: Cloud[] };

export const pulsar = cosmicEvent<State>({
  id: "pulsar",
  name: "Pulsar",
  about: "A spinning dead star sweeps two beams of light round like a lighthouse.",
  ms: 14000,
  setup: (rand) => ({
    clouds: Array.from({ length: 9 }, () => ({
      dx: (rand() - 0.5) * 2,
      dy: (rand() - 0.5) * 1.4,
      r: 0.5 + rand() * 0.7,
      tint: rand(),
    })),
  }),
  draw: (ctx, t, st, s) => {
    const { w, h, dark } = st;
    const a = envelope(t, 0.15, 0.15);
    const cx = w * 0.72;
    const cy = h * 0.32;
    const N = Math.min(w, h) * 0.14;
    const L = Math.max(w, h) * 0.95;
    // spins up as it appears and down as it goes (full speed 1.6 rad/s); the turn is the speed added up
    const ramp = (x: number) => {
      // integral of a speed that rises over the first 15% and falls over the last 15%
      const up = Math.min(x, 0.15);
      const mid = Math.max(0, Math.min(x, 0.85) - 0.15);
      const down = Math.max(0, x - 0.85);
      return (up * up) / 0.3 + mid + down - (down * down) / 0.3;
    };
    const turn = ramp(t) * 14 * 1.6 + 0.6;
    lightMode(ctx, dark);
    // the nebula it blew out
    for (const c of s.clouds) {
      const col = c.tint < 0.5 ? (dark ? "#5a7dff" : "#3552c4") : dark ? "#c06bff" : "#7d3ac0";
      glow(ctx, cx + c.dx * N, cy + c.dy * N, c.r * N, col, (dark ? 0.16 : 0.1) * a);
    }
    // the magnetic field, turning with the beams
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(turn);
    ctx.strokeStyle = rgba(dark ? "#9cc2ff" : "#2f5fd0", 0.22 * a);
    ctx.lineWidth = 1;
    for (const k of [0.3, 0.5, 0.75]) {
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(side * N * k * 0.5, 0, N * k * 0.5, N * k * 0.32, 0, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.restore();
    // two beams, each with a fading blur behind it
    for (const back of [3, 2, 1, 0]) {
      const ang = turn - back * 0.05 + Math.PI / 2;
      const fade = back === 0 ? 1 : 0.28 / back;
      const tilt = 0.5 + 0.5 * Math.abs(Math.sin(ang * 0.5 + 0.4)); // the cone leans toward us and away
      for (const dir of [0, Math.PI]) {
        const an = ang + dir;
        const half = lerp(0.035, 0.075, tilt);
        const g = ctx.createLinearGradient(cx, cy, cx + Math.cos(an) * L, cy + Math.sin(an) * L);
        g.addColorStop(0, rgba(dark ? "#e8f1ff" : "#3a62d8", (dark ? 0.55 : 0.35) * fade * a * tilt));
        g.addColorStop(0.4, rgba(dark ? "#8fb4ff" : "#4a6fe0", (dark ? 0.18 : 0.12) * fade * a * tilt));
        g.addColorStop(1, rgba("#8fb4ff", 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(an - half) * L, cy + Math.sin(an - half) * L);
        ctx.lineTo(cx + Math.cos(an + half) * L, cy + Math.sin(an + half) * L);
        ctx.closePath();
        ctx.fill();
      }
    }
    // the star: brightest when a beam points across the screen toward us
    const facing = Math.abs(Math.cos(turn)) ** 6;
    glow(ctx, cx, cy, N * lerp(0.25, 0.45, facing), dark ? "#dfe9ff" : "#3a62d8", (0.6 + 0.3 * facing) * a);
    glow(ctx, cx, cy, N * 0.06, "#ffffff", a * (dark ? 1 : 0.6) * phase(t, 0, 0.05));
    ctx.globalCompositeOperation = "source-over";
  },
});
