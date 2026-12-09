// A planet crosses its star (three.js), in the same shader style as the black hole and the pulsar: how most
// planets round other stars are found. A big orange star boils (granulation, bright faculae near its edge, dark
// starspots, a flickering prominence loop, streaky gas streaming off it), darker towards its edge. A planet
// slides across it as a black disk with a thin ring of its own air lit from behind, glowing brightest as it
// enters and leaves the star's edge. Underneath, the star's light is measured as it happens: scattered data
// points and a glowing model line that dips as the planet blocks the light, with a small bump where it crosses a
// starspot (the curve is worked out from the star as drawn, lib/transit.ts). The dip is drawn far deeper than
// it really is, so it can be seen; the star itself dims a touch with it.
import type * as THREE from "three";
import { fade, lerp, phase } from "@/lib/cosmos";
import { LIMB, lightCurve, type Spot } from "@/lib/transit";
import { NOISE3 } from "@/components/background/cosmos/glsl";
import { cosmicEvent, type Space, type Stage } from "@/components/background/cosmos/types";

const MS = 16000;
const RP = 0.13; // planet radius, in star radii
const CHORD = 0.28; // how far below the star's middle it crosses
const FROM = 0.12;
const TO = 0.78;
const SPAN = 2.2; // the planet goes from -SPAN to SPAN star radii
const SAMPLES = 128;
const SPOTS: Spot[] = [
  [0.46, 0.3, 0.1, 0.75], // on the planet's path: the bump in the curve
  [0.6, 0.18, 0.045, 0.6],
  [-0.42, -0.38, 0.08, 0.7],
  [-0.3, -0.45, 0.04, 0.6],
];

const INK = {
  dark: {
    core: "#fff3d0",
    mid: "#ffc766",
    edge: "#e2701f",
    glow: "#ff9a3c",
    prom: "#ff5a3a",
    atmo: "#8fd0ff",
    planet: "#000000",
    ink: "#cfe3ff",
    dots: "#8fd0ff",
    hot: "#ffffff",
  },
  light: {
    core: "#fff0c4",
    mid: "#ffb84d",
    edge: "#d8641a",
    glow: "#e8862a",
    prom: "#d9452a",
    atmo: "#2f7fd0",
    planet: "#141b29",
    ink: "#24324a",
    dots: "#2f6fd0",
    hot: "#0d1640",
  },
};

const CLIP = /* glsl */ `
  uniform vec2 uRes;
  vec4 clip(vec2 px) { return vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0); }
`;

