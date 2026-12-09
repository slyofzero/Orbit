// Meteor shower (three.js), in the same shader style as the black hole and the pulsar. Dozens of meteors streak
// out from one point high in the sky (the radiant), thickest in the middle of the shower. Each one is drawn by a
// shader: a white-hot head, a tail that glows green (oxygen) and cools to orange-red, breaking up and
// flickering as it burns. A few fireballs blaze bigger, shed sparks, burst in a flash near the end of their
// path, light the sky for a moment, and leave a glowing train behind that twists and drifts in the high winds
// as it fades. Behind them: a twinkling starfield, a faint band of the Milky Way and a green airglow low down.
// Everything is worked out on the GPU from progress t, so a scrubbed frame always looks the same.
import type * as THREE from "three";
import { fade, lerp, phase } from "@/lib/cosmos";
import { NOISE3 } from "@/components/background/cosmos/glsl";
import { cosmicEvent, type Space, type Stage } from "@/components/background/cosmos/types";

const MS = 15000;
const COUNT = 90; // ordinary meteors
const FIRE = 5; // fireballs
const TAU = Math.PI * 2;
const RADIANT: [number, number] = [0.84, 0.06]; // as shares of the screen

const INK = {
  dark: {
    head: "#f6f9ff",
    mid: "#7dffc8",
    tail: "#ff7448",
    spark: "#ffd58a",
    train: "#6dffc0",
    trainOld: "#b46cff",
    star: "#e8efff",
    air: "#2fe08a",
    milky: "#9fb4ff",
  },
  light: {
    head: "#1d2c86",
    mid: "#11704e",
    tail: "#b2401f",
    spark: "#b8561a",
    train: "#147a56",
    trainOld: "#6a35b8",
    star: "#2c3d9e",
    air: "#1f8a5c",
    milky: "#3a4fb0",
  },
};

// Shared by every screen-space shader here: CSS pixels (y down) to clip space.
const CLIP = /* glsl */ `
  uniform vec2 uRes;
  vec4 clip(vec2 px) { return vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0); }
`;
// Where a meteor's head is at f (0..1 of its life), from its angle, start distance and run.
const PATH = /* glsl */ `
  uniform vec2 uRad;
  uniform float uDiag;
  vec2 headAt(float ang, float d0, float run, float f) {
    return uRad + vec2(cos(ang), sin(ang)) * (d0 + run * f) * uDiag;
  }
`;

// A meteor: one quad along its path, from a little ahead of the head back to the end of the tail.
const METEOR_VERTEX = /* glsl */ `
  attribute vec2 aCorner; // x: 0 ahead of the head .. 1 the tail's end; y: -1..1 across
  attribute vec4 aA; // at, life, angle, start distance
  attribute vec4 aB; // run, width, fireball, seed
  uniform float uT;
  varying vec2 vC; // px behind the head (negative ahead of it), px across
  varying float vLen;
  varying float vWid;
  varying float vF;
  varying float vFire;
  varying float vSeed;
  ${CLIP}
  ${PATH}
  void main() {
    float f = (uT - aA.x) / aA.y;
    vF = f;
    vFire = aB.z;
    vSeed = aB.w;
    vWid = aB.y;
    if (f <= 0.0 || f >= 1.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    vec2 dir = vec2(cos(aA.z), sin(aA.z));
    vec2 head = headAt(aA.z, aA.w, aB.x, f);
    float len = max(1.0, min(aB.x * f, aB.x * 0.55) * uDiag);
    vLen = len;
    float H = aB.y * mix(6.0, 16.0, aB.z) + 4.0;
    float along = mix(-H, len, aCorner.x);
    vC = vec2(along, aCorner.y * H);
    gl_Position = clip(head - dir * along + vec2(-dir.y, dir.x) * aCorner.y * H);
  }
`;
const METEOR_FRAGMENT = /* glsl */ `
  uniform vec3 uHead;
  uniform vec3 uMid;
  uniform vec3 uTail;
  uniform float uAlpha;
  uniform float uSec;
  varying vec2 vC;
  varying float vLen;
  varying float vWid;
  varying float vF;
  varying float vFire;
  varying float vSeed;
  ${NOISE3}
  void main() {
    float along = vC.x;
    float across = vC.y;
    float s = clamp(along / vLen, 0.0, 1.0);
    float wid = vWid * mix(1.0, 0.3, s);
    // the tail breaks up and flickers as the rock burns away
    float br = noise(vec3(along / mix(9.0, 16.0, vFire) - uSec * 4.0, across / 5.0, vSeed * 17.0));
    float tail = along > 0.0 ? pow(1.0 - s, 1.5) : 0.0;
    float core = exp(-across * across / (wid * wid * 0.3025));
    float sheath = exp(-across * across / (wid * wid * 7.84)) * (0.25 + 0.2 * vFire);
    float trail = tail * (core * (0.55 + 0.8 * br) + sheath * (0.4 + br));
    float hd = length(vec2(along * 0.6, across));
    float head = exp(-hd * hd / (vWid * vWid * 1.4)) * 1.8 + exp(-hd / (vWid * 2.2)) * 0.45;
    float life = pow(max(sin(3.14159 * vF), 0.0), 0.6);
    // a fireball bursts near the end of its path
    float flare = vFire * smoothstep(0.74, 0.86, vF) * (1.0 - smoothstep(0.88, 1.0, vF));
    float burst = flare * exp(-hd / (vWid * 4.5)) * 1.6;
    float b = (trail + head * (1.0 + 2.5 * flare) + burst) * life;
    vec3 c = mix(uHead, uMid, smoothstep(0.02, 0.3, s) * mix(0.45, 1.0, vFire));
    c = mix(c, uTail, smoothstep(0.35, 0.95, s));
    c = mix(c, uHead, clamp(head * 0.8 + smoothstep(1.0, 2.0, b), 0.0, 1.0));
    float a = clamp(b * uAlpha, 0.0, 1.0);
    gl_FragColor = vec4(c * a, a);
  }
`;

