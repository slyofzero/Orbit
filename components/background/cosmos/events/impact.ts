// The dinosaur asteroid (three.js), in the same shader style as the black hole and the pulsar, on V1's layout
// and timings (components/Cosmos.tsx in the "V1" commit): the room dims, stars fall past as the camera starts
// to fall, Earth rises from the bottom, and a burning rock comes in from the top left, growing as it nears.
// Earth is drawn by a shader as a real globe seen near its edge: continents, oceans with a sun glint, drifting
// clouds and a blue rim of air. The rock is a lumpy, cratered 3D body whose leading face glows white-hot, with a
// streaky, flickering plasma trail and embers shed behind it, and the air over the target warms as it nears.
// At the strike: a flash, a shake, a boiling fireball, a billowing dust cloud lit from below, three torn shock
// rings, debris thrown up and falling with streaks, a shock running across the ground, and a front of fire
// spreading out from the white-hot crater, leaving the ground scorched and smoking behind it.
import type * as THREE from "three";
import { clamp01, fade, lerp } from "@/lib/cosmos";
import { NOISE3 } from "@/components/background/cosmos/glsl";
import { glowTexture, pixelScale } from "@/components/background/cosmos/textures";
import { cosmicEvent, type Space, type Stage } from "@/components/background/cosmos/types";

const TOT = 11800; // ms
const HIT = 7200; // ms: the strike
const ROCK_FROM = 1200; // ms: the rock sets off
const ROCK = 19; // the rock's radius in CSS px before it grows
const TAU = Math.PI * 2;

/** CSS cubic-bezier timing: progress x (0..1) → eased progress. */
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (at(x1, x2, mid) < x) lo = mid;
      else hi = mid;
    }
    return at(y1, y2, (lo + hi) / 2);
  };
}
const easeOutCss = bezier(0, 0, 0.58, 1);
const easeInCss = bezier(0.42, 0, 1, 1);
const rockEase = bezier(0.5, 0, 0.85, 0.55);
const ringEase = bezier(0.1, 0.7, 0.3, 1);

/** Progress of a span that starts at `delay` ms and lasts `dur` ms, at time `ms` (null when not running). */
const local = (ms: number, delay: number, dur: number) => {
  const p = (ms - delay) / dur;
  return p < 0 || p > 1 ? null : p;
};
/** Linear keyframes: values at offsets, read at progress p. */
function keys(p: number, frames: [number, number][]) {
  for (let i = 1; i < frames.length; i++) {
    const [o0, v0] = frames[i - 1];
    const [o1, v1] = frames[i];
    if (p <= o1) return lerp(v0, v1, o1 > o0 ? (p - o0) / (o1 - o0) : 1);
  }
  return frames[frames.length - 1][1];
}

// dark red, through orange and yellow, to white-hot
const RAMP = /* glsl */ `
  vec3 ramp(float x) {
    vec3 c = mix(vec3(0.45, 0.06, 0.02), vec3(1.0, 0.42, 0.1), smoothstep(0.0, 0.5, x));
    c = mix(c, vec3(1.0, 0.84, 0.45), smoothstep(0.5, 0.85, x));
    return mix(c, vec3(1.0, 0.98, 0.92), smoothstep(0.85, 1.15, x));
  }
`;

// A quad over the whole screen; the fragment works in CSS pixels, y down, from gl_FragCoord.
const SCREEN_VERTEX = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
const PX = /* glsl */ `
  uniform float uDpr;
  uniform float uH;
  vec2 cssPx() { return vec2(gl_FragCoord.x, uH * uDpr - gl_FragCoord.y) / uDpr; }
`;

const FILL_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  void main() {
    gl_FragColor = vec4(uColor * uAlpha, uAlpha);
  }