// The star and the planet: one quad round the star, in star radii.
const STAR_VERTEX = /* glsl */ `
  uniform vec2 uAt; // px
  uniform float uR; // px
  varying vec2 vP;
  ${CLIP}
  void main() {
    vP = position.xy * 3.2;
    gl_Position = clip(uAt + vec2(vP.x, -vP.y) * uR);
    vP.y = -vP.y; // y down, as on the page
  }
`;
const STAR_FRAGMENT = /* glsl */ `
  uniform float uR;
  uniform float uSec;
  uniform float uAlpha;
  uniform float uDip; // how much light is blocked now, 0..1 of the deepest
  uniform vec2 uPlanet; // in star radii
  uniform vec4 uSpots[${SPOTS.length}];
  uniform vec3 uCore;
  uniform vec3 uMid;
  uniform vec3 uEdge;
  uniform vec3 uGlow;
  uniform vec3 uProm;
  uniform vec3 uAtmo;
  uniform vec3 uPlanetInk;
  varying vec2 vP;
  ${NOISE3}
  float spotShade(float d, float r) {
    return 0.55 * (1.0 - smoothstep(0.8 * r, r, d)) + 0.45 * (1.0 - smoothstep(0.35 * r, 0.5 * r, d));
  }
  void main() {
    vec2 p = vP;
    float rs = length(p);
    float aa = 1.5 / uR;
    vec2 dir = p / max(rs, 1e-4);

    // the surface: boiling granules, darker to the edge, spots, bright faculae near the edge
    float disk = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, rs);
    float mu = sqrt(max(0.0, 1.0 - rs * rs));
    float b = 1.0 - ${LIMB.toFixed(2)} * (1.0 - mu);
    for (int i = 0; i < ${SPOTS.length}; i++) {
      vec4 s = uSpots[i];
      b *= 1.0 - s.w * spotShade(length(p - s.xy), s.z);
    }
    float gran = fbm(vec3(p * 18.0, uSec * 0.15));
    float cells = 1.0 - abs(noise(vec3(p * 38.0, uSec * 0.3)) * 2.0 - 1.0);
    float fac = smoothstep(0.75, 0.97, rs) * smoothstep(0.55, 0.75, noise(vec3(p * 11.0, 4.0))) * 0.25;
    vec3 surf = mix(uEdge, mix(uMid, uCore, mu), sqrt(mu));
    float sb = disk * (b * (0.82 + 0.22 * gran + 0.1 * cells) + fac) * (1.0 - 0.1 * uDip) * 1.25;

    // gas streaming off it, turning slowly, and a soft glow
    float out1 = max(rs - 1.0, 0.0);
    float ca = cos(uSec * 0.04);
    float sa = sin(uSec * 0.04);
    vec2 rd = vec2(dir.x * ca - dir.y * sa, dir.x * sa + dir.y * ca);
    float streak = fbm(vec3(rd * 3.0, out1 * 2.2 - uSec * 0.18));
    float wisp = noise(vec3(rd * 16.0, out1 * 0.8 - uSec * 0.1));
    float halo = (exp(-out1 / 0.16) * 0.6 + exp(-out1 / 0.55) * 0.3 * (0.4 + streak + 0.4 * wisp) + exp(-out1 / 1.3) * 0.08);
    halo *= smoothstep(0.97, 1.0, rs) * (1.0 - smoothstep(2.6, 3.2, max(abs(p.x), abs(p.y))));

    // a prominence: a loop of hot gas arching off the upper left of the edge, flickering
    float th = atan(-p.y, -p.x); // 0 at the left, growing upwards
    float k = clamp((th - 0.45) / 0.32, 0.0, 1.0);
    float arch = 1.0 + 0.13 * sin(3.14159 * k) + 0.015 * sin(uSec * 1.3);
    float inArc = step(0.45, th) * step(th, 0.77);
    float flame = fbm(vec3(p * 30.0, uSec * 0.4));
    float prom = inArc * exp(-(rs - arch) * (rs - arch) / 0.0003) * (0.5 + flame) * 1.3;
    prom += inArc * exp(-(rs - arch) * (rs - arch) / 0.004) * 0.25;
    prom *= smoothstep(0.99, 1.01, rs);

    // the planet: a black disk with a thin ring of its own air lit from behind
    vec2 q = p - uPlanet;
    float dq = length(q);
    // it fades as it passes the ends of the dashed orbit, so it leaves the frame softly
    float away = 1.0 - smoothstep(2.4, 3.0, abs(uPlanet.x));
    float planet = (1.0 - smoothstep(${RP} - aa, ${RP} + aa, dq)) * away;
    float rim = exp(-(dq - ${RP}) * (dq - ${RP}) / 0.00012) * step(${RP}, dq + 0.004);
    float edgeNear = exp(-abs(length(uPlanet) - 1.0) / 0.12);
    float facing = 0.5 + 0.5 * dot(normalize(q + 1e-5), -normalize(uPlanet + 1e-5));
    float onDisk = 1.0 - smoothstep(1.0 - ${RP}, 1.0 + ${RP}, length(uPlanet));
    float atmo = rim * (0.35 * onDisk + 1.6 * edgeNear * facing + 0.12) * away;

    // the orbit, seen edge-on: a faint dashed line
    float oy = (p.y - ${CHORD}) * uR;
    float dash = step(0.45, fract(p.x * uR / 12.0));
    float orbit = exp(-oy * oy / 0.5) * dash * 0.16 * smoothstep(1.0, 1.15, rs) * (1.0 - smoothstep(2.4, 2.6, abs(p.x)));

    float lit = (sb + halo + prom + orbit) * (1.0 - planet);
    vec3 c = (surf * sb + uGlow * halo + uProm * prom + uAtmo * orbit) * (1.0 - planet) + uAtmo * atmo;
    float sum = lit + atmo;
    float la = clamp(sum, 0.0, 1.0);
    vec3 col = c / max(sum, 1e-4) * la;
    // the planet's disk is painted dark (it shows on the light page; on the dark page it adds nothing)
    float pa = planet * 0.92;
    col = col * (1.0 - pa) + uPlanetInk * pa;
    float a = max(la * (1.0 - pa), pa);
    if (a < 0.002) discard;
    gl_FragColor = vec4(col, a) * uAlpha;
  }
`;