// Sparks a fireball sheds along its path, and the burst it throws out at the end.
const SPARK_VERTEX = /* glsl */ `
  attribute vec4 aA; // the fireball's at, life, angle, start distance
  attribute vec4 aB; // the fireball's run; when it leaves (share of the fireball's life); angle; speed px/s
  attribute vec4 aC; // life s, size px, burst, seed
  uniform float uT;
  uniform float uMs;
  uniform float uDpr;
  varying float vAge;
  varying float vSeed;
  ${CLIP}
  ${PATH}
  void main() {
    float age = (uT - (aA.x + aA.y * aB.y)) * uMs / 1000.0;
    if (age < 0.0 || age > aC.x) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
    vec2 dir = vec2(cos(aA.z), sin(aA.z));
    float speed = aB.x * uDiag / (aA.y * uMs / 1000.0); // the fireball's own speed
    vec2 v = dir * speed * mix(0.12, 0.3, aC.z) + vec2(cos(aB.z), sin(aB.z)) * aB.w;
    float drag = (1.0 - exp(-2.5 * age)) / 2.5;
    vec2 p = headAt(aA.z, aA.w, aB.x, aB.y) + v * drag + vec2(0.0, 30.0) * age * age;
    vAge = age / aC.x;
    vSeed = aC.w;
    gl_Position = clip(p);
    gl_PointSize = aC.y * uDpr * (1.0 - 0.5 * vAge);
  }
`;
const SPARK_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uTail;
  uniform float uAlpha;
  uniform float uSec;
  varying float vAge;
  varying float vSeed;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d) * 4.0;
    if (r2 > 1.0) discard;
    float flick = 0.6 + 0.4 * sin(uSec * 31.0 + vSeed * 40.0);
    float a = clamp(exp(-r2 * 2.5) * (1.0 - r2) * pow(1.0 - vAge, 1.5) * flick * uAlpha, 0.0, 1.0);
    vec3 c = mix(mix(vec3(1.0), uColor, 0.6), uTail, smoothstep(0.1, 0.7, vAge));
    gl_FragColor = vec4(c * a, a);
  }
`;

// The glowing train a fireball leaves: a thread of gas along its path that widens, twists and drifts as it fades.
const TRAIN_VERTEX = /* glsl */ `
  attribute vec2 aCorner; // x: 0 path start .. 1 path end; y: -1..1 across
  attribute vec4 aA; // at, life, angle, start distance
  attribute vec4 aB; // run, -, -, seed
  varying vec2 vC; // share along the path, px across
  varying float vLen;
  varying vec2 vMeteor; // at, life
  varying float vSeed;
  ${CLIP}
  ${PATH}
  void main() {
    float H = 90.0;
    vC = vec2(aCorner.x, aCorner.y * H);
    vLen = aB.x * uDiag;
    vMeteor = aA.xy;
    vSeed = aB.w;
    vec2 dir = vec2(cos(aA.z), sin(aA.z));
    vec2 p = headAt(aA.z, aA.w, aB.x, aCorner.x) + vec2(-dir.y, dir.x) * aCorner.y * H;
    gl_Position = clip(p);
  }
