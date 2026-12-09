// Northern lights (three.js), in the same shader style as the black hole and the pulsar. Four curtains of
// light hang across the top of the sky, each from a wavy lower edge that bends and drifts: fine rays flicker
// up them, bright patches pulse and waves of light run along them, and their colours are not only green:
// each curtain has its own low and high colours (green, teal, pink, magenta, violet, blue) that slide along
// it, with a hot pink fringe under the edge and a soft glow on the sky behind. They grow up from their edges
// as they fade in. A little after the middle a bright front of energy sweeps once across the sky: the curtains
// it passes flare up, grow taller, dip lower and burn white at the edge, then settle. Faint stars twinkle behind. Everything is worked out on the GPU from progress t.
//
// auroraSetup / drawAurora below are the older 2D curtains, still used at the end of the solar storm.
import type * as THREE from "three";
import { fade, lerp, phase, rgba, smooth } from "@/lib/cosmos";
import { NOISE3 } from "@/components/background/cosmos/glsl";
import { lightMode } from "@/components/background/cosmos/paint";
import { cosmicEvent, type Space, type Stage } from "@/components/background/cosmos/types";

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

// ---- the shader northern lights ----

const MS = 20000;
const N = 4; // curtains, back to front

const INK = {
  dark: {
    green: "#3dffa2",
    teal: "#2ee6d6",
    pink: "#ff5fb8",
    magenta: "#f23dff",
    violet: "#9a5cff",
    blue: "#5b7bff",
    fringe: "#ff3f6c",
    star: "#e8efff",
    gain: 1,
  },
  light: {
    green: "#0c8f5c",
    teal: "#0f7f7a",
    pink: "#c2287a",
    magenta: "#a21caf",
    violet: "#5b2bc4",
    blue: "#2a3fb0",
    fringe: "#b8264a",
    star: "#2c3d9e",
    gain: 0.62,
  },
};
type Hue = "green" | "teal" | "pink" | "magenta" | "violet" | "blue";
// each curtain's low and high colours are drawn from these
const LOWS: Hue[] = ["green", "green", "green", "teal", "pink", "magenta"];
const HIGHS: Hue[] = ["pink", "violet", "magenta", "blue", "violet", "pink"];

