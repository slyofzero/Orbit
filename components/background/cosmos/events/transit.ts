// A planet crosses its star: a small dark planet passes in front of a big star and the star's light dips,
// drawn as a light curve underneath as it happens (how most planets round other stars are found). The dip
// is drawn far deeper than it really is, so it can be seen.
import { envelope, lerp, phase, rgba } from "@/lib/cosmos";
import { disc, glow, lightMode, TAU } from "@/components/background/cosmos/paint";
import { cosmicEvent } from "@/components/background/cosmos/types";

const RP = 0.13; // planet radius, in star radii
const CHORD = 0.28; // how far below the star's middle it crosses
const FROM = 0.12;
const TO = 0.78;

/** Area of overlap of two circles (radii r1, r2, centres d apart). */
function overlap(r1: number, r2: number, d: number) {
  if (d >= r1 + r2) return 0;
  if (d <= Math.abs(r1 - r2)) return Math.PI * Math.min(r1, r2) ** 2;
  const a1 = Math.acos((d * d + r1 * r1 - r2 * r2) / (2 * d * r1));
  const a2 = Math.acos((d * d + r2 * r2 - r1 * r1) / (2 * d * r2));
  return r1 * r1 * a1 + r2 * r2 * a2 - 0.5 * Math.sqrt((-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2));
}

/** Planet position (in star radii from its middle) at progress t. */
const planetX = (t: number) => lerp(-2.2, 2.2, phase(t, FROM, TO));

/** How much of the star's light is blocked (0..1 of the deepest dip), with the edge dimmer than the middle. */
function blocked(t: number) {
  const x = planetX(t);
  const d = Math.hypot(x, CHORD);
  const edge = Math.min(1, d);
  const shine = 1 - 0.6 * (1 - Math.sqrt(Math.max(0, 1 - edge * edge)));
  const deepest = Math.PI * RP * RP * (1 - 0.6 * (1 - Math.sqrt(1 - CHORD * CHORD)));
  return (overlap(1, RP, d) * shine) / deepest;
}

export const transit = cosmicEvent<null>({
  id: "transit",
  name: "Planet crosses its star",
  about: "A planet passes in front of its star, and the star's light dips on a little chart below.",
  ms: 16000,
  setup: () => null,
  draw: (ctx, t, st) => {
    const { w, h, dark } = st;
    const a = envelope(t, 0.08, 0.1);
    const R = Math.min(w, h) * 0.12;
    const cx = w * 0.7;
    const cy = h * 0.3;
    // the star, brighter in the middle than at the edge
    lightMode(ctx, dark);
    glow(ctx, cx, cy, R * 2.4, dark ? "#ffb85c" : "#f0a23a", 0.45 * a);
    ctx.globalCompositeOperation = "source-over";
    const body = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    body.addColorStop(0, "#fff3d0");
    body.addColorStop(0.7, "#ffc766");
    body.addColorStop(1, "#e8822a");
    ctx.globalAlpha = a;
    disc(ctx, cx, cy, R, body);
    // its orbit, seen edge-on, and the planet
    ctx.strokeStyle = rgba(dark ? "#cfe0ff" : "#3b4b63", 0.25);
    ctx.setLineDash([4, 6]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - R * 2.6, cy + R * CHORD);
    ctx.lineTo(cx + R * 2.6, cy + R * CHORD);
    ctx.stroke();
    ctx.setLineDash([]);
    const px = cx + planetX(t) * R;
    const py = cy + R * CHORD;
    const onStar = Math.hypot(px - cx, py - cy) < R * (1 + RP);
    disc(ctx, px, py, R * RP, dark ? "#0b0f1a" : "#1d2433");
    if (onStar) {
      ctx.strokeStyle = rgba("#8fd0ff", 0.7);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, R * RP + 1, 0, TAU);
      ctx.stroke();
    }

    // the light curve, drawn up to now
    const left = cx - R * 2.2;
    const right = cx + R * 2.2;
    const top = cy + R * 1.55;
    const tall = R * 0.6;
    const ink = dark ? "#cfe3ff" : "#24324a";
    ctx.strokeStyle = rgba(ink, 0.25);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left, top - 6);
    ctx.lineTo(left, top + tall + 4);
    ctx.lineTo(right, top + tall + 4);
    ctx.stroke();
    const end = phase(t, FROM, TO);
    if (end > 0) {
      ctx.strokeStyle = rgba(ink, 0.85);
      ctx.lineWidth = 2;
      ctx.beginPath();
      const steps = Math.ceil(end * 160);
      let ly = top;
      for (let i = 0; i <= steps; i++) {
        const u = (i / 160) * (TO - FROM) + FROM;
        const lx = lerp(left, right, i / 160);
        ly = top + blocked(Math.min(u, t)) * tall * 0.9;
        if (i === 0) ctx.moveTo(lx, ly);
        else ctx.lineTo(lx, ly);
      }
      ctx.stroke();
      disc(ctx, lerp(left, right, Math.min(end, 1)), ly, 3.5, rgba(dark ? "#8fd0ff" : "#2f6fd0", 1));
    }
    ctx.globalAlpha = 1;
  },
});
