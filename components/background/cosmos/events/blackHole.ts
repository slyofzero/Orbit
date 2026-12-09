// A black hole drifting past: it can't be seen itself, but the stars behind it bend round it. Each star
// is drawn where gravity bends its light (two images, one pushed out and one tucked inside, stretched into
// arcs near the edge), with a thin photon ring and a faint edge-on disk.
import { envelope, lerp, rgba } from "@/lib/cosmos";
import { disc, glow, lightMode, starInk, TAU } from "@/components/background/cosmos/paint";
import { cosmicEvent } from "@/components/background/cosmos/types";

type Star = { x: number; y: number; r: number; ph: number };
type State = { stars: Star[] };

export const blackHole = cosmicEvent<State>({
  id: "blackHole",
  name: "Black hole passing",
  about: "An unseen black hole drifts across, bending the starlight behind it into arcs and rings.",
  ms: 20000,
  setup: (rand) => ({
    stars: Array.from({ length: 320 }, () => ({ x: rand(), y: rand(), r: 0.6 + rand() ** 2 * 1.6, ph: rand() * 10 })),
  }),
  draw: (ctx, t, st, s) => {
    const { w, h, dark, sec } = st;
    const a = envelope(t, 0.12, 0.12);
    const RE = Math.min(w, h) * 0.1; // how strongly it bends light
    const bx = lerp(-0.12, 1.12, t) * w;
    const by = lerp(0.36, 0.5, t) * h;
    const shadow = RE * 0.5;
    const ink = starInk(dark);

    lightMode(ctx, dark);
    for (const sr of s.stars) {
      const dx = sr.x * w - bx;
      const dy = sr.y * h - by;
      const b = Math.hypot(dx, dy) || 0.001;
      const ux = dx / b;
      const uy = dy / b;
      const u = b / RE;
      const root = Math.sqrt(u * u + 4);
      const twinkle = 0.65 + 0.35 * Math.sin(sec * 1.8 + sr.ph);
      // two images: the main one pushed outward, a fainter one on the other side, inside the ring
      for (const sign of [1, -1]) {
        const theta = ((u + sign * root) / 2) * RE; // signed distance from the hole
        const mag = Math.abs((u * u + 2) / (2 * u * root) + sign * 0.5);
        if (mag < 0.02) continue;
        const dist = Math.abs(theta);
        if (dist < shadow * 1.02) continue;
        const dir = theta >= 0 ? 1 : -1;
        const px = bx + ux * dist * dir;
        const py = by + uy * dist * dir;
        const al = a * twinkle * Math.min(1, mag) * (sign > 0 ? 0.85 : 0.6);
        if (mag > 1.6) {
          // stretched into an arc round the hole
          const ang = Math.atan2(uy * dir, ux * dir);
          const span = Math.min(1.2, (sr.r * mag * 1.6) / dist);
          ctx.strokeStyle = rgba(ink, Math.min(1, al));
          ctx.lineWidth = sr.r * 0.9;
          ctx.beginPath();
          ctx.arc(bx, by, dist, ang - span / 2, ang + span / 2);
          ctx.stroke();
        } else {
          disc(ctx, px, py, sr.r * Math.sqrt(mag), rgba(ink, al));
        }
      }
    }
    ctx.globalCompositeOperation = "source-over";

    // a faint edge-on disk, the shadow and its photon ring
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(-0.12);
    ctx.globalAlpha = a;
    const diskG = ctx.createLinearGradient(-shadow * 3, 0, shadow * 3, 0);
    diskG.addColorStop(0, rgba("#ffb46b", 0));
    diskG.addColorStop(0.3, rgba("#ffcf8f", dark ? 0.55 : 0.7));
    diskG.addColorStop(0.7, rgba("#ff8a3d", dark ? 0.35 : 0.5));
    diskG.addColorStop(1, rgba("#ff8a3d", 0));
    ctx.fillStyle = diskG;
    ctx.beginPath();
    ctx.ellipse(0, 0, shadow * 3, shadow * 0.16, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    lightMode(ctx, dark);
    glow(ctx, bx, by, shadow * 1.6, dark ? "#ffd9a8" : "#c2772f", 0.35 * a);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = a;
    disc(ctx, bx, by, shadow, dark ? "#000000" : "#07090d");
    ctx.globalAlpha = 1;
    ctx.strokeStyle = rgba(dark ? "#ffe2b8" : "#d38a3a", 0.8 * a);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(bx, by, shadow * 1.04, 0, TAU);
    ctx.stroke();
    // the front half of the disk crosses in front of the shadow
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(-0.12);
    ctx.beginPath();
    ctx.rect(-shadow * 3, 0, shadow * 6, shadow);
    ctx.clip();
    ctx.globalAlpha = a;
    ctx.fillStyle = rgba("#ffc98a", dark ? 0.7 : 0.8);
    ctx.beginPath();
    ctx.ellipse(0, 0, shadow * 1.9, shadow * 0.09, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  },
});
