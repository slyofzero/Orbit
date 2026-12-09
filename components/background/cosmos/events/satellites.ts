// Satellite train (three.js), in the same shader style as the black hole and the pulsar. A string of pearls
// crosses a twilight sky in single file: thirty satellites, each a tiny sunlit spark with a short streak.
// Halfway across, a ripple of glints runs down the train as each one's solar panels catch the Sun in turn;
// then, one by one, they pass into Earth's shadow, reddening like a sunset (white, orange, deep red) before
// going dark. A brighter space station crosses the other way and does the same, and once a stray satellite
// flares brilliantly with a four-pointed glint. Behind: twinkling stars, a faint Milky Way with dust lanes
// and the last of the dusk low on the side where the Sun set. Everything is worked out from progress t.
import type * as THREE from "three";
import { fade, lerp, phase, smooth } from "@/lib/cosmos";
import { NOISE3 } from "@/components/background/cosmos/glsl";
import { cosmicEvent, type Space, type Stage } from "@/components/background/cosmos/types";

const MS = 20000;
const COUNT = 30;
const GLINT_AT = 0.45; // where along the path each satellite's panels catch the Sun
const SHADOW = 0.78; // past here along the path they are in Earth's shadow

const INK = {
  dark: {
    sat: "#eef4ff",
    warm: "#ffae5a",
    red: "#ff4a3a",
    iss: "#fff1cf",
    star: "#e8efff",
    milky: "#9fb4ff",
    dusk: "#ff8a4a",
    duskHigh: "#3f6fd8",
  },
  light: {
    sat: "#1e2c5a",
    warm: "#b8561a",
    red: "#a3231a",
    iss: "#6a4510",
    star: "#2c3d9e",
    milky: "#3a4fb0",
    dusk: "#c2561a",
    duskHigh: "#2a4fb0",
  },
};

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
  uniform float uLight; // 1 in the light theme
  uniform vec4 uS[${COUNT}]; // x, y (px), how sunlit (0..1), glint (0..1)
  uniform vec4 uT[${COUNT}]; // reddening (0..1), shown (0..1), brightness, twinkle phase
  uniform vec2 uVel; // the train's direction of travel
  uniform vec4 uIss; // x, y, how sunlit, reddening
  uniform vec2 uIssVel;
  uniform float uIssShow;
  uniform vec3 uFlare; // x, y, strength
  uniform vec3 uSat;
  uniform vec3 uWarm;
  uniform vec3 uRed;
  uniform vec3 uIssCol;
  uniform vec3 uStar;
  uniform vec3 uMilky;
  uniform vec3 uDusk;
  uniform vec3 uDuskHigh;
  ${NOISE3}

  vec3 col = vec3(0.0);
  float alpha = 0.0;
  // light: added in the dark theme, laid over the page (darker ink) in the light theme
  void shine(vec3 c, float I) {
    col += c * I * (1.0 - uLight);
    float k = clamp(I, 0.0, 1.0) * uLight * 0.85;
    col = col * (1.0 - k) + c * k;
    alpha = alpha * (1.0 - k) + k;
  }
  vec3 sunsetCol(float warm) {
    return mix(mix(uSat, uWarm, smoothstep(0.0, 0.55, warm)), uRed, smoothstep(0.55, 1.0, warm));
  }
  // a spark with a short streak behind it (len px), sigma px wide
  float spark(vec2 d, vec2 vel, float len, float size) {
    float along = dot(d, vel);
    float across = dot(d, vec2(-vel.y, vel.x));
    float back = clamp(-along, 0.0, len);
    float ds = length(vec2(along + back, across));
    float fadeBack = 1.0 - 0.7 * back / max(len, 1e-3);
    return (exp(-ds * ds / (size * size)) * 1.3 + exp(-ds / (size * 3.5)) * 0.22) * fadeBack;
  }
  // a four-pointed glint
  float glint(vec2 d, float s) {
    float r = length(d);
    float th = atan(d.y, d.x) + 0.3;
    float rays = pow(abs(cos(th * 2.0)), 40.0) * exp(-r / (s * 9.0));
    return exp(-r * r / (s * s * 0.6)) * 2.0 + exp(-r / (s * 2.2)) * 0.5 + rays * 0.9;
  }

  void main() {
    vec2 px = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
    vec2 q = px / uRes;
    float sec = uSec;

    // the sky: dusk low on the side where the Sun set, a faint Milky Way, twinkling stars
    float dusk = exp(-(1.0 - q.y) / 0.2) * exp(-q.x / 0.55);
    shine(mix(uDusk, uDuskHigh, smoothstep(0.0, 0.35, 1.0 - q.y)), dusk * 0.28);
    float band = (q.y - (0.95 - q.x * 0.9)) * 3.0;
    float milky = exp(-band * band) * smoothstep(0.35, 0.8, fbm(vec3(px / 260.0, 4.0)));
    milky *= 1.0 - 0.8 * smoothstep(0.45, 0.65, fbm(vec3(px / 70.0, 9.0)));
    shine(uMilky, milky * 0.07 * (1.0 - uLight * 0.6));
    vec2 cell = floor(px / 8.0);
    float hs = hash(vec3(cell, 3.0));
    if (hs > 0.962) {
      vec2 at = (cell + 0.2 + 0.6 * vec2(hash(vec3(cell, 1.0)), hash(vec3(cell, 2.0)))) * 8.0;
      float size = 0.5 + 1.1 * pow(hash(vec3(cell, 4.0)), 3.0);
      float ds = length(px - at);
      float st = exp(-ds * ds / (size * size)) * (0.55 + 0.45 * sin(sec * (1.0 + 3.0 * hs) + hs * 60.0));
      shine(uStar, st * 0.55);
    }

    // the train
    for (int k = 0; k < ${COUNT}; k++) {
      vec4 S = uS[k];
      vec4 T = uT[k];
      if (T.y <= 0.0) continue;
      vec2 d = px - S.xy;
      if (dot(d, d) > 4900.0) continue;
      float lit = S.z;
      float tw = 0.82 + 0.18 * sin(sec * 2.6 + T.w);
      float I = spark(d, uVel, 6.0 * lit, 1.15) * lit * T.z * tw;
      float g = S.w;
      if (g > 0.0) I += glint(d, 1.0 + 1.6 * g) * g * 1.4;
      shine(mix(sunsetCol(T.x), vec3(1.0), g * 0.5 * (1.0 - uLight)), I * T.y);
    }

    // the space station, crossing the other way
    if (uIssShow > 0.0) {
      vec2 d = px - uIss.xy;
      float I = spark(d, uIssVel, 16.0 * uIss.z, 1.9) * 1.6 * uIss.z;
      I += exp(-length(d) / 9.0) * 0.25 * uIss.z;
      shine(mix(uIssCol, sunsetCol(uIss.w), smoothstep(0.0, 0.3, uIss.w)), I * uIssShow);
    }

    // a stray satellite flares once
    if (uFlare.z > 0.0) {
      vec2 d = px - uFlare.xy;
      shine(uSat, glint(d, 2.2 + 2.5 * uFlare.z) * uFlare.z * 1.3);
    }

    alpha *= uAlpha;
    col *= uAlpha;
    if (max(alpha, max(col.r, max(col.g, col.b))) < 0.002) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

/** The progress at which the leader of the train is p along its path (the other way round from `lead` in frame). */
const leadAt = (p: number) => (p + 0.05) / 1.5;

type State = {
  mat: THREE.ShaderMaterial;
  gaps: number[]; // where each satellite sits behind the leader, along the path
  glints: number[]; // how bright each one's glint is
  offs: number[]; // a little spread in where each one glints
  flare: { t: number; x: number; y: number };
  dark: boolean | null;
};

function setup(rand: () => number, { THREE: T, scene }: Space): State {
  let gap = 0;
  const gaps = Array.from({ length: COUNT }, (_, i) => {
    if (i > 0) gap += 0.017 + rand() * 0.008 + (rand() < 0.08 ? 0.03 : 0); // the odd wider gap
    return gap;
  });
  const vec4s = () => ({ value: Array.from({ length: COUNT }, () => new T.Vector4()) });
  const col = () => ({ value: new T.Color() });
  const mat = new T.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uRes: { value: new T.Vector2(1, 1) },
      uDpr: { value: 1 },
      uSec: { value: 0 },
      uAlpha: { value: 0 },
      uLight: { value: 0 },
      uS: vec4s(),
      uT: vec4s(),
      uVel: { value: new T.Vector2(1, 0) },
      uIss: { value: new T.Vector4() },
      uIssVel: { value: new T.Vector2(-1, 0) },
      uIssShow: { value: 0 },
      uFlare: { value: new T.Vector3() },
      uSat: col(),
      uWarm: col(),
      uRed: col(),
      uIssCol: col(),
      uStar: col(),
      uMilky: col(),
      uDusk: col(),
      uDuskHigh: col(),
    },
    transparent: true,
    premultipliedAlpha: true,
    blending: T.NormalBlending,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  scene.add(quad);
  const twinkle = (u: THREE.Vector4[]) => u.forEach((v) => (v.w = rand() * 10));
  twinkle(mat.uniforms.uT.value);
  return {
    mat,
    gaps,
    glints: Array.from({ length: COUNT }, () => 0.45 + rand() * 0.55),
    offs: Array.from({ length: COUNT }, () => (rand() - 0.5) * 0.04),
    flare: { t: 0.3 + rand() * 0.25, x: 0.15 + rand() * 0.35, y: 0.12 + rand() * 0.2 },
    dark: null,
  };
}

