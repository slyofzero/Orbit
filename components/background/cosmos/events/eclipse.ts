// Total solar eclipse: the Moon slides over the Sun, the sky darkens and stars come out, the pearly corona
// shows round the black Moon, with a soft "diamond ring" of light as the Sun goes and again as it returns.
import { clamp01, envelope, phase, rgba, smooth } from "@/lib/cosmos";
import { disc, glow, lightMode, star, TAU } from "@/components/background/cosmos/paint";
import { cosmicEvent } from "@/components/background/cosmos/types";

type Streamer = { ang: number; len: number; width: number };
type State = { streamers: Streamer[]; stars: [number, number, number, number][] };

export const eclipse = cosmicEvent<State>({
  id: "eclipse",
  name: "Total solar eclipse",
  about: "The Moon covers the Sun: the sky darkens, stars come out and the corona shines.",
  ms: 20000,
  setup: (rand) => ({
    streamers: Array.from({ length: 16 }, (_, i) => ({
      ang: (i / 16) * TAU + (rand() - 0.5) * 0.35,
      len: 1.5 + rand() * 1.8,
      width: 0.12 + rand() * 0.2,
    })),
    stars: Array.from({ length: 70 }, () => [rand(), rand(), 0.5 + rand() * 1.3, rand() * 10]),
  }),
  draw: (ctx, t, st, s) => {
    const { w, h, dark, sec } = st;
    const a = envelope(t, 0.08, 0.08);
    const r = Math.min(w, h) * 0.07;
    const cx = w * 0.68;
    const cy = h * 0.3;
    // the Moon's path: slows down round the middle so totality lasts a few seconds
    const m = (t - 0.5) * 2;
    const along = m ** 3 * 3.2 * r;
    const mx = cx + along;
    const my = cy - along * 0.18;
    const d = Math.hypot(mx - cx, my - cy);
    const cover = clamp01(1 - d / (2 * r)); // 0 apart … 1 centred
    const dim = smooth(clamp01((cover - 0.55) / 0.45)) ** 1.5;
    const total = smooth(clamp01((0.06 * r - d) / (0.06 * r) + 0.4));

    // the sky darkens (the page goes dusky in the light theme too)
    ctx.fillStyle = rgba(dark ? "#010309" : "#0e1626", dim * (dark ? 0.55 : 0.62) * a);
    ctx.fillRect(0, 0, w, h);
    for (const [x, y, sr, ph] of s.stars)
      star(ctx, x * w, y * h, sr, "#e8eef5", dim * a * (0.55 + 0.45 * Math.sin(sec * 1.5 + ph)));

    lightMode(ctx, dark);
    // sunlight round the Sun, which shrinks as it is covered
    glow(ctx, cx, cy, r * 4, dark ? "#ffd27a" : "#ffb340", (1 - dim) * 0.55 * a);
    // the corona: streamers and a pearly glow, only seen when the Sun is covered
    const corona = smooth(clamp01((cover - 0.85) / 0.15));
    if (corona > 0) {
      glow(ctx, cx, cy, r * 2.6, "#eef3ff", 0.55 * corona * a);
      for (const sm of s.streamers) {
        const wob = 1 + 0.05 * Math.sin(sec * 0.6 + sm.ang * 3);
        const tipX = cx + Math.cos(sm.ang) * r * sm.len * wob;
        const tipY = cy + Math.sin(sm.ang) * r * sm.len * wob;
        const g = ctx.createLinearGradient(cx, cy, tipX, tipY);
        g.addColorStop(0.3, rgba("#f2f6ff", 0.5 * corona * a));
        g.addColorStop(1, rgba("#f2f6ff", 0));
        ctx.fillStyle = g;
        const side = sm.width;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(sm.ang - side) * r, cy + Math.sin(sm.ang - side) * r);
        ctx.quadraticCurveTo(cx + Math.cos(sm.ang) * r * 1.4, cy + Math.sin(sm.ang) * r * 1.4, tipX, tipY);
        ctx.quadraticCurveTo(
          cx + Math.cos(sm.ang) * r * 1.4,
          cy + Math.sin(sm.ang) * r * 1.4,
          cx + Math.cos(sm.ang + side) * r,
          cy + Math.sin(sm.ang + side) * r,
        );
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = "source-over";
    // the Sun, then the Moon over it
    ctx.globalAlpha = a;
    disc(ctx, cx, cy, r, "#fff4d6");
    disc(ctx, mx, my, r * 1.03, dark ? "#03050a" : "#141b29");
    ctx.globalAlpha = 1;
    // a thin bright edge round the Moon at totality
    if (total > 0) {
      ctx.strokeStyle = rgba("#ffffff", 0.5 * total * a);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(mx, my, r * 1.03, 0, TAU);
      ctx.stroke();
    }
    // the diamond ring: the last (and first) bit of Sun shining past the Moon's edge
    const ring = clamp01(1 - Math.abs(d - 0.09 * r) / (0.07 * r)) * (cover > 0.9 ? 1 : 0);
    if (ring > 0) {
      const ux = d > 0 ? (cx - mx) / d : 1;
      const uy = d > 0 ? (cy - my) / d : 0;
      const bx = cx + ux * r;
      const by = cy + uy * r;
      lightMode(ctx, dark);
      glow(ctx, bx, by, r * 1.4, "#ffffff", 0.8 * ring * a);
      ctx.strokeStyle = rgba("#ffffff", 0.6 * ring * a);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(bx - r * 1.2, by);
      ctx.lineTo(bx + r * 1.2, by);
      ctx.moveTo(bx, by - r * 1.2);
      ctx.lineTo(bx, by + r * 1.2);
      ctx.stroke();
      ctx.globalCompositeOperation = "source-over";
    }
  },
});