`;

// Earth, a globe of radius uR px centred at uC (far below, so only its top shows).
const EARTH_FRAGMENT = /* glsl */ `
  uniform vec2 uC;
  uniform vec2 uImp;
  uniform float uR;
  uniform float uSec;
  uniform float uWarn;
  uniform float uE;
  uniform float uFire;
  uniform float uAlpha;
  ${PX}
  ${NOISE3}
  vec3 normalAt(vec2 px) {
    vec2 d = (px - uC) / uR;
    return vec3(d.x, -d.y, sqrt(max(0.0, 1.0 - dot(d, d))));
  }
  void main() {
    vec2 px = cssPx();
    vec2 d = (px - uC) / uR;
    float rr = length(d);
    float A = 46.0 / uR; // the air's thickness
    if (rr > 1.0 + A * 3.0) discard;
    vec3 ni = normalAt(uImp);
    float near = exp(-pow(length(px - uImp) / 240.0, 2.0));
    vec3 hotAir = vec3(1.0, 0.5, 0.18);

    if (rr >= 1.0) {
      // the air above the edge: blue, warmed over the target, burning after the strike
      float g = exp(-(rr - 1.0) / A * 1.8);
      vec3 air = mix(vec3(0.35, 0.62, 1.0), hotAir, clamp(near * (uWarn + uFire) * 1.4, 0.0, 1.0));
      float a = g * (0.75 + near * (uWarn + uFire) * 0.8);
      gl_FragColor = vec4(air * a, a * 0.9) * uAlpha;
      return;
    }

    vec3 n = normalAt(px);
    // tip it so we look across one hemisphere, and turn it slowly
    float ct = cos(0.9);
    float st = sin(0.9);
    vec3 P = vec3(n.x, n.y * ct - n.z * st, n.y * st + n.z * ct);
    float sp = uSec * 0.03;
    vec3 Q = vec3(P.x * cos(sp) - P.z * sin(sp), P.y, P.x * sin(sp) + P.z * cos(sp));

    // continents and oceans, ice at the poles
    float cont = fbm(Q * 2.2 + 3.0) + 0.45 * fbm(Q * 6.0 + 11.0);
    float land = smoothstep(0.66, 0.7, cont);
    float coast = smoothstep(0.56, 0.68, cont) * (1.0 - land);
    vec3 ocean = mix(vec3(0.02, 0.08, 0.22), vec3(0.05, 0.3, 0.5), coast);
    float dry = fbm(Q * 4.0 + 20.0);
    vec3 ground = mix(vec3(0.16, 0.33, 0.12), vec3(0.58, 0.47, 0.28), smoothstep(0.4, 0.65, dry));
    ground = mix(ground, vec3(0.93, 0.95, 0.98), smoothstep(1.15, 1.3, abs(asin(clamp(Q.y, -1.0, 1.0)))));
    vec3 col = mix(ocean, ground, land);

    // clouds, curling as they drift
    vec3 cq = Q * 3.0 + vec3(uSec * 0.05, 0.0, 0.0);
    float cl = smoothstep(0.48, 0.78, fbm(cq + fbm(cq * 1.5) * 1.2));

    // sunlight from the upper left, a glint on the sea, the blue air thickening towards the edge
    vec3 L = normalize(vec3(-0.45, 0.75, 0.5));
    float ndl = max(dot(n, L), 0.0);
    vec3 lit = col * (0.15 + 0.95 * ndl);
    vec3 hv = normalize(L + vec3(0.0, 0.0, 1.0));
    lit += vec3(1.0, 0.95, 0.8) * pow(max(dot(n, hv), 0.0), 60.0) * (1.0 - land) * (1.0 - cl) * 0.8;
    lit = mix(lit, vec3(0.95, 0.97, 1.0) * (0.3 + 0.8 * ndl), cl * 0.9);
    lit = mix(lit, vec3(0.45, 0.7, 1.0), pow(1.0 - n.z, 8.0) * 0.8);

    float ang = acos(clamp(dot(n, ni), -1.0, 1.0));
    if (uE >= 0.0) {
      float e = uE / 1000.0;
      // a front of fire spreads out from the crater, the ground behind it scorched, smoking and glowing
      float front = 0.32 * (1.0 - exp(-e * 0.55));
      float a2 = ang + (fbm(n * 40.0 + vec3(e * 0.3)) - 0.5) * 0.05;
      float burnt = 1.0 - smoothstep(front - 0.02, front + 0.01, a2);
      lit = mix(lit, vec3(0.08, 0.05, 0.04), burnt * 0.85);
      float flick = 0.6 + 0.8 * noise(n * 80.0 + vec3(e * 2.0));
      lit += hotAir * exp(-pow((a2 - front) / 0.012, 2.0)) * uFire * flick * 1.6;
      lit += hotAir * burnt * uFire * 0.6 * flick * smoothstep(0.55, 0.8, noise(n * 60.0 + vec3(e)));
      // the crater: white-hot, cooling to red
      lit += mix(vec3(1.0, 0.3, 0.05), vec3(1.0, 0.95, 0.8), uFire) * exp(-pow(ang / 0.03, 2.0)) * (0.5 + 1.5 * uFire);
      // the shock running across the ground
      float k = min(e / 2.2, 1.0);
      lit += vec3(1.0, 0.85, 0.6) * exp(-pow((ang - 0.55 * pow(k, 0.6)) / 0.01, 2.0)) * (1.0 - k) * 1.2;
    }
    // before the strike, the air over the target warms
    lit += hotAir * exp(-pow(ang / 0.08, 2.0)) * uWarn * 0.8;
    float a = smoothstep(1.0, 1.0 - 1.5 / uR, rr);
    gl_FragColor = vec4(lit * a, a) * uAlpha;
  }
