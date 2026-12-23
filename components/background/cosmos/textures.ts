// Small canvas-drawn textures shared by the 3D cosmic events: a soft glow, a lumpy gas cloud, a four-pointed glint.
import type { Space } from "@/components/background/cosmos/types";

const TAU = Math.PI * 2;

export function canvasTexture(T: Space["THREE"], size: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const el = document.createElement("canvas");
  el.width = el.height = size;
  // kept in normal memory: browsers hold on to the graphics copy of a painted canvas, and every play paints new ones
  paint(el.getContext("2d", { willReadFrequently: true })!);
  const tex = new T.CanvasTexture(el);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

/** A round glow, white in the middle, fading to nothing at the edge. */
export const glowTexture = (T: Space["THREE"]) =>
  canvasTexture(T, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.25, "rgba(255,255,255,0.5)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });

/** A soft, lumpy cloud of gas, for a nebula behind an event. */
export const cloudTexture = (T: Space["THREE"], rand: () => number) =>
  canvasTexture(T, 256, (ctx) => {
    for (let i = 0; i < 26; i++) {
      const a = rand() * TAU;
      const d = rand() ** 0.7 * 80;
      const x = 128 + Math.cos(a) * d;
      const y = 128 + Math.sin(a) * d;
      const r = 20 + rand() * 50;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,255,255,${0.12 + rand() * 0.18})`);
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    }
  });

/** A four-pointed glint. */
export const glintTexture = (T: Space["THREE"]) =>
  canvasTexture(T, 128, (ctx) => {
    ctx.translate(64, 64);
    for (const turn of [0, Math.PI / 2]) {
      ctx.save();
      ctx.rotate(turn);
      ctx.scale(1, 0.07);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 64);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 64, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 20);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-20, -20, 40, 40);
  });

/** A thin bright ring with a soft inner edge, for a shock front. */
export const ringTexture = (T: Space["THREE"]) =>
  canvasTexture(T, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.72, "rgba(255,255,255,0)");
    g.addColorStop(0.86, "rgba(255,255,255,0.9)");
    g.addColorStop(0.92, "rgba(255,255,255,0.35)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  });

/** Units per CSS pixel at z = 0 for the event camera, and the camera's distance. */
export function pixelScale(camera: Space["camera"], h: number) {
  const dist = camera.position.length();
  return { dist, perPx: (2 * dist * Math.tan(((camera.fov / 2) * Math.PI) / 180)) / h };
}
