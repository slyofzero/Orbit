// Saturn loses its rings: the planet drifts in, its rings break up into ice that spirals down and rains
// into it (inner rings first), and the bare planet drifts on. Saturn's rings really are raining onto it.
import { easeIn, easeInOut, envelope, lerp, phase, rgba } from "@/lib/cosmos";
import { glow, lightMode, TAU } from "@/components/background/cosmos/paint";
import { cosmicEvent } from "@/components/background/cosmos/types";

type Bit = { r: number; a0: number; size: number; fall: number; span: number; shade: number };
type State = { bits: Bit[] };

const TILT = -0.38; // the ring plane's slant on screen
const SQUASH = 0.3; // rings seen from a little above
// ring bands, in planet radii: [inner, outer, brightness]
const BANDS: [number, number, number][] = [
  [1.24, 1.52, 0.35],
  [1.53, 1.94, 0.9],
  [2.02, 2.28, 0.65],
];

export const saturn = cosmicEvent<State>({
  id: "saturn",
  name: "Saturn loses its rings",
  about: "The rings break into ice that spirals down into the planet, which drifts on bare.",
  ms: 18000,
  setup: (rand) => ({
    bits: Array.from({ length: 1500 }, () => {
      const band = BANDS[rand() < 0.2 ? 0 : rand() < 0.65 ? 1 : 2];
      const r = lerp(band[0], band[1], rand());
      return {
        r,
        a0: rand() * TAU,
        size: 0.5 + rand() * 1.1,
        // inner ice goes first
        fall: 0.3 + ((r - 1.24) / 1.04) * 0.24 + rand() * 0.08,
        span: 0.07 + rand() * 0.07,
        shade: rand(),
      };
    }),
  }),
  draw: (ctx, t, st, s) => {
    const { w, h, dark, sec } = st;
    const a = envelope(t, 0.1, 0.12);
    const R = Math.min(w, h) * 0.085;
    const x = lerp(0.76, 0.58, easeInOut(t)) * w;
    const y = 0.34 * h;
    const ringsLeft = 1 - easeInOut(phase(t, 0.3, 0.6)); // the solid bands fade as the ice takes over
    const iceShow = lerp(0.3, 1, phase(t, 0.25, 0.4));
    const ice = dark ? "#e6d6b0" : "#8a6c3a";

    const band = (front: boolean) => {
      if (ringsLeft <= 0) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(TILT);
      if (front) {
        ctx.beginPath();
        ctx.rect(-R * 3, 0, R * 6, R * 3);
        ctx.clip();
      }
      for (const [r0, r1, b] of BANDS) {
        ctx.beginPath();
        ctx.ellipse(0, 0, r1 * R, r1 * R * SQUASH, 0, 0, TAU);
        ctx.ellipse(0, 0, r0 * R, r0 * R * SQUASH, 0, 0, TAU, true);
        ctx.fillStyle = rgba(dark ? "#d8c39a" : "#a8875a", b * 0.75 * ringsLeft * a);
        ctx.fill("evenodd");
      }
      ctx.restore();
    };

    const bits = (front: boolean) => {
      const cos = Math.cos(TILT);
      const sin = Math.sin(TILT);
      for (const b of s.bits) {
        const f = phase(t, b.fall, b.fall + b.span);
        if (f >= 1) continue;
        const r = lerp(b.r, 0.98, easeIn(f));
        const ang = b.a0 + (0.22 / r ** 1.5) * sec + 2.5 * f * f;
        const sn = Math.sin(ang);
        if (sn >= 0 !== front) continue;
        const px = r * Math.cos(ang) * R;
        const py = r * sn * SQUASH * R;
        const X = x + px * cos - py * sin;
        const Y = y + px * sin + py * cos;
        const k = iceShow * a * (f > 0 ? 1 - f * 0.3 : 1) * (0.55 + b.shade * 0.45);
        ctx.fillStyle = rgba(ice, k);
        ctx.fillRect(X - b.size / 2, Y - b.size / 2, b.size, b.size);
        if (f > 0.9 && front) glow(ctx, X, Y, 6, dark ? "#fff2cf" : "#b07a2a", (f - 0.9) * 6 * a);
      }
    };

    band(false);
    bits(false);

    // the planet: tan bands, lit from the upper left
    ctx.save();
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(x, y, R, 0, TAU);
    ctx.clip();
    ctx.translate(x, y);
    ctx.rotate(TILT);
    const g = ctx.createLinearGradient(0, -R, 0, R);
    const stripes = ["#e9d6a8", "#d8b77c", "#e6cf9c", "#c99f62", "#e2c58e", "#d2ad72", "#e8d3a2", "#b8905a"];
    stripes.forEach((c, i) => g.addColorStop(i / (stripes.length - 1), c));
    ctx.fillStyle = g;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    ctx.rotate(-TILT);
    const shade = ctx.createRadialGradient(-R * 0.4, -R * 0.45, R * 0.1, 0, 0, R * 1.15);
    shade.addColorStop(0, "rgba(255,250,235,0.25)");
    shade.addColorStop(0.55, "rgba(0,0,0,0)");
    shade.addColorStop(1, "rgba(20,10,0,0.7)");
    ctx.fillStyle = shade;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    ctx.restore();

    // the falling ice warms the planet's middle for a while
    lightMode(ctx, dark);
    const rain = phase(t, 0.35, 0.55) * (1 - phase(t, 0.7, 0.9));
    if (rain > 0) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(TILT);
      ctx.scale(1, 0.25);
      glow(ctx, 0, 0, R * 1.25, dark ? "#ffd9a0" : "#c27a2c", 0.35 * rain * a);
      ctx.restore();
    }
    ctx.globalCompositeOperation = "source-over";

    band(true);
    bits(true);
  },
});