const VERTEX = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
const FRAGMENT = /* glsl */ `
  uniform vec2 uRes;
  uniform float uDpr;
  uniform float uSec;
  uniform float uAlpha;
  uniform float uGain;
  uniform float uGrow; // how far the curtains have grown up from their edges, 0..1
  uniform float uSurge; // 0..1: how strong the surge is now
  uniform float uFront; // where the surge's bright front is across the screen, in screen heights
  uniform float uDir; // which way it runs: 1 left to right, -1 right to left
  uniform vec4 uA[${N}]; // edge height, wave size, wave count, wave speed
  uniform vec4 uB[${N}]; // phase, height, drift, strength
  uniform vec3 uLow[${N}];
  uniform vec3 uHigh[${N}];
  uniform vec3 uGreen;
  uniform vec3 uViolet;
  uniform vec3 uBlue;
  uniform vec3 uFringe;
  uniform vec3 uStar;
  ${NOISE3}
  void main() {
    vec2 px = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
    vec2 q = px / uRes.y; // in screen heights, y down
    float sec = uSec;
    vec3 col = vec3(0.0);
    float sum = 0.0;
    if (q.y < 0.9) {
      for (int i = 0; i < ${N}; i++) {
        vec4 A = uA[i];
        vec4 B = uB[i];
        float fi = float(i);
        float x = q.x + B.z * sec;
        // the surge: a bright front of energy sweeping once across the sky, leaving the curtains it passed
        // lit up behind it for a while
        float ahead = (q.x - uFront) * uDir; // > 0: not reached yet
        float head = exp(-ahead * ahead / 0.02);
        float wake = ahead < 0.0 ? exp(ahead / 0.7) : 0.0;
        float L = uSurge * clamp(head + 0.75 * wake, 0.0, 1.0);
        // the lower edge: a long slow wave plus a wandering bend
        float wob = noise(vec3(x * 1.4, fi * 5.0, sec * 0.09)) - 0.5;
        float base = A.x + A.y * (0.6 * sin(x * A.z + sec * A.w + B.x) + 0.9 * wob) + 0.035 * L;
        float d = base - q.y; // above the edge when > 0
        float tall = B.y * uGrow * (1.0 + 0.75 * L) * (0.5 + 0.8 * noise(vec3(x * 3.2, fi * 3.0 + 11.0, sec * 0.16)));
        if (d < -0.1 || d > tall * 1.3 + 0.2) continue;
        float h = clamp(d / max(tall, 1e-3), 0.0, 1.5);

        // rays: fine vertical streaks, leaning a little, flickering
        float rx = x + d * 0.22;
        float ray = noise(vec3(rx * 58.0, fi * 9.0, sec * 0.55));
        float fine = noise(vec3(rx * 190.0, fi + 4.0, sec * 1.4));
        ray = 0.22 + 1.25 * ray * ray + 0.7 * fine * fine * fine;
        // the surge sharpens the rays: brighter streaks, darker gaps
        ray = mix(ray, ray * ray * 1.6, L * 0.6);
        // brightness along the curtain: patches that swell and fade, and waves running along it
        float patchB = smoothstep(0.22, 0.72, fbm(vec3(x * 2.3 - sec * 0.11, fi * 3.1, sec * 0.07)));
        float wave = 0.62 + 0.38 * sin(x * 9.0 - sec * 1.5 + fi * 2.1);
        // a sharp bright lower edge, then a long fall to ragged tops
        float dd = max(d, 0.0);
        float lower = smoothstep(-0.012, 0.005, d);
        float prof = lower * (exp(-dd / 0.022) * 0.85 + exp(-dd / (tall * 0.42 + 1e-3)) * 0.8);
        prof *= 1.0 - smoothstep(0.55, 1.15, h);
        float I = prof * ray * mix(patchB, 1.0, L * 0.7) * wave * B.w * (1.0 + 1.8 * L + 1.5 * head * uSurge);
        // a hot pink fringe just under the edge
        float fr = (1.0 - lower) * exp(min(d, 0.0) / 0.012) * patchB * 0.55 * B.w;
        // a soft glow on the sky behind the curtain
        float glow = exp(-abs(d - tall * 0.3) / (0.16 + 0.12 * L)) * (0.3 + patchB + L) * 0.07 * B.w * (1.0 + 2.0 * L);

        // colour: the curtain's own low colour sliding into green and back, then up to its high colour
        float n = 0.5 + 0.5 * sin(x * 1.8 + fi * 1.9 - sec * 0.2);
        float m = 0.5 + 0.5 * sin(x * 1.1 - fi * 2.7 + sec * 0.15);
        vec3 low = mix(uLow[i], uGreen, n * 0.75);
        vec3 high = mix(uHigh[i], uViolet, m * 0.6);
        high = mix(high, uBlue, smoothstep(0.75, 1.1, h) * 0.55);
        vec3 c = mix(low, high, smoothstep(0.12, 0.62, h));
        // the bright edge burns almost white during the surge
        c = mix(c, vec3(1.0), exp(-dd / (0.008 + 0.012 * head)) * lower * (0.25 * L + 0.4 * head * uSurge));

        col += c * (I + glow) + uFringe * fr;
        sum += I + glow + fr;
      }
    }
    // faint stars behind, hidden where the light is bright
    vec2 cell = floor(px / 9.0);
    float hs = hash(vec3(cell, 3.0));
    if (hs > 0.968 && q.y < 0.85) {
      vec2 at = (cell + 0.2 + 0.6 * vec2(hash(vec3(cell, 1.0)), hash(vec3(cell, 2.0)))) * 9.0;
      float size = 0.5 + 1.2 * pow(hash(vec3(cell, 4.0)), 3.0);
      float ds = length(px - at);
      float st = exp(-ds * ds / (size * size)) * (0.5 + 0.5 * sin(sec * (1.0 + 3.0 * hs) + hs * 60.0));
      st *= 0.6 * (1.0 - smoothstep(0.6, 0.9, q.y)) * (1.0 - clamp(sum, 0.0, 1.0));
      col += uStar * st;
      sum += st;
    }
    float a = clamp(sum * uAlpha * uGain, 0.0, 1.0);
    if (a < 0.002) discard;
    gl_FragColor = vec4(col / max(sum, 1e-4) * a, a);
  }
`;

type State = { mat: THREE.ShaderMaterial; lows: Hue[]; highs: Hue[]; dark: boolean | null };

