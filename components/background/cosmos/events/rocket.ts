// Rocket to orbit: a small rocket lifts off from Earth's edge in a puff of smoke, leans over as it climbs,
// drops its first stage (which tumbles back), cuts its engine, opens its solar panels and coasts along its
// orbit, drawn as a dashed line behind it.
import { clamp01, easeInOut, envelope, lerp, phase, rgba } from "@/lib/cosmos";
import { disc, glow, lightMode } from "@/components/background/cosmos/paint";
import { drawEarth, earthSetup, type EarthLook } from "@/components/background/cosmos/earth";
import { cosmicEvent } from "@/components/background/cosmos/types";

const SEP = 0.36; // first stage drops
const CUT = 0.58; // engine off
type State = { earth: EarthLook; puffs: [number, number, number][] };

export const rocket = cosmicEvent<State>({
  id: "rocket",
  name: "Rocket to orbit",
  about: "A rocket lifts off, drops its first stage, opens its solar panels and settles into orbit.",
  ms: 18000,
  setup: (rand) => ({
    earth: earthSetup(rand),
    puffs: Array.from({ length: 40 }, () => [rand() - 0.5, rand(), 0.6 + rand() * 0.8]),
  }),
  draw: (ctx, t, st, s) => {
    const { w, h, dark, sec } = st;
    const a = envelope(t, 0.06, 0.1);
    const R = Math.max(w, h) * 0.75;
    const C: [number, number] = [w * 0.5, h + R * 0.9];
    const top = h * 0.5; // orbit height above the ground
    const a0 = -0.34;
    // where the rocket is at progress u: climbs fast, leans over, then keeps going round
    const where = (u: number) => {
      const climb = easeInOut(phase(u, 0.05, CUT + 0.04));
      const go = phase(u, 0.05, 1);
      const ang = a0 + 0.95 * go ** 1.8;
      const r = R + top * climb;
      return { x: C[0] + r * Math.sin(ang), y: C[1] - r * Math.cos(ang), climb };
    };
    drawEarth(ctx, C[0], C[1], R, sec * 0.02, s.earth, { alpha: a });

    const now = where(t);
    const ahead = where(Math.min(1, t + 0.003));
    const head = Math.atan2(ahead.y - now.y, ahead.x - now.x) || -Math.PI / 2;
    const L = Math.max(14, Math.min(w, h) * 0.03); // rocket length

    // the orbit appears once it is there
    const orbitShow = phase(t, CUT, CUT + 0.12);
    if (orbitShow > 0) {
      ctx.strokeStyle = rgba(dark ? "#9ec4ff" : "#3a5fc8", 0.45 * orbitShow * a);
      ctx.setLineDash([6, 8]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(C[0], C[1], R + top, -Math.PI / 2 - 0.9, -Math.PI / 2 + 0.9);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // smoke low down, a thin trail higher up
    ctx.lineCap = "round";
    const back = 0.16;
    for (let i = 24; i >= 1; i--) {
      const u0 = t - (back * i) / 24;
      const u1 = t - (back * (i - 1)) / 24;
      if (u0 < 0.05 || u0 > CUT) continue;
      const p0 = where(u0);
      const p1 = where(Math.min(u1, CUT));
      const low = 1 - clamp01(p0.climb * 3);
      const age = i / 24;
      ctx.strokeStyle = rgba(dark ? "#c8ced8" : "#8a93a3", (0.08 + 0.5 * low) * (1 - age) * a);
      ctx.lineWidth = lerp(2, 12, low) * (0.5 + age);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
    // the launch cloud on the ground
    const pad = where(0.05);
    const cloud = phase(t, 0.04, 0.08) * (1 - phase(t, 0.15, 0.4));
    for (const [dx, dy, r] of s.puffs) {
      const spread = phase(t, 0.04, 0.3);
      disc(
        ctx,
        pad.x + dx * L * 6 * (0.4 + spread),
        pad.y - dy * L * 1.2 * spread,
        r * L * 0.6 * (0.5 + spread),
        rgba(dark ? "#d5dae2" : "#9aa3b2", 0.18 * cloud * a),
      );
    }

    // the dropped first stage tumbles back down
    if (t > SEP) {
      const k = phase(t, SEP, SEP + 0.22);
      if (k < 1) {
        const sep = where(SEP);
        const sepAhead = where(SEP + 0.003);
        const sh = Math.atan2(sepAhead.y - sep.y, sepAhead.x - sep.x);
        const tau = (t - SEP) * 18;
        const bx = sep.x + Math.cos(sh) * tau * 14 - Math.cos(sh) * L * 0.5;
        const by = sep.y + Math.sin(sh) * tau * 14 + 6 * tau * tau;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(sh + tau * 1.6);
        ctx.globalAlpha = a * (1 - k);
        ctx.fillStyle = dark ? "#cfd6e0" : "#5c6675";
        ctx.fillRect(-L * 0.25, -L * 0.13, L * 0.5, L * 0.26);
        ctx.restore();
      }
    }

    // the rocket (or, after the cut, the satellite)
    ctx.save();
    ctx.translate(now.x, now.y);
    ctx.rotate(head);
    ctx.globalAlpha = a;
    const burning = t > 0.05 && t < CUT;
    const flick = 0.8 + 0.2 * Math.sin(sec * 40);
    const tailX = t < SEP ? -L * 0.5 : -L * 0.05;
    if (burning) {
      lightMode(ctx, dark);
      const fl = L * (0.5 + 0.25 * flick) * (t < SEP ? 1 : 0.7);
      const g = ctx.createLinearGradient(tailX, 0, tailX - fl, 0);
      g.addColorStop(0, rgba("#fff3c4", 0.95));
      g.addColorStop(0.4, rgba("#ff9a3c", 0.8));
      g.addColorStop(1, rgba("#ff5a1a", 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(tailX, -L * 0.09);
      ctx.lineTo(tailX - fl, 0);
      ctx.lineTo(tailX, L * 0.09);
      ctx.fill();
      glow(ctx, tailX, 0, L * 0.6, "#ffb347", 0.5 * flick);
      ctx.globalCompositeOperation = "source-over";
    }
    const hull = dark ? "#eef2f7" : "#3b4656";
    ctx.fillStyle = hull;
    if (t < SEP) ctx.fillRect(-L * 0.5, -L * 0.11, L * 0.55, L * 0.22); // first stage
    if (t < CUT + 0.02) {
      ctx.fillRect(-L * 0.05, -L * 0.09, L * 0.35, L * 0.18); // second stage
      ctx.beginPath(); // nose
      ctx.moveTo(L * 0.3, -L * 0.09);
      ctx.lineTo(L * 0.5, 0);
      ctx.lineTo(L * 0.3, L * 0.09);
      ctx.fill();
    } else {
      // the satellite: a small body and two solar panels that unfold
      const open = easeInOut(phase(t, CUT + 0.03, CUT + 0.12));
      ctx.fillRect(-L * 0.1, -L * 0.1, L * 0.2, L * 0.2);
      ctx.fillStyle = dark ? "#5b8cff" : "#2f5fd0";
      for (const side of [-1, 1]) {
        const reach = L * 0.55 * open;
        ctx.fillRect(-L * 0.08, side > 0 ? L * 0.12 : -L * 0.12 - reach, L * 0.16, reach);
      }
      const blink = (Math.sin(sec * 3) + 1) / 2 > 0.85 ? 1 : 0;
      if (blink) disc(ctx, L * 0.1, 0, 1.6, "#ff5a5a");
    }
    ctx.restore();
  },
});