// The light curve: axes, a dashed line at full brightness, scattered data points and a glowing model line
// drawn up to now, with a glowing dot at its head.
const CHART_VERTEX = /* glsl */ `
  uniform vec4 uBox; // left, top, width, height px
  varying vec2 vPx;
  ${CLIP}
  void main() {
    vec2 c = position.xy * 0.5 + 0.5;
    vPx = vec2(uBox.x - 14.0 + c.x * (uBox.z + 28.0), uBox.y - 14.0 + (1.0 - c.y) * (uBox.w + 28.0));
    gl_Position = clip(vPx);
  }
`;
const CHART_FRAGMENT = /* glsl */ `
  uniform vec4 uBox;
  uniform vec4 uCurve[${SAMPLES / 4}];
  uniform float uNow; // 0..1 across the chart
  uniform float uSec;
  uniform float uAlpha;
  uniform vec3 uInk;
  uniform vec3 uDots;
  uniform vec3 uHot;
  varying vec2 vPx;
  float hash1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  float val(int i) {
    vec4 v = uCurve[i / 4];
    int j = i - (i / 4) * 4;
    return j == 0 ? v.x : j == 1 ? v.y : j == 2 ? v.z : v.w;
  }
  float curve(float u) {
    float f = clamp(u, 0.0, 1.0) * ${SAMPLES - 1}.0;
    int i = int(floor(f));
    return mix(val(i), val(min(i + 1, ${SAMPLES - 1})), fract(f)) * 0.9;
  }
  void main() {
    float W = uBox.z;
    float H = uBox.w;
    vec2 at = vPx - uBox.xy;
    float u = at.x / W;
    float yv = at.y / H;
    // axes, and a dashed line at full brightness
    float ax = exp(-(at.x + 6.0) * (at.x + 6.0) / 0.5) * step(-8.0, at.y) * step(at.y, H + 6.0);
    ax += exp(-(at.y - H - 6.0) * (at.y - H - 6.0) / 0.5) * step(-6.0, at.x) * step(at.x, W);
    float base = exp(-at.y * at.y / 0.4) * step(0.5, fract(at.x / 8.0)) * step(0.0, at.x) * step(at.x, W) * 0.5;
    float axes = (ax * 0.3 + base * 0.25);

    // the model line, drawn up to now, hot near its head
    float line = 0.0;
    float heat = 0.0;
    if (u >= 0.0 && u <= uNow) {
      float y = curve(u) * H;
      float sl = (curve(u + 0.004) - curve(u - 0.004)) / 0.008 * H / W;
      float d = abs(at.y - y) / sqrt(1.0 + sl * sl);
      heat = exp(-(uNow - u) * W / 50.0);
      line = exp(-d * d / 0.9) * (0.75 + 0.6 * heat) + exp(-d * d / 14.0) * (0.12 + 0.3 * heat);
    }
    // the measurements: scattered points either side of the line
    float bin = floor(u * 96.0);
    float bc = (bin + 0.5) / 96.0;
    float dots = 0.0;
    if (bc >= 0.0 && bc <= 1.0 && bc <= uNow) {
      float yb = curve(bc) + (hash1(bin) + hash1(bin + 31.0) - 1.0) * 0.06;
      vec2 dd = vec2((u - bc) * W, at.y - yb * H);
      float pop = 1.0 + 1.5 * exp(-(uNow - bc) * W / 6.0);
      dots = exp(-dot(dd, dd) / (2.0 * pop)) * 0.75;
    }
    // the head
    vec2 hp = vec2(uNow * W, curve(uNow) * H);
    float hd = length(at - hp);
    float head = (exp(-hd * hd / 6.0) * 1.4 + exp(-hd / 9.0) * 0.35) * step(0.0005, uNow) * (0.85 + 0.15 * sin(uSec * 5.0));

    float soft = axes + line * (1.0 - 0.5 * heat) + dots;
    float hot = line * 0.5 * heat + head;
    float sum = soft + hot;
    float a = clamp(sum * uAlpha, 0.0, 1.0);
    if (a < 0.002) discard;
    vec3 c = (uInk * (axes + line * (1.0 - 0.5 * heat)) + uDots * dots + uHot * hot) / max(sum, 1e-4);
    gl_FragColor = vec4(c * a, a);
  }
`;

type Mat = THREE.ShaderMaterial;
type State = { star: Mat; chart: Mat; curve: number[]; at: { x: number; y: number }; dark: boolean | null };

// the planet keeps its speed before FROM and after TO, so it slides in from beyond the frame and out of it again
const planetX = (t: number) => lerp(-SPAN, SPAN, (t - FROM) / (TO - FROM));
/** When the planet's middle is at x star radii (the other way round from planetX). */
const atX = (x: number) => FROM + ((x + SPAN) / (2 * SPAN)) * (TO - FROM);
/** How far from the star's middle the planet's middle is, along its path, as its edge touches the star's edge. */
const TOUCH = Math.sqrt((1 + RP) ** 2 - CHORD ** 2);