function setup(rand: () => number, { THREE: T, scene }: Space): State {
  const pick = <X>(xs: X[]) => xs[Math.floor(rand() * xs.length)];
  const uA = Array.from({ length: N }, (_, i) => {
    const near = i / (N - 1); // 0 back .. 1 front
    return new T.Vector4(
      0.2 + near * 0.22 + rand() * 0.05,
      0.03 + rand() * 0.035,
      1.8 + rand() * 2.6,
      (0.12 + rand() * 0.22) * (rand() < 0.5 ? -1 : 1),
    );
  });
  const uB = Array.from({ length: N }, (_, i) => {
    const near = i / (N - 1);
    return new T.Vector4(rand() * 10, 0.16 + near * 0.12 + rand() * 0.08, (rand() - 0.5) * 0.02, 0.55 + near * 0.45);
  });
  // one curtain always starts green, so it still reads as the northern lights
  const lows = Array.from({ length: N }, (_, i) => (i === N - 1 ? "green" : pick(LOWS)));
  const highs = Array.from({ length: N }, () => pick(HIGHS));
  const col = () => ({ value: new T.Color() });
  const mat = new T.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uRes: { value: new T.Vector2(1, 1) },
      uDpr: { value: 1 },
      uSec: { value: 0 },
      uAlpha: { value: 0 },
      uGain: { value: 1 },
      uGrow: { value: 0 },
      uSurge: { value: 0 },
      uFront: { value: 0 },
      uDir: { value: rand() < 0.5 ? 1 : -1 },
      uA: { value: uA },
      uB: { value: uB },
      uLow: { value: Array.from({ length: N }, () => new T.Color()) },
      uHigh: { value: Array.from({ length: N }, () => new T.Color()) },
      uGreen: col(),
      uViolet: col(),
      uBlue: col(),
      uFringe: col(),
      uStar: col(),
    },
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  scene.add(quad);
  return { mat, lows, highs, dark: null };
}

function paintTheme(s: State, dark: boolean, T: Space["THREE"]) {
  s.dark = dark;
  const ink = dark ? INK.dark : INK.light;
  s.mat.blending = dark ? T.AdditiveBlending : T.NormalBlending;
  s.mat.needsUpdate = true;
  const u = s.mat.uniforms;
  u.uGain.value = ink.gain;
  s.lows.forEach((hue, i) => (u.uLow.value as THREE.Color[])[i].set(ink[hue]));
  s.highs.forEach((hue, i) => (u.uHigh.value as THREE.Color[])[i].set(ink[hue]));
  u.uGreen.value.set(ink.green);
  u.uViolet.value.set(ink.violet);
  u.uBlue.value.set(ink.blue);
  u.uFringe.value.set(ink.fringe);
  u.uStar.value.set(ink.star);
}

function frame(t: number, st: Stage, s: State, { THREE: T }: Space) {
  if (s.dark !== st.dark) paintTheme(s, st.dark, T);
  const u = s.mat.uniforms;
  u.uRes.value.set(st.w, st.h);
  u.uDpr.value = Math.min(2, window.devicePixelRatio || 1);
  u.uSec.value = (t * MS) / 1000;
  u.uAlpha.value = fade(t, MS, 4.8, 4.8);
  // the curtains grow up from their edges over the first third
  u.uGrow.value = lerp(0.3, 1, 1 - (1 - phase(t, 0, 0.35)) ** 2);
  // the surge: a little after the middle a bright front sweeps once across the screen (48% to 70%), from
  // off one side to off the other; what it passed stays lit and settles slowly (gone by 86%)
  u.uSurge.value = Math.min(smooth(phase(t, 0.46, 0.52)), 1 - smooth(phase(t, 0.68, 0.86)));
  const wide = st.w / st.h;
  const run = smooth(phase(t, 0.48, 0.7));
  u.uFront.value = u.uDir.value > 0 ? lerp(-0.3, wide + 0.3, run) : lerp(wide + 0.3, -0.3, run);
}

export const aurora = cosmicEvent<State>({
  id: "aurora",
  name: "Northern lights",
  about:
    "Curtains of green, pink, magenta and violet light ripple across the sky, flicker with rays, surge, then fade.",
  ms: MS,
  moments: [
    { id: "surge", about: "A bright front of energy sweeps across the northern lights", at: 0.46 },
    { id: "settled", about: "The northern lights settle after the surge", at: 0.86 },
  ],
  setup,
  frame,
});
