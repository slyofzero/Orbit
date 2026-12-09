// A satellite train: a line of tiny lights crossing the sky slowly in single file, each going dark in turn as
// it passes into Earth's shadow; a brighter space station crosses the other way, and a stray one glints.
import { envelope, lerp, phase, rgba } from "@/lib/cosmos";
import { glow, lightMode } from "@/components/background/cosmos/paint";
import { cosmicEvent } from "@/components/background/cosmos/types";

const COUNT = 26;
type State = { wobble: number[]; flash: number };

export const satellites = cosmicEvent<State>({
  id: "satellites",
  name: "Satellite train",
  about: "A line of tiny satellites crosses the sky in single file and fades into Earth's shadow.",
  ms: 18000,
  setup: (rand) => ({ wobble: Array.from({ length: COUNT }, () => rand() * 10), flash: 0.35 + rand() * 0.3 }),
  draw: (ctx, t, st, s) => {
    const { w, h, dark, sec } = st;
    const a = envelope(t, 0.06, 0.06);
    const ink = dark ? "#eef4ff" : "#26344a";
    const diag = Math.hypot(w, h);
    const gap = diag * 0.022;
    // the path: a gentle arc from lower left to upper right
    const at = (u: number): [number, number] => [lerp(-0.1, 1.1, u) * w, (0.62 - 0.5 * u + 0.35 * u * u) * h];
    const shadow = 0.78; // past here along the path, they are in Earth's shadow
    lightMode(ctx, dark);
    for (let i = 0; i < COUNT; i++) {
      const u = t * 1.25 - (i * gap) / diag;
      if (u < 0 || u > 1) continue;
      const [x, y] = at(u);
      const lit = 1 - phase(u, shadow - 0.02, shadow + 0.04);
      const tw = 0.75 + 0.25 * Math.sin(sec * 3 + s.wobble[i]);
      ctx.fillStyle = rgba(ink, a * lit * tw * 0.95);
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
      glow(ctx, x, y, 6, ink, a * lit * tw * 0.35);
    }
    // a space station the other way, brighter and a bit faster
    const iss = phase(t, 0.15, 0.75);
    if (iss > 0 && iss < 1) {
      const x = lerp(1.05, -0.05, iss) * w;
      const y = lerp(0.12, 0.3, iss) * h;
      glow(ctx, x, y, 14, dark ? "#fff4d6" : "#8a5a12", 0.7 * a);
      ctx.fillStyle = rgba(dark ? "#ffffff" : "#5a3a0a", a);
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // a stray satellite catches the sun once (a soft glint, not a strobe)
    const g = phase(t, s.flash, s.flash + 0.04) * (1 - phase(t, s.flash + 0.04, s.flash + 0.1));
    if (g > 0) glow(ctx, w * 0.3, h * 0.2, 22, dark ? "#ffffff" : "#5a3a0a", 0.8 * g * a);
    ctx.globalCompositeOperation = "source-over";
  },
});
