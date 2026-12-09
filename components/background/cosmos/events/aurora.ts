// Northern lights: curtains of green light with violet tops ripple across the top of the screen,
// fading in slowly, staying a while and fading out. drawAurora is also the end of the solar storm.
import { envelope, lerp, rgba } from "@/lib/cosmos";
import { lightMode } from "@/components/background/cosmos/paint";
import { cosmicEvent, type Stage } from "@/components/background/cosmos/types";

type Curtain = {
  y: number;
  amp: number;
  k1: number;
  k2: number;
  speed: number;
  ph: number;
  tall: number;
  drift: number;
};
export type AuroraState = { curtains: Curtain[] };

export function auroraSetup(rand: () => number): AuroraState {
  return {
    curtains: Array.from({ length: 3 }, (_, i) => ({
      y: 0.2 + i * 0.075 + rand() * 0.04,
      amp: 0.035 + rand() * 0.035,
      k1: 0.0022 + rand() * 0.0018,
      k2: 0.006 + rand() * 0.004,
      speed: 0.25 + rand() * 0.25,
      ph: rand() * 10,
      tall: 0.16 + rand() * 0.12,
      drift: (rand() - 0.5) * 30,
    })),
  };
}

/** `a`: how strong (0..1). */
export function drawAurora(ctx: CanvasRenderingContext2D, st: Stage, s: AuroraState, a: number) {
  if (a <= 0) return;
  const { w, h, dark, sec } = st;
  const green = dark ? "#43ffa0" : "#0e9e66";
  const teal = dark ? "#2fd6c8" : "#14857f";
  const violet = dark ? "#a374ff" : "#6a3fd0";
  lightMode(ctx, dark);
  // a faint green wash in the sky behind the curtains
  const wash = ctx.createLinearGradient(0, 0, 0, h * 0.55);
  wash.addColorStop(0, rgba(teal, 0));
  wash.addColorStop(0.55, rgba(green, (dark ? 0.08 : 0.06) * a));
  wash.addColorStop(1, rgba(green, 0));
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h * 0.55);

  ctx.lineWidth = 2.4;
  for (const c of s.curtains) {
    const base = c.y * h;
    const tall = c.tall * h;
    const grad = ctx.createLinearGradient(0, base + 8, 0, base - tall);
    grad.addColorStop(0, rgba(green, 0));
    grad.addColorStop(0.06, rgba(green, 0.95));
    grad.addColorStop(0.3, rgba(teal, 0.55));
    grad.addColorStop(0.65, rgba(violet, 0.3));
    grad.addColorStop(1, rgba(violet, 0));
    ctx.strokeStyle = grad;
    const shift = c.drift * sec;
    for (let x = -12; x < w + 12; x += 3) {
      const X = x + shift;
      const dy =
        c.amp * h * (0.7 * Math.sin(X * c.k1 + sec * c.speed + c.ph) + 0.3 * Math.sin(X * c.k2 - sec * c.speed * 0.7));
      const flicker = 0.5 + 0.5 * Math.sin(X * 0.043 + sec * 1.6 + c.ph) * Math.sin(X * 0.0105 - sec * 0.45);
      const len = tall * lerp(0.55, 1, 0.5 + 0.5 * Math.sin(X * 0.006 + sec * 0.35 + c.ph));
      ctx.globalAlpha = a * flicker * (dark ? 0.5 : 0.32);
      ctx.translate(0, dy);
      ctx.beginPath();
      ctx.moveTo(x, base + 6);
      ctx.lineTo(x, base - len);
      ctx.stroke();
      ctx.translate(0, -dy);
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

export const aurora = cosmicEvent<AuroraState>({
  id: "aurora",
  name: "Northern lights",
  about: "Green curtains with violet tops ripple across the sky, then fade.",
  ms: 16000,
  setup: auroraSetup,
  draw: (ctx, t, st, s) => drawAurora(ctx, st, s, envelope(t, 0.3, 0.3)),
});
