// Small canvas drawing helpers shared by the cosmic events.
import { rgba } from "@/lib/cosmos";

const TAU = Math.PI * 2;

/** A soft round glow: `color` at the centre fading to nothing at radius r. */
export function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, a: number) {
  if (!(a > 0 && r > 0) || !Number.isFinite(x + y + r)) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, a));
  g.addColorStop(0.4, rgba(color, a * 0.45));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

export function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string | CanvasGradient) {
  if (r <= 0) return;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

/** Glows add up like light on a dark page; on the light page they are painted normally (adding light to
 *  an off-white page would vanish). */
export function lightMode(ctx: CanvasRenderingContext2D, dark: boolean) {
  ctx.globalCompositeOperation = dark ? "lighter" : "source-over";
}

/** A star: a dot with a short cross of light when it is bright. */
export function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, a: number) {
  if (a <= 0) return;
  disc(ctx, x, y, r, rgba(color, a));
  if (r > 1.4) {
    ctx.strokeStyle = rgba(color, a * 0.5);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x - r * 4, y);
    ctx.lineTo(x + r * 4, y);
    ctx.moveTo(x, y - r * 4);
    ctx.lineTo(x, y + r * 4);
    ctx.stroke();
  }
}

/** Star colour that shows on either theme (white-blue at night, deep amber by day, like the ambient stars). */
export const starInk = (dark: boolean) => (dark ? "#e8eef5" : "#b9770a");

export { TAU };