function paintTheme(s: State, dark: boolean) {
  s.dark = dark;
  const ink = dark ? INK.dark : INK.light;
  const u = s.mat.uniforms;
  u.uLight.value = dark ? 0 : 1;
  u.uSat.value.set(ink.sat);
  u.uWarm.value.set(ink.warm);
  u.uRed.value.set(ink.red);
  u.uIssCol.value.set(ink.iss);
  u.uStar.value.set(ink.star);
  u.uMilky.value.set(ink.milky);
  u.uDusk.value.set(ink.dusk);
  u.uDuskHigh.value.set(ink.duskHigh);
}

const bump = (x: number, at: number, width: number) => Math.exp(-(((x - at) / width) ** 2));

function frame(t: number, st: Stage, s: State) {
  const { w, h } = st;
  if (s.dark !== st.dark) paintTheme(s, st.dark);
  const u = s.mat.uniforms;
  u.uRes.value.set(w, h);
  u.uDpr.value = Math.min(2, window.devicePixelRatio || 1);
  u.uSec.value = (t * MS) / 1000;
  u.uAlpha.value = fade(t, MS);

  // the path: a gentle arc from lower left to upper right
  const at = (p: number): [number, number] => [lerp(-0.1, 1.1, p) * w, (0.62 - 0.5 * p + 0.35 * p * p) * h];
  const lead = lerp(-0.05, 1.45, t);
  const [x0, y0] = at(lead);
  const [x1, y1] = at(lead + 0.01);
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  u.uVel.value.set((x1 - x0) / len, (y1 - y0) / len);
  const S = u.uS.value as THREE.Vector4[];
  const T = u.uT.value as THREE.Vector4[];
  for (let i = 0; i < COUNT; i++) {
    const p = lead - s.gaps[i];
    const shown = p > -0.12 && p < 1.15 ? 1 : 0;
    const [x, y] = at(p);
    // into the shadow: reddening first, then dimming to dark
    const warm = smooth(phase(p, SHADOW - 0.07, SHADOW + 0.02));
    const lit = 1 - smooth(phase(p, SHADOW - 0.01, SHADOW + 0.05));
    const glint = bump(p, GLINT_AT + s.offs[i], 0.012) * s.glints[i] * lit;
    S[i].set(x, y, lit, glint);
    T[i].set(warm, shown, 0.9, T[i].w);
  }

  // the space station the other way, brighter and a bit faster, into the shadow near its end
  const iss = phase(t, 0.12, 0.72);
  u.uIssShow.value = iss > 0 && iss < 1 ? 1 : 0;
  u.uIss.value.set(
    lerp(1.05, -0.05, iss) * w,
    lerp(0.12, 0.3, iss) * h,
    1 - smooth(phase(iss, 0.86, 0.95)),
    smooth(phase(iss, 0.78, 0.9)),
  );
  u.uIssVel.value.set(-1.1 * w, 0.18 * h).normalize();

  // the stray flare: up over a second, down over about two
  const f = s.flare;
  const g = smooth(phase(t, f.t, f.t + 0.05)) * (1 - smooth(phase(t, f.t + 0.05, f.t + 0.15)));
  u.uFlare.value.set(f.x * w, f.y * h, g);
}

export const satellites = cosmicEvent<State>({
  id: "satellites",
  name: "Satellite train",
  about:
    "A string of satellites crosses a twilight sky: a ripple of glints runs down it, then each one reddens and goes dark in Earth's shadow.",
  ms: MS,
  setup,
  frame,
  moments: [
    { id: "glints", about: "A ripple of glints runs down the satellite train", at: leadAt(GLINT_AT) },
    { id: "flare", about: "A stray satellite flares brilliantly", at: (s) => s.flare.t + 0.05 },
    { id: "shadow", about: "The satellite train starts to pass into Earth's shadow", at: leadAt(SHADOW) },
    {
      id: "dark",
      about: "The last satellite goes dark in Earth's shadow",
      at: (s) => leadAt(SHADOW + 0.05 + Math.max(...s.gaps)),
    },
  ],
});