`;
const TRAIN_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uOld;
  uniform float uAlpha;
  uniform float uT;
  uniform float uMs;
  uniform float uSec;
  varying vec2 vC;
  varying float vLen;
  varying vec2 vMeteor;
  varying float vSeed;
  ${NOISE3}
  void main() {
    float x = vC.x * vLen;
    // seconds since the head passed this point; only the burning part of the path leaves a train
    float age = (uT - (vMeteor.x + vMeteor.y * vC.x)) * uMs / 1000.0;
    if (age <= 0.0 || vC.x > 0.9) discard;
    float wob = (noise(vec3(x / 140.0, uSec * 0.12, vSeed)) - 0.5) * (8.0 + age * 14.0)
      + (noise(vec3(x / 45.0, uSec * 0.3, vSeed + 5.0)) - 0.5) * age * 5.0;
    float wid = 1.5 + age * 6.0;
    float d = vC.y - wob;
    float body = exp(-d * d / (wid * wid));
    float n = fbm(vec3(x / 35.0, d / (wid * 1.6), uSec * 0.25 + vSeed));
    float b = body * (0.35 + 1.1 * n) * exp(-age / 1.7) * smoothstep(0.0, 0.35, age);
    b *= smoothstep(0.0, 0.12, vC.x) * (1.0 - smoothstep(0.65, 0.9, vC.x));
    vec3 c = mix(uColor, uOld, smoothstep(0.6, 3.0, age));
    float a = clamp(b * 0.6 * uAlpha, 0.0, 1.0);
    gl_FragColor = vec4(c * a, a);
  }
`;

// The sky behind: twinkling stars, a faint band of the Milky Way, a green airglow low down, and a lift of
// light over the whole sky as a fireball bursts.
const SKY_VERTEX = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
const SKY_FRAGMENT = /* glsl */ `
  uniform float uDpr;
  uniform vec2 uRes;
  uniform float uAlpha;
  uniform float uSec;
  uniform vec3 uStar;
  uniform vec3 uAir;
  uniform vec3 uMilky;
  uniform vec3 uFlash; // x, y px, strength
  uniform vec3 uFlashColor;
  ${NOISE3}
  void main() {
    vec2 px = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
    vec2 cell = floor(px / 7.0);
    float h = hash(vec3(cell, 3.0));
    float star = 0.0;
    if (h > 0.962) {
      vec2 at = (cell + 0.2 + 0.6 * vec2(hash(vec3(cell, 1.0)), hash(vec3(cell, 2.0)))) * 7.0;
      float size = 0.5 + 1.3 * pow(hash(vec3(cell, 4.0)), 3.0);
      float d = length(px - at);
      star = exp(-d * d / (size * size)) * (0.55 + 0.45 * sin(uSec * (1.0 + 3.0 * h) + h * 60.0));
    }
    vec2 uv = px / uRes.y;
    // the Milky Way: a soft dusty band from bottom left to top right
    vec2 dir = normalize(vec2(1.0, -0.75));
    float across = dot(uv - vec2(0.1, 1.0), vec2(-dir.y, dir.x));
    float band = exp(-across * across / 0.03) * (0.3 + 0.9 * fbm(vec3(uv * 5.0, 1.0)));
    band *= 1.0 - 0.7 * smoothstep(0.45, 0.7, fbm(vec3(uv * 11.0, 4.0))); // dark dust lanes
    float air = exp(-(1.0 - px.y / uRes.y) / 0.16) * (0.5 + 0.8 * fbm(vec3(px.x / 260.0, px.y / 90.0, uSec * 0.06)));
    float fl = uFlash.z * exp(-length(px - uFlash.xy) / (uRes.y * 0.45));
    vec3 c = uStar * star + uMilky * band * 0.07 + uAir * air * 0.16 + uFlashColor * fl * 0.28;
    float sum = star + band * 0.07 + air * 0.16 + fl * 0.28;
    float a = clamp(sum * uAlpha, 0.0, 1.0);
    gl_FragColor = vec4(c / max(sum, 1e-4) * a, a);
  }
`;

type Mat = THREE.ShaderMaterial;
type Meteor = { at: number; life: number; ang: number; d0: number; run: number; width: number; fire: number };
type State = {
  meteors: Meteor[];
  sky: Mat;
  streaks: Mat;
  sparks: Mat;
  trains: Mat;
  dark: boolean | null;
};