function setup(rand: () => number, { THREE: T, scene }: Space): State {
  const xs = Array.from({ length: SAMPLES }, (_, i) => lerp(-SPAN, SPAN, i / (SAMPLES - 1)));
  const curve = lightCurve(RP, CHORD, SPOTS, xs);
  const material = (vertexShader: string, fragmentShader: string, uniforms: Record<string, { value: unknown }>) =>
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { uRes: { value: new T.Vector2(1, 1) }, uSec: { value: 0 }, uAlpha: { value: 0 }, ...uniforms },
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
    });
  const col = () => ({ value: new T.Color() });
  const add = (m: Mat, order: number) => {
    const o = new T.Mesh(new T.PlaneGeometry(2, 2), m);
    o.frustumCulled = false;
    o.renderOrder = order;
    scene.add(o);
  };
  const star = material(STAR_VERTEX, STAR_FRAGMENT, {
    uAt: { value: new T.Vector2() },
    uR: { value: 1 },
    uDip: { value: 0 },
    uPlanet: { value: new T.Vector2(-SPAN, CHORD) },
    uSpots: { value: SPOTS.map((s) => new T.Vector4(...s)) },
    uCore: col(),
    uMid: col(),
    uEdge: col(),
    uGlow: col(),
    uProm: col(),
    uAtmo: col(),
    uPlanetInk: col(),
  });
  add(star, 0);
  const packed = Array.from(
    { length: SAMPLES / 4 },
    (_, i) => new T.Vector4(curve[i * 4], curve[i * 4 + 1], curve[i * 4 + 2], curve[i * 4 + 3]),
  );
  const chart = material(CHART_VERTEX, CHART_FRAGMENT, {
    uBox: { value: new T.Vector4() },
    uCurve: { value: packed },
    uNow: { value: 0 },
    uInk: col(),
    uDots: col(),
    uHot: col(),
  });
  add(chart, 1);
  return { star, chart, curve, at: { x: rand(), y: rand() }, dark: null };
}

function paintTheme(s: State, dark: boolean, T: Space["THREE"]) {
  s.dark = dark;
  const ink = dark ? INK.dark : INK.light;
  for (const m of [s.star, s.chart]) {
    m.blending = dark ? T.AdditiveBlending : T.NormalBlending;
    m.needsUpdate = true;
  }
  const u = s.star.uniforms;
  u.uCore.value.set(ink.core);
  u.uMid.value.set(ink.mid);
  u.uEdge.value.set(ink.edge);
  u.uGlow.value.set(ink.glow);
  u.uProm.value.set(ink.prom);
  u.uAtmo.value.set(ink.atmo);
  u.uPlanetInk.value.set(ink.planet);
  s.chart.uniforms.uInk.value.set(ink.ink);
  s.chart.uniforms.uDots.value.set(ink.dots);
  s.chart.uniforms.uHot.value.set(ink.hot);
}

function frame(t: number, st: Stage, s: State, { THREE: T }: Space) {
  const { w, h, dark } = st;
  if (s.dark !== dark) paintTheme(s, dark, T);
  const a = fade(t, MS);
  const sec = (t * MS) / 1000;
  const R = Math.min(w, h) * 0.12;
  // a random place each play, with room for the star's glow and the chart below it
  const cx = lerp(Math.min(R * 2.4, w / 2), Math.max(w - R * 2.4, w / 2), s.at.x);
  const cy = lerp(Math.min(R * 2.2, h / 2), Math.max(h - R * 2.4, h / 2), s.at.y);
  const now = phase(t, FROM, TO);
  const f = now * (SAMPLES - 1);
  const i = Math.min(SAMPLES - 2, Math.floor(f));
  const dip = lerp(s.curve[i], s.curve[i + 1], f - i);

  for (const m of [s.star, s.chart]) {
    m.uniforms.uRes.value.set(w, h);
    m.uniforms.uSec.value = sec;
  }
  const u = s.star.uniforms;
  u.uAt.value.set(cx, cy);
  u.uR.value = R;
  u.uDip.value = dip;
  u.uPlanet.value.set(planetX(t), CHORD);
  u.uAlpha.value = a;
  const c = s.chart.uniforms;
  c.uBox.value.set(cx - R * 2.2, cy + R * 1.55, R * 4.4, R * 0.6);
  c.uNow.value = now;
  c.uAlpha.value = a * (dark ? 1 : 0.9);
}

export const transit = cosmicEvent<State>({
  id: "transit",
  name: "Planet crosses its star",
  about:
    "A planet slides across a boiling star, its air lit from behind, and the star's light dips on a chart below, with a bump where it crosses a starspot.",
  ms: MS,
  setup,
  frame,
  moments: [
    { id: "enters", about: "The planet starts to cross its star", at: atX(-TOUCH) },
    { id: "middle", about: "The planet is halfway across its star", at: atX(0) },
    { id: "leaves", about: "The planet leaves its star and the light comes back", at: atX(TOUCH) },
  ],
});