`;

// What the strike throws up, over the whole screen: the fireball, the dust cloud and the shock rings.
const BLAST_FRAGMENT = /* glsl */ `
  uniform vec2 uImp;
  uniform float uE;
  uniform vec4 uBall; // centre x, y, radius (px), strength
  uniform float uCore;
  uniform vec4 uDust[5]; // centre x, y, radius (px), strength
  uniform vec3 uRing[3]; // scale, strength, line width
  uniform float uAlpha;
  ${PX}
  ${NOISE3}
  ${RAMP}
  void main() {
    vec2 px = cssPx();
    float e = uE / 1000.0;
    vec3 col = vec3(0.0); // premultiplied
    float A = 0.0;

    // the fireball, boiling
    if (uBall.w > 0.0) {
      vec2 q = (px - uBall.xy) / uBall.z;
      float d = length(q);
      if (d < 1.5) {
        float n = fbm(vec3(q * 2.5, e * 0.9));
        float n2 = fbm(vec3(q * 6.0 + 3.0, e * 1.6));
        float shape = smoothstep(1.0, 0.55, d + (n - 0.5) * 0.55 + (n2 - 0.5) * 0.2);
        float heat = (1.0 - d) * 1.1 + n2 * 0.4 - 0.1 + uCore * 0.7 * (1.0 - d);
        float a = shape * uBall.w;
        col = col * (1.0 - a) + ramp(heat * (0.6 + 0.6 * uBall.w)) * a;
        A = A * (1.0 - a) + a;
      }
    }

    // the dust cloud and its puffs: dark, billowing, lit from below by the fire
    for (int k = 0; k < 5; k++) {
      vec4 c = uDust[k];
      if (c.w <= 0.0) continue;
      vec2 q = (px - c.xy) / c.z;
      float d = length(q);
      if (d > 1.6) continue;
      float n = fbm(vec3(q * 2.0 + float(k) * 7.0, e * 0.25));
      float n2 = fbm(vec3(q * 5.0 + float(k) * 3.0, e * 0.4));
      float dens = smoothstep(1.0, 0.3, d + (n - 0.5) * 0.9 + (n2 - 0.5) * 0.25);
      vec3 dc = mix(vec3(0.14, 0.1, 0.08), vec3(0.42, 0.29, 0.21), n * 0.7 + n2 * 0.5);
      dc += vec3(1.0, 0.45, 0.15) * clamp(q.y * 0.8 + 0.25, 0.0, 1.0) * (0.25 + 0.75 * uBall.w) * n2;
      float a = dens * c.w * 0.9;
      col = col * (1.0 - a) + dc * a;
      A = A * (1.0 - a) + a;
    }

    // three flat shock rings, torn and glowing
    vec2 r = px - uImp;
    float ang = atan(r.y * 4.3, r.x);
    for (int i = 0; i < 3; i++) {
      vec3 R = uRing[i];
      if (R.y <= 0.0) continue;
      float de = length(vec2(r.x / 60.0, r.y / 14.0)) / R.x;
      float dpx = (de - 1.0) * R.x * 30.0;
      float tear = 0.55 + 0.9 * fbm(vec3(cos(ang) * 4.0, sin(ang) * 4.0, e * 1.5 + float(i) * 3.0));
      float line = exp(-pow(dpx / (R.z * 1.3), 2.0));
      float glow = exp(-abs(dpx) / (R.z * 5.0 + 6.0)) * 0.45;
      vec3 rc = i == 0 ? vec3(1.0, 0.95, 0.75) : i == 1 ? vec3(1.0, 0.69, 0.29) : vec3(1.0, 0.42, 0.23);
      float k = clamp((line + glow) * R.y * tear, 0.0, 1.0);
      col += mix(rc, vec3(1.0, 0.59, 0.24), 1.0 - line) * k;
      A = clamp(A + k * 0.6, 0.0, 1.0);
    }
    gl_FragColor = vec4(col, A) * uAlpha;
  }
