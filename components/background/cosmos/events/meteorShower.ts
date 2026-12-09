// Meteor shower: dozens of streaks that all seem to come from one point high in the sky (the radiant),
// thickest in the middle of the shower, with a few bright fireballs that flare as they burn out.
import { envelope, lerp, phase, rgba } from "@/lib/cosmos";
import { glow, lightMode } from "@/components/background/cosmos/paint";
import { cosmicEvent } from "@/components/background/cosmos/types";

type Meteor = { at: number; life: number; ang: number; d0: number; run: number; width: number; fire: boolean };
type State = { meteors: Meteor[] };

export const meteorShower = cosmicEvent<State>({
  id: "meteorShower",
  name: "Meteor shower",
  about: "Dozens of shooting stars streak out from one point in the sky, with a few bright fireballs.",
  ms: 15000,
  setup: (rand) => ({
    meteors: Array.from({ length: 80 }, (_, i) => {
      const fire = i < 4;
      // more of them in the middle of the shower
      const at = 0.05 + 0.78 * (0.5 + (rand() + rand() + rand() - 1.5) / 3);
      return {
        at,
        life: (fire ? 1.6 : 0.5 + rand() * 0.7) / 15,
        ang: lerp(1.75, 3.35, rand()), // pointing away from the radiant: left and down
        d0: 0.03 + rand() * 0.45,
        run: fire ? 0.35 : 0.1 + rand() * 0.22,
        width: fire ? 2.6 : 0.8 + rand() * 1.3,
        fire,
      };
    }),
  }),
  draw: (ctx, t, st, s) => {
    const { w, h, dark } = st;
    const a = envelope(t, 0.05, 0.08);
    const diag = Math.hypot(w, h);
    const rx = w * 0.84;
    const ry = h * 0.06;
    const ink = dark ? "#eef4ff" : "#2c3d9e";
    lightMode(ctx, dark);
    ctx.lineCap = "round";
    for (const m of s.meteors) {
      const f = phase(t, m.at, m.at + m.life);
      if (f <= 0 || f >= 1) continue;
      const cos = Math.cos(m.ang);
      const sin = Math.sin(m.ang);
      const head = (m.d0 + m.run * f) * diag;
      const tail = Math.max(m.d0 * diag, head - m.run * diag * 0.55);
      const hx = rx + cos * head;
      const hy = ry + sin * head;
      const tx = rx + cos * tail;
      const ty = ry + sin * tail;
      const bright = Math.sin(Math.PI * f) * a;
      const col = m.fire ? (dark ? "#b8ffcf" : "#167a4a") : ink;
      const g = ctx.createLinearGradient(hx, hy, tx, ty);
      g.addColorStop(0, rgba(col, bright));
      g.addColorStop(1, rgba(col, 0));
      ctx.strokeStyle = g;
      ctx.lineWidth = m.width;
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      if (m.fire) {
        glow(ctx, hx, hy, 14, col, bright * 0.8);
        // it flares as it burns out
        const flare = phase(f, 0.75, 0.9) * (1 - phase(f, 0.9, 1));
        glow(ctx, hx, hy, 40, dark ? "#e8fff0" : "#1f9a5e", flare * 0.7 * a);
      }
    }
    ctx.globalCompositeOperation = "source-over";
  },
});
