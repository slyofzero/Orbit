// Earth as seen from space, shared by the impact, solar storm and rocket events: an ocean ball with
// continents and clouds that turn slowly, a night side and a thin blue atmosphere at the edge.
import { lerp, rgba } from "@/lib/cosmos";
import { TAU } from "@/components/background/cosmos/paint";

type Patch = { lon: number; lat: number; r: number; jag: number[]; tint: number };
export type EarthLook = { lands: Patch[]; clouds: Patch[] };

export function earthSetup(rand: () => number): EarthLook {
  const patch = (latMin: number, latMax: number, rMin: number, rMax: number): Patch => ({
    lon: rand() * TAU,
    lat: lerp(latMin, latMax, rand()),
    r: lerp(rMin, rMax, rand()),
    jag: Array.from({ length: 11 }, () => 0.6 + rand() * 0.55),
    tint: rand(),
  });
  return {
    lands: Array.from({ length: 11 }, () => patch(-0.3, 1.25, 0.16, 0.4)),
    clouds: Array.from({ length: 16 }, () => patch(-0.4, 1.35, 0.05, 0.18)),
  };
}

/** Outline of a patch on the ball (orthographic view, north up), or nothing when it is round the back. */
function patchPath(ctx: CanvasRenderingContext2D, p: Patch, cx: number, cy: number, R: number, turn: number) {
  const lon0 = p.lon - turn;
  if (Math.cos(p.lat) * Math.cos(lon0) < -0.15) return false;
  const pts: [number, number][] = p.jag.map((j, k) => {
    const a = (k / p.jag.length) * TAU;
    const lat = p.lat + Math.sin(a) * p.r * j;
    const lon = lon0 + (Math.cos(a) * p.r * j) / Math.max(0.25, Math.cos(p.lat));
    let x = Math.cos(lat) * Math.sin(lon);
    let y = -Math.sin(lat);
    if (Math.cos(lat) * Math.cos(lon) < 0) {
      // round the edge: pin it to the rim so the shape doesn't fold back
      const n = Math.hypot(x, y) || 1;
      x /= n;
      y /= n;
    }
    return [cx + x * R, cy + y * R];
  });
  ctx.beginPath();
  const mid = (i: number) => {
    const a = pts[i % pts.length];
    const b = pts[(i + 1) % pts.length];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
  };
  const m0 = mid(0);
  ctx.moveTo(m0[0], m0[1]);
  for (let i = 1; i <= pts.length; i++) {
    const c = pts[i % pts.length];
    const m = mid(i);
    ctx.quadraticCurveTo(c[0], c[1], m[0], m[1]);
  }
  ctx.closePath();
  return true;
}

/** `turn`: how far it has spun (radians). `sun`: where the light comes from, as an offset from the centre
 *  in radii (default upper left). `alpha` fades the whole planet. */
export function drawEarth(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  R: number,
  turn: number,
  look: EarthLook,
  { sun = [-0.45, -0.7] as [number, number], alpha = 1 } = {},
) {
  if (alpha <= 0 || R <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TAU);
  ctx.save();
  ctx.clip();
  const sea = ctx.createRadialGradient(cx + sun[0] * R * 0.6, cy + sun[1] * R * 0.6, 0, cx, cy, R);
  sea.addColorStop(0, "#3f95db");
  sea.addColorStop(0.6, "#1d5c9e");
  sea.addColorStop(1, "#0d3361");
  ctx.fillStyle = sea;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  for (const p of look.lands) {
    if (!patchPath(ctx, p, cx, cy, R, turn)) continue;
    ctx.fillStyle = p.tint < 0.6 ? "#4d8a3e" : p.tint < 0.85 ? "#8f8a52" : "#b59b62";
    ctx.fill();
  }
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  for (const p of look.clouds) if (patchPath(ctx, p, cx, cy, R, turn * 1.2)) ctx.fill();
  // night side
  const sx = cx + sun[0] * R;
  const sy = cy + sun[1] * R;
  const night = ctx.createRadialGradient(sx, sy, R * 0.2, sx, sy, R * 2.1);
  night.addColorStop(0, "rgba(0,0,0,0)");
  night.addColorStop(0.5, "rgba(2,6,18,0.15)");
  night.addColorStop(1, "rgba(2,6,18,0.85)");
  ctx.fillStyle = night;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  ctx.restore();
  // atmosphere: a thin bright rim fading into space
  const air = ctx.createRadialGradient(cx, cy, R * 0.97, cx, cy, R * 1.07);
  air.addColorStop(0, rgba("#9fd4ff", 0));
  air.addColorStop(0.25, rgba("#9fd4ff", 0.6));
  air.addColorStop(1, rgba("#3d8bff", 0));
  ctx.fillStyle = air;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 1.07, 0, TAU);
  ctx.fill();
  ctx.restore();
}