`;

// The rock: lumpy and cratered, lit from the upper left, its leading face glowing hot.
const ROCK_VERTEX = /* glsl */ `
  varying vec3 vN;
  varying vec3 vP;
  void main() {
    vP = position;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const ROCK_FRAGMENT = /* glsl */ `
  uniform vec3 uDir;
  uniform float uHeat;
  uniform float uSec;
  uniform float uAlpha;
  varying vec3 vN;
  varying vec3 vP;
  ${NOISE3}
  ${RAMP}
  void main() {
    vec3 n = normalize(vN);
    float tone = fbm(vP * 3.0);
    float pits = smoothstep(0.55, 0.7, fbm(vP * 5.0 + 4.0));
    vec3 base = mix(vec3(0.17, 0.13, 0.1), vec3(0.55, 0.47, 0.4), tone) * (1.0 - 0.5 * pits);
    vec3 col = base * (0.12 + max(dot(n, normalize(vec3(-0.6, 0.7, 0.5))), 0.0));
    float front = pow(max(dot(n, uDir), 0.0), 2.0) * uHeat;
    float flick = 0.8 + 0.4 * noise(vP * 8.0 + vec3(uSec * 4.0));
    col += ramp(front * 1.3 * flick) * front * 1.5;
    col += vec3(1.0, 0.5, 0.15) * pow(1.0 - max(n.z, 0.0), 3.0) * (0.3 + 0.7 * uHeat);
    gl_FragColor = vec4(col, uAlpha);
  }
`;

// The trail: a tapering flame behind the rock (x from the tail's end, 0, to the head, 1), streaks of plasma
// racing back along it, a white-hot core and a faint blue sheath of glowing air.
const TRAIL_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const TRAIL_FRAGMENT = /* glsl */ `
  uniform float uSec;
  uniform float uAlpha;
  uniform float uHeat;
  varying vec2 vUv;
  ${NOISE3}
  ${RAMP}
  void main() {
    float s = 1.0 - vUv.x;
    float y = (vUv.y - 0.5) * 2.0;
    float hw = pow(1.0 - s, 0.7) * 0.85 + 0.05;
    float body = exp(-pow(y / hw, 2.0) * 2.5);
    float n = fbm(vec3(s * 6.0 - uSec * 6.0, y * 3.0, uSec * 0.7));
    float n2 = fbm(vec3(s * 18.0 - uSec * 11.0, y * 7.0, 3.0));
    float dens = body * (0.45 + 0.9 * n + 0.35 * n2) * smoothstep(1.0, 0.55, s + (n - 0.5) * 0.3);
    float core = exp(-pow(y / (hw * 0.3), 2.0)) * pow(1.0 - s, 3.0) * (0.5 + 0.5 * uHeat);
    float a = clamp(dens * (1.0 - s) * 1.3 + core, 0.0, 1.0) * uAlpha;
    vec3 c = ramp((1.0 - s) * body + core * 0.8 + n2 * 0.15) * a;
    float sheath = exp(-pow(y / (hw * 1.7), 2.0)) * (1.0 - body) * pow(1.0 - s, 2.0) * 0.35 * uAlpha;
    c += vec3(0.45, 0.55, 1.0) * sheath;
    gl_FragColor = vec4(c, clamp(a + sheath, 0.0, 1.0));
  }
`;

// Points in world space: stars, embers and debris. Size in CSS px, colour per point, a hot white core.
const POINT_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uDpr;
  varying float vA;
  varying vec3 vC;
  void main() {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uDpr;
    vA = aAlpha;
    vC = aColor;
  }
`;
const POINT_FRAGMENT = /* glsl */ `
  varying float vA;
  varying vec3 vC;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d) * 4.0;
    if (r2 > 1.0) discard;
    float core = exp(-r2 * 14.0);
    float glow = exp(-r2 * 3.0) * (1.0 - r2);
    float a = vA * clamp(glow * 0.55 + core, 0.0, 1.0);
    gl_FragColor = vec4(mix(vC, vec3(1.0), core * 0.6) * a, a);
  }