const C4: [number, number][] = [
  [0, -1],
  [0, 1],
  [1, 1],
  [1, -1],
];

/** One quad per row, each corner carrying the row's two vec4s. */
function quadGeometry(T: Space["THREE"], rows: [number[], number[]][]) {
  const n = rows.length;
  const corner = new Float32Array(n * 8);
  const a = new Float32Array(n * 16);
  const b = new Float32Array(n * 16);
  const index: number[] = [];
  rows.forEach(([ra, rb], i) => {
    for (let k = 0; k < 4; k++) {
      corner.set(C4[k], i * 8 + k * 2);
      a.set(ra, i * 16 + k * 4);
      b.set(rb, i * 16 + k * 4);
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 12), 3));
  geo.setAttribute("aCorner", new T.BufferAttribute(corner, 2));
  geo.setAttribute("aA", new T.BufferAttribute(a, 4));
  geo.setAttribute("aB", new T.BufferAttribute(b, 4));
  geo.setIndex(index);
  return geo;
}

function setup(rand: () => number, { THREE: T, scene }: Space): State {
  const r = (a: number, b: number) => a + rand() * (b - a);
  const meteors: Meteor[] = Array.from({ length: COUNT + FIRE }, (_, i) => {
    const fire = i < FIRE ? 1 : 0;
    // more of them in the middle of the shower; the fireballs spread through it
    const at = fire
      ? 0.12 + (i / FIRE) * 0.66 + r(0, 0.06)
      : 0.05 + 0.78 * (0.5 + (rand() + rand() + rand() - 1.5) / 3);
    return {
      at,
      life: (fire ? r(1.5, 1.9) : r(0.45, 1.15)) / (MS / 1000),
      ang: lerp(1.8, 3.3, rand()), // pointing away from the radiant: left and down
      d0: 0.03 + rand() * 0.42,
      run: fire ? r(0.34, 0.42) : r(0.1, 0.3),
      width: fire ? r(2.6, 3.2) : r(0.7, 1.9),
      fire,
    };
  });
  const vecA = (m: Meteor) => [m.at, m.life, m.ang, m.d0];

  const material = (vertexShader: string, fragmentShader: string, uniforms: Record<string, { value: unknown }>) =>
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uRes: { value: new T.Vector2(1, 1) },
        uRad: { value: new T.Vector2() },
        uDiag: { value: 1 },
        uDpr: { value: 1 },
        uT: { value: 0 },
        uMs: { value: MS },
        uSec: { value: 0 },
        uAlpha: { value: 0 },
        ...uniforms,
      },
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
    });
  const add = <O extends THREE.Object3D>(o: O, order: number) => {
    o.frustumCulled = false;
    o.renderOrder = order;
    scene.add(o);
    return o;
  };
  const col = () => ({ value: new T.Color() });

  const sky = material(SKY_VERTEX, SKY_FRAGMENT, {
    uStar: col(),
    uAir: col(),
    uMilky: col(),
    uFlash: { value: new T.Vector3() },
    uFlashColor: col(),
  });
  add(new T.Mesh(new T.PlaneGeometry(2, 2), sky), 0);

  const trains = material(TRAIN_VERTEX, TRAIN_FRAGMENT, { uColor: col(), uOld: col() });
  const fireballs = meteors.filter((m) => m.fire);
  add(
    new T.Mesh(
      quadGeometry(
        T,
        fireballs.map((m) => [vecA(m), [m.run, 0, 0, rand() * 50]]),
      ),
      trains,
    ),
    1,
  );

  const streaks = material(METEOR_VERTEX, METEOR_FRAGMENT, { uHead: col(), uMid: col(), uTail: col() });
  add(
    new T.Mesh(
      quadGeometry(
        T,
        meteors.map((m) => [vecA(m), [m.run, m.width, m.fire, rand() * 50]]),
      ),
      streaks,
    ),
    2,
  );

  // sparks: some shed all along each fireball's path, the rest thrown out in its burst
  const sparkRows: number[][] = [];
  for (const m of fireballs) {
    for (let i = 0; i < 70; i++)
      sparkRows.push([...vecA(m), m.run, r(0.08, 0.95), r(0, TAU), r(10, 50), r(0.4, 1.1), r(1.5, 3), 0, rand()]);
    for (let i = 0; i < 60; i++)
      sparkRows.push([...vecA(m), m.run, r(0.82, 0.9), r(0, TAU), r(60, 240), r(0.6, 1.5), r(1.8, 3.6), 1, rand()]);
  }
  const sparkGeo = new T.BufferGeometry();
  const attr = (from: number) => {
    const arr = new Float32Array(sparkRows.length * 4);
    sparkRows.forEach((row, i) => arr.set(row.slice(from, from + 4), i * 4));
    return new T.BufferAttribute(arr, 4);
  };
  sparkGeo.setAttribute("position", new T.BufferAttribute(new Float32Array(sparkRows.length * 3), 3));
  sparkGeo.setAttribute("aA", attr(0));
  sparkGeo.setAttribute("aB", attr(4));
  sparkGeo.setAttribute("aC", attr(8));
  const sparks = material(SPARK_VERTEX, SPARK_FRAGMENT, { uColor: col(), uTail: col() });
  add(new T.Points(sparkGeo, sparks), 3);

  return { meteors, sky, streaks, sparks, trains, dark: null };
}