`;

type Mat = THREE.ShaderMaterial;
type Cloud = { ox: number; oy: number; r: number; delay: number };
type Bit = { size: number; color: [number, number, number]; sp: number; up: number; land: number; dur: number };
type Pts = {
  pos: Float32Array;
  size: Float32Array;
  alpha: Float32Array;
  color: Float32Array;
  geo: THREE.BufferGeometry;
  mat: Mat;
};
type State = {
  dim: Mat;
  flash: Mat;
  earth: Mat;
  blast: Mat;
  rock: THREE.Mesh;
  rockMat: Mat;
  trail: THREE.Mesh;
  trailMat: Mat;
  bow: THREE.Sprite;
  stars: Pts;
  embers: Pts;
  debris: Pts;
  starSeeds: { x: number; y: number; dur: number; delay: number }[];
  emberSeeds: { at: number; off: number; size: number }[];
  bits: Bit[];
  puffs: Cloud[];
  shake: [number, number][];
  spinAxis: THREE.Vector3;
  ix: number; // the strike's x, as a share of the width
  sx: number; // where the rock starts (share of the width; it starts 80px above the top)
  dark: boolean | null;
};

const TRAIL_LAGS = 5; // samples per piece of debris, for its streak
const hex = (c: string): [number, number, number] => [
  parseInt(c.slice(1, 3), 16) / 255,
  parseInt(c.slice(3, 5), 16) / 255,
  parseInt(c.slice(5, 7), 16) / 255,
];

function setup(rand: () => number, { THREE: T, scene }: Space): State {
  const r = (a: number, b: number) => a + rand() * (b - a);
  const screen = (fragmentShader: string, uniforms: Record<string, { value: unknown }>, order: number) => {
    const m = new T.ShaderMaterial({
      vertexShader: SCREEN_VERTEX,
      fragmentShader,
      uniforms: { uDpr: { value: 1 }, uH: { value: 1 }, uAlpha: { value: 0 }, ...uniforms },
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), m);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    scene.add(mesh);
    return m;
  };
  const v2 = () => ({ value: new T.Vector2() });

  const dim = screen(FILL_FRAGMENT, { uColor: { value: new T.Color("#030510") } }, 0);
  const earth = screen(
    EARTH_FRAGMENT,
    {
      uC: v2(),
      uImp: v2(),
      uR: { value: 1000 },
      uSec: { value: 0 },
      uWarn: { value: 0 },
      uE: { value: -1 },
      uFire: { value: 0 },
    },
    2,
  );
  const blast = screen(
    BLAST_FRAGMENT,
    {
      uImp: v2(),
      uE: { value: -1 },
      uBall: { value: new T.Vector4() },
      uCore: { value: 0 },
      uDust: { value: Array.from({ length: 5 }, () => new T.Vector4()) },
      uRing: { value: Array.from({ length: 3 }, () => new T.Vector3()) },
    },
    7,
  );
  const flash = screen(FILL_FRAGMENT, { uColor: { value: new T.Color("#fff4e0") } }, 9);

  const points = (count: number, order: number): Pts => {
    const geo = new T.BufferGeometry();
    const make = (n: number) => new Float32Array(count * n);
    const pts = { pos: make(3), size: make(1), alpha: make(1), color: make(3) };
    geo.setAttribute("position", new T.BufferAttribute(pts.pos, 3).setUsage(T.DynamicDrawUsage));
    geo.setAttribute("aSize", new T.BufferAttribute(pts.size, 1).setUsage(T.DynamicDrawUsage));
    geo.setAttribute("aAlpha", new T.BufferAttribute(pts.alpha, 1).setUsage(T.DynamicDrawUsage));
    geo.setAttribute("aColor", new T.BufferAttribute(pts.color, 3).setUsage(T.DynamicDrawUsage));
    const mat = new T.ShaderMaterial({
      vertexShader: POINT_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      uniforms: { uDpr: { value: 1 } },
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
    });
    const p = new T.Points(geo, mat);
    p.frustumCulled = false;
    p.renderOrder = order;
    scene.add(p);
    return { ...pts, geo, mat };
  };

  // the rock: a sphere pushed in and out into a lump, with a few bowl-shaped craters
  const geo = new T.IcosahedronGeometry(1, 5);
  const lumps = Array.from({ length: 5 }, () => ({
    d: new T.Vector3(r(-1, 1), r(-1, 1), r(-1, 1)).normalize(),
    k: r(1.5, 3),
    a: r(0.05, 0.12),
    ph: r(0, TAU),
  }));
  const pits = Array.from({ length: 7 }, () => ({
    d: new T.Vector3(r(-1, 1), r(-1, 1), r(-1, 1)).normalize(),
    size: r(0.2, 0.4),
    depth: r(0.06, 0.13),
  }));
  const p = geo.attributes.position as THREE.BufferAttribute;
  const v = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let rad = 0.92;
    for (const l of lumps) rad += l.a * Math.sin(v.dot(l.d) * l.k * Math.PI + l.ph);
    for (const c of pits) {
      const x = Math.acos(Math.min(1, v.dot(c.d))) / c.size;
      if (x < 1.2)
        rad -=
          c.depth * (x < 1 ? 1 - x * x : 0) -
          (x >= 0.85 ? c.depth * 0.35 * Math.sin(((x - 0.85) / 0.35) * Math.PI) : 0);
    }
    p.setXYZ(i, v.x * rad, v.y * rad * 0.9, v.z * rad);
  }
  geo.computeVertexNormals();
  const rockMat = new T.ShaderMaterial({
    vertexShader: ROCK_VERTEX,
    fragmentShader: ROCK_FRAGMENT,
    uniforms: { uDir: { value: new T.Vector3() }, uHeat: { value: 0 }, uSec: { value: 0 }, uAlpha: { value: 0 } },
    transparent: true, // a lumpy body: its own depth keeps near bumps in front of far ones
  });
  const rock = new T.Mesh(geo, rockMat);
  rock.renderOrder = 6;

  const trailMat = new T.ShaderMaterial({
    vertexShader: TRAIL_VERTEX,
    fragmentShader: TRAIL_FRAGMENT,
    uniforms: { uSec: { value: 0 }, uAlpha: { value: 0 }, uHeat: { value: 0 } },
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
  });
  const trail = new T.Mesh(new T.PlaneGeometry(1, 1).translate(-0.5, 0, 0), trailMat);
  trail.frustumCulled = false;
  trail.renderOrder = 3;

  const bow = new T.Sprite(
    new T.SpriteMaterial({ map: glowTexture(T), transparent: true, depthTest: false, depthWrite: false }),
  );
  bow.material.color.set("#ff7a2e");
  bow.renderOrder = 5;
  scene.add(rock, trail, bow);

  const starSeeds = Array.from({ length: 70 }, () => ({
    x: rand(),
    y: r(-0.2, 0.8),
    dur: r(5000, HIT),
    delay: r(0, 2500),
  }));
  const emberSeeds = Array.from({ length: 60 }, () => ({ at: rand(), off: r(-1, 1), size: r(1.5, 3.2) }));
  const bits = Array.from({ length: 46 }, (_, i) => ({
    size: r(4, 9),
    color: hex(["#ffd27a", "#ff7a3a", "#ffffff", "#b9a894"][i % 4]),
    sp: r(-1, 1),
    up: r(140, 520),
    land: r(0, 120),
    dur: r(2400, 4200),
  }));

  return {
    dim,
    flash,
    earth,
    blast,
    rock,
    rockMat,
    trail,
    trailMat,
    bow,
    stars: points(starSeeds.length, 1),
    embers: points(emberSeeds.length, 4),
    debris: points(bits.length * TRAIL_LAGS, 8),
    starSeeds,
    emberSeeds,
    bits,
    puffs: Array.from({ length: 4 }, () => ({ ox: r(-130, 130), oy: r(-60, 40), r: r(70, 120), delay: r(150, 700) })),
    shake: Array.from({ length: 14 }, (_, i) =>
      i === 13 ? [0, 0] : [r(-16, 16) * (1 - i / 14), r(-16, 16) * (1 - i / 14)],
    ),
    spinAxis: new T.Vector3(r(-1, 1), r(-1, 1), r(0.2, 1)).normalize(),
    ix: r(0.42, 0.58),
    sx: r(0.1, 0.25),
    dark: null,
  };
}

/** Glows add up on the dark page; on the light one they are laid over it. */
function paintTheme(s: State, dark: boolean, T: Space["THREE"]) {
  s.dark = dark;
  for (const m of [s.stars.mat, s.embers.mat, s.debris.mat, s.trailMat, s.bow.material]) {
    m.blending = dark ? T.AdditiveBlending : T.NormalBlending;
    m.needsUpdate = true;
  }
}

function frame(t: number, st: Stage, s: State, { THREE: T, camera }: Space) {
  const { w, h, dark, sec } = st;
  if (s.dark !== dark) paintTheme(s, dark, T);
  const ms = t * TOT;
  const g = fade(t, TOT, 3, 3); // the whole scene eases in and out, on top of its own story
  const k = dark ? 1 : 0.85;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const { perPx } = pixelScale(camera, h);

  // the scene shakes for 1.9 s after the strike
  let shx = 0;
  let shy = 0;
  const shake = local(ms, HIT, 1900);
  if (shake !== null) {
    const x = shake * 13;
    const i = Math.min(12, Math.floor(x));
    shx = lerp(s.shake[i][0], s.shake[i + 1][0], x - i);
    shy = lerp(s.shake[i][1], s.shake[i + 1][1], x - i);
  }
  /** CSS px (y down, shaken) → world units at z = 0. */
  const wx = (px: number) => (px + shx - w / 2) * perPx;
  const wy = (py: number) => (h / 2 - py - shy) * perPx;
  const setScreen = (m: Mat) => {
    m.uniforms.uDpr.value = dpr;
    m.uniforms.uH.value = h;
  };

  // the room dims
  s.dim.uniforms.uAlpha.value =
    0.7 *
    g *
    keys(t, [
      [0, 0],
      [0.1, k],
      [0.86, k],
      [1, 0],
    ]);

  // stars fall past as the camera starts to fall
  s.stars.mat.uniforms.uDpr.value = dpr;
  s.starSeeds.forEach((p, i) => {
    const q = local(ms, p.delay, p.dur);
    const e = q === null ? 0 : easeInCss(q);
    const sc = lerp(0.6, 2.2, e);
    s.stars.pos.set([wx(p.x * w), wy(p.y * h + h * 0.5 * e), 0], i * 3);
    s.stars.size[i] = 9 * sc;
    s.stars.alpha[i] =
      q === null
        ? 0
        : 0.85 *
          g *
          keys(e, [
            [0, 0],
            [0.2, k],
            [1, 0],
          ]);
    s.stars.color.set(dark ? [0.92, 0.95, 1] : [1, 0.95, 0.85], i * 3);
  });
  for (const a of Object.values(s.stars.geo.attributes)) a.needsUpdate = true;

  // Earth rises into view, holds, and sinks at the end; the strike lands just below its edge
  const R = Math.max(w * 1.7, 1400) / 2;
  const iy = h * 0.74;
  const lift = keys(easeOutCss(t), [
    [0, 0.62 * h],
    [0.55, 0],
    [0.87, 0],
    [1, 0.62 * h],
  ]);
  const ix = w * s.ix;
  const iyHit = iy + R - Math.sqrt(R * R - (ix - w / 2) ** 2) + 0.02 * h;
  const since = ms - HIT;
  const eu = s.earth.uniforms;
  setScreen(s.earth);
  eu.uAlpha.value = g;
  eu.uC.value.set(w / 2 + shx, iy + lift + R + shy);
  eu.uImp.value.set(ix + shx, iyHit + shy);
  eu.uR.value = R;
  eu.uSec.value = sec;
  eu.uWarn.value = since < 0 ? clamp01((ms - (HIT - 1600)) / 1600) ** 2 : 0;
  eu.uE.value = since >= 0 ? since : -1;
  const fireQ = local(ms, HIT, 4600);
  eu.uFire.value =
    since < 0
      ? 0
      : fireQ === null
        ? 0
        : keys(fireQ, [
            [0, 1],
            [0.5, 0.8],
            [1, 0.15],
          ]);
  if (since >= 0 && fireQ === null) eu.uFire.value = 0.15 * (1 - clamp01((ms - HIT - 4600) / 1500));

  // the rock with the camera riding along: it grows as it comes in
  const sx = w * s.sx;
  const sy = -80;
  const dx = ix - sx;
  const dy = iyHit - sy;
  const rq = local(ms, ROCK_FROM, HIT - ROCK_FROM);
  const flying = rq !== null && ms < HIT;
  s.rock.visible = s.trail.visible = s.bow.visible = flying;
  const ep = s.embers;
  ep.mat.uniforms.uDpr.value = dpr;
  ep.alpha.fill(0);
  if (flying) {
    const e = rockEase(rq);
    const a =
      g *
      keys(e, [
        [0, 0],
        [0.04, 1],
        [1, 1],
      ]);
    const sc = lerp(0.3, 3, e);
    const heat = e ** 1.5;
    const px = sx + dx * e;
    const py = sy + dy * e;
    const ang = Math.atan2(dy, dx); // screen angle (y down)
    const dirX = Math.cos(ang);
    const dirY = -Math.sin(ang); // world, y up
    const rad = ROCK * sc * perPx;

    s.rock.position.set(wx(px), wy(py), 0);
    s.rock.scale.setScalar(rad);
    s.rock.quaternion.setFromAxisAngle(s.spinAxis, sec * 0.6);
    const ru = s.rockMat.uniforms;
    ru.uDir.value.set(dirX, dirY, 0.35).normalize();
    ru.uHeat.value = heat;
    ru.uSec.value = sec;
    ru.uAlpha.value = a;

    const L = 520 * sc * (0.96 + 0.04 * Math.sin(sec * 13) + 0.02 * Math.sin(sec * 31));
    s.trail.position.set(wx(px + dirX * 4 * sc), wy(py + Math.sin(ang) * 4 * sc), 0);
    s.trail.rotation.z = Math.atan2(dirY, dirX);
    s.trail.scale.set(L * perPx, 46 * sc * perPx, 1);
    s.trailMat.uniforms.uSec.value = sec;
    s.trailMat.uniforms.uAlpha.value = a;
    s.trailMat.uniforms.uHeat.value = heat;

    s.bow.position.set(wx(px), wy(py), 0);
    s.bow.scale.setScalar(150 * sc * perPx * (0.95 + 0.1 * Math.sin(sec * 9)));
    s.bow.material.opacity = a * (0.55 + 0.35 * heat);

    // embers shed behind it, drifting off the trail as they cool
    s.emberSeeds.forEach((m, i) => {
      const f = (m.at + sec * 0.7) % 1;
      const along = -L * (0.08 + 0.85 * f);
      const side = (m.off * (8 + 30 * f) + Math.sin(sec * 3 + m.at * 20) * 3 * f) * sc;
      const ex = px + Math.cos(ang) * along - Math.sin(ang) * side;
      const ey = py + Math.sin(ang) * along + Math.cos(ang) * side;
      ep.pos.set([wx(ex), wy(ey), 0], i * 3);
      ep.size[i] = m.size * (1 - 0.5 * f) * sc * 3;
      ep.alpha[i] = 0.9 * (1 - f) * a;
      ep.color.set(f < 0.35 ? [1, 0.9, 0.63] : [1, 0.48, 0.23], i * 3);
    });
  }
  for (const at of Object.values(ep.geo.attributes)) at.needsUpdate = true;

  // the flash
  const fq = local(ms, HIT, 1500);
  s.flash.uniforms.uAlpha.value =
    fq === null
      ? 0
      : 0.95 *
        k *
        keys(easeOutCss(fq), [
          [0, 0],
          [0.12, 1],
          [1, 0],
        ]);

  // the fireball, the dust cloud and its puffs, the shock rings
  const bu = s.blast.uniforms;
  setScreen(s.blast);
  bu.uAlpha.value = g;
  bu.uImp.value.set(ix + shx, iyHit + shy);
  bu.uE.value = Math.max(0, since);
  const bq = since < 0 ? null : local(ms, HIT, 3200);
  if (bq !== null) {
    const e = easeOutCss(bq);
    bu.uBall.value.set(
      ix + shx,
      iyHit - 80 + shy,
      210 *
        keys(e, [
          [0, 0.2],
          [0.3, 1.8],
          [1, 2.8],
        ]) *
        0.85,
      keys(e, [
        [0, 1],
        [0.3, 1],
        [1, 0],
      ]),
    );
    bu.uCore.value = 1 - Math.min(1, bq / 0.4);
  } else bu.uBall.value.set(0, 0, 1, 0);
  const clouds = [
    ...s.puffs.map((p) => ({ ...p, x: p.ox, y: -160 + p.oy })),
    { ox: 0, oy: 0, x: 0, y: -160, r: 180, delay: 0 },
  ];
  clouds.forEach((c, i) => {
    const q = since < 0 ? null : local(ms, HIT + c.delay, 5600 - c.delay);
    const slot = bu.uDust.value[i] as THREE.Vector4;
    if (q === null) {
      slot.set(0, 0, 1, 0);
      return;
    }
    const e = easeOutCss(q);
    slot.set(
      ix + c.x + shx,
      iyHit + c.y - 260 * e + shy,
      c.r * lerp(0.4, 2.6, e),
      keys(e, [
        [0, 0],
        [0.2, 0.9],
        [1, 0],
      ]),
    );
  });
  [0, 300, 650].forEach((d, i) => {
    const q = since < 0 ? null : local(ms, HIT + d, 3200);
    const slot = bu.uRing.value[i] as THREE.Vector3;
    if (q === null) {
      slot.set(1, 0, 1);
      return;
    }
    const e = ringEase(q);
    slot.set(lerp(0.2, 22 + i * 5, e), 1 - e, 4 - i);
  });

  // debris thrown up, then falling away, each piece trailing a streak
  const db = s.debris;
  db.mat.uniforms.uDpr.value = dpr;
  db.alpha.fill(0);
  const bitAt = (b: Bit, q: number) => {
    const e = easeOutCss(q);
    if (e <= 0.4) return { x: b.sp * 360 * (e / 0.4), y: -b.up * (e / 0.4), a: 1 };
    const f = easeInCss((e - 0.4) / 0.6);
    return { x: lerp(b.sp * 360, b.sp * 560, f), y: lerp(-b.up, b.land, f), a: 1 - f };
  };
  s.bits.forEach((b, i) => {
    const q = since < 0 ? null : local(ms, HIT, b.dur);
    if (q === null) return;
    for (let j = 0; j < TRAIL_LAGS; j++) {
      const at = bitAt(b, Math.max(0, q - j * 0.01));
      const n = i * TRAIL_LAGS + j;
      const lag = 1 - j / TRAIL_LAGS;
      db.pos.set([wx(ix + at.x), wy(iyHit + at.y), 0], n * 3);
      db.size[n] = b.size * 2.6 * (j === 0 ? 1 : 0.75 * lag);
      db.alpha[n] = g * at.a * (j === 0 ? 1 : 0.5 * lag);
      db.color.set(j === 0 ? b.color : [1, 0.6, 0.3], n * 3);
    }
  });
  for (const at of Object.values(db.geo.attributes)) at.needsUpdate = true;
}

export const impact = cosmicEvent<State>({
  id: "impact",
  name: "Dinosaur asteroid",
  about:
    "The room dims, Earth rises, and a burning asteroid comes in and strikes: flash, shake, fireball, shock rings, dust and a spreading front of fire.",
  ms: TOT,
  moments: [
    { id: "incoming", about: "A burning asteroid heads for Earth", at: ROCK_FROM / TOT },
    { id: "strike", about: "The asteroid strikes Earth", at: HIT / TOT },
  ],
  setup,
  frame,
});