function paintTheme(s: State, dark: boolean, T: Space["THREE"]) {
  s.dark = dark;
  const ink = dark ? INK.dark : INK.light;
  for (const m of [s.sky, s.streaks, s.sparks, s.trains]) {
    m.blending = dark ? T.AdditiveBlending : T.NormalBlending;
    m.needsUpdate = true;
  }
  s.sky.uniforms.uStar.value.set(ink.star);
  s.sky.uniforms.uAir.value.set(ink.air);
  s.sky.uniforms.uMilky.value.set(ink.milky);
  s.sky.uniforms.uFlashColor.value.set(ink.mid);
  s.streaks.uniforms.uHead.value.set(ink.head);
  s.streaks.uniforms.uMid.value.set(ink.mid);
  s.streaks.uniforms.uTail.value.set(ink.tail);
  s.sparks.uniforms.uColor.value.set(ink.spark);
  s.sparks.uniforms.uTail.value.set(ink.tail);
  s.trains.uniforms.uColor.value.set(ink.train);
  s.trains.uniforms.uOld.value.set(ink.trainOld);
}

function frame(t: number, st: Stage, s: State, { THREE: T }: Space) {
  const { w, h, dark, sec } = st;
  if (s.dark !== dark) paintTheme(s, dark, T);
  const a = fade(t, MS);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const diag = Math.hypot(w, h);

  // the sky lights up as a fireball bursts
  let flash = 0;
  let fx = 0;
  let fy = 0;
  for (const m of s.meteors) {
    if (!m.fire) continue;
    const f = phase(t, m.at, m.at + m.life);
    const k = phase(f, 0.74, 0.86) * (1 - phase(f, 0.88, 1));
    if (k > flash) {
      flash = k;
      const d = (m.d0 + m.run * 0.86) * diag;
      fx = RADIANT[0] * w + Math.cos(m.ang) * d;
      fy = RADIANT[1] * h + Math.sin(m.ang) * d;
    }
  }

  for (const m of [s.sky, s.streaks, s.sparks, s.trains]) {
    m.uniforms.uRes.value.set(w, h);
    m.uniforms.uRad.value.set(RADIANT[0] * w, RADIANT[1] * h);
    m.uniforms.uDiag.value = diag;
    m.uniforms.uDpr.value = dpr;
    m.uniforms.uT.value = t;
    m.uniforms.uSec.value = sec;
  }
  s.sky.uniforms.uAlpha.value = a * (dark ? 1 : 0.6);
  s.sky.uniforms.uFlash.value.set(fx, fy, flash);
  s.streaks.uniforms.uAlpha.value = a * (dark ? 1 : 0.9);
  s.sparks.uniforms.uAlpha.value = a * (dark ? 1 : 0.85);
  s.trains.uniforms.uAlpha.value = a * (dark ? 1 : 0.8);
}

export const meteorShower = cosmicEvent<State>({
  id: "meteorShower",
  name: "Meteor shower",
  about:
    "Dozens of shooting stars streak out from one point in the sky, and a few fireballs burst and leave glowing trails that twist as they fade.",
  ms: MS,
  setup,
  frame,
  moments: [
    { id: "peak", about: "The meteor shower is at its thickest", at: 0.05 + 0.78 * 0.5 },
    // the fireballs are the first FIRE meteors; each bursts near the end of its path (the streak shader's flare)
    ...Array.from({ length: FIRE }, (_, i) => ({
      id: "fireball",
      about: "A fireball bursts and lights the sky",
      at: (s: State) => s.meteors[i].at + 0.86 * s.meteors[i].life,
    })),
  ],
});
