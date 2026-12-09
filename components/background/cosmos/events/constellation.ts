// A constellation (three.js), in the same shader style as the black hole, the pulsar and the meteor shower.
// One of the constellations in lib/constellations.ts is picked each play, drawn at its real shape. A pen of light
// traces the figure one star at a time: before a star lights, a faint ring of light gathers onto its spot; as
// the pen arrives it ignites in a flash (its colour is the star's own, blue-white to orange-red) with long
// diffraction spikes that draw back in, a shockwave rolls out that bends and brightens the background stars it
// passes, and the line it came along cools from white-hot to a soft glow. When the last star is lit a ripple of
// light runs through the whole figure, a rule opens under it, and the name comes into focus with what it means
// ("the Hunter") underneath. Everything is worked out on the GPU from progress t, so a scrubbed frame always
// looks the same.
import type * as THREE from "three";
import { fade } from "@/lib/cosmos";
import { CONSTELLATIONS, chart, drawPlan } from "@/lib/constellations";
import { NOISE3 } from "@/components/background/cosmos/glsl";
import { cosmicEvent, type Space, type Stage } from "@/components/background/cosmos/types";

const MS = 20000;
const FIRST = 2.8; // s: the first star lights
const BUDGET = 7.6; // s: the last star lights by FIRST + BUDGET
const SLOTS = 24; // stars the sky shader can feel at once (lib/constellations.ts keeps every figure under this)
const SPOTS: [number, number][] = [
  [0.73, 0.36],
  [0.27, 0.34],
  [0.66, 0.3],
];

const INK = {
  dark: {
    hot: "#ffffff",
    white: "#f2f6ff",
    blue: "#9fc2ff",
    red: "#ffa865",
    line: "#ffc95e",
    lineHot: "#fff4d8",
    name: "#dce8ff",
    star: "#e8efff",
    haze: "#5d6dff",
  },
  light: {
    hot: "#0d1640",
    white: "#1d2550",
    blue: "#2443b5",
    red: "#b5501c",
    line: "#a86b08",
    lineHot: "#5a3600",
    name: "#22346f",
    star: "#2c3d9e",
    haze: "#4a5cc0",
  },
};

// CSS pixels (y down) to clip space, and where the figure sits.
const CLIP = /* glsl */ `
  uniform vec2 uRes;
  uniform vec2 uCenter; // px
  uniform float uSize; // px: the chart's longer side
  uniform float uScale; // effects scale with the figure
  vec4 clip(vec2 px) { return vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0); }
`;

// A star: one quad round it, big enough for its shockwave.
const STAR_VERTEX = /* glsl */ `
  attribute vec2 aCorner; // -1..1 both ways
  attribute vec4 aA; // x, y on the chart, when it lights (s), weight from its brightness
  attribute vec4 aB; // tint, crescendo delay (s), seed, 1 on a line / 0.55 loose
  uniform float uSec;
  varying vec2 vQ; // px from the star at scale 1
  varying float vAge;
  varying float vR;
  varying float vW;
  varying vec4 vB;
  ${CLIP}
  void main() {
    vAge = uSec - aA.z;
    vW = aA.w;
    vB = aB;
    if (vAge < -0.7) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    vR = (34.0 + 70.0 * aA.w) * aB.w * 1.3 + 34.0;
    vQ = aCorner * vR;
    gl_Position = clip(uCenter + aA.xy * uSize + vQ * uScale);
  }
`;
const STAR_FRAGMENT = /* glsl */ `
  uniform vec3 uHot;
  uniform vec3 uWhite;
  uniform vec3 uBlue;
  uniform vec3 uRed;
  uniform float uAlpha;
  uniform float uSec;
  uniform float uCres; // s since the crescendo began
  varying vec2 vQ;
  varying float vAge;
  varying float vR;
  varying float vW;
  varying vec4 vB;
  ${NOISE3}
  void main() {
    float age = vAge;
    float w = vW;
    float loose = vB.w;
    float d = length(vQ);
    vec3 tc = vB.x < 0.0 ? mix(uWhite, uBlue, -vB.x) : mix(uWhite, uRed, vB.x);

    // before it lights: a faint ring of light gathers onto the spot, and the spot warms
    float g = clamp((age + 0.6) / 0.6, 0.0, 1.0);
    float pre = 1.0 - smoothstep(-0.03, 0.02, age);
    float gr = 58.0 * (1.0 - g) * (0.6 + 0.4 * min(w, 1.0));
    float gw = 1.2 + 5.0 * (1.0 - g);
    float gather = pre * g * g * exp(-(d - gr) * (d - gr) / (gw * gw)) * 0.55 * loose;
    float warm = pre * g * g * g * exp(-d * d / 3.0) * 0.9;

    // it lights: a flash, spikes that shoot out and draw back, a bloom that settles
    float on = smoothstep(-0.03, 0.02, age);
    float a0 = max(age, 0.0);
    float flash = on * exp(-a0 / 0.16);
    float bloom = on * exp(-a0 / 0.7);
    float tw = 0.84 + 0.16 * sin(uSec * (2.1 + vB.z * 0.13) + vB.z) * sin(uSec * 3.7 + vB.z * 2.0);
    float ca = uCres - vB.y;
    float pulse = exp(-ca * ca / 0.03);
    float rc = 1.1 + 1.5 * w;
    float core = on * exp(-d * d / (rc * rc)) * (0.85 * tw + 2.6 * flash + 0.9 * pulse);
    float halo = on * exp(-d / (4.0 + 7.0 * w)) * w * (0.22 * tw + 1.1 * flash + 0.45 * bloom + 0.35 * pulse);
    vec2 q = abs(vQ);
    float L = (6.0 + 26.0 * w) * (1.0 + 2.6 * exp(-a0 / 0.45) + 0.8 * pulse);
    float th = 0.55 + 0.35 * w;
    float sp = exp(-q.y / th - q.x / L) + exp(-q.x / th - q.y / L);
    vec2 r = abs(vec2(vQ.x + vQ.y, vQ.x - vQ.y)) * 0.7071;
    float sp2 = exp(-r.y / th - r.x / (L * 0.45)) + exp(-r.x / th - r.y / (L * 0.45));
    float spikes = on * (sp * w * (0.12 * w * tw + 1.3 * flash + 0.3 * pulse) + sp2 * flash * 0.5 * w);

    // the shockwave, torn a little, and a slower, fainter second ring
    float RR = (34.0 + 70.0 * w) * loose;
    float rr = RR * (1.0 - exp(-a0 / 0.42));
    float k1 = 1.0 + 7.0 * a0;
    float torn = noise(vec3(normalize(vQ + 1e-4) * 3.0 + vB.z, a0 * 2.0));
    float shock = on * exp(-(d - rr) * (d - rr) / (k1 * k1)) * exp(-a0 / 0.55) * (0.55 + 0.45 * torn) * (0.5 + 0.5 * w) * loose;
    float rr2 = RR * 1.25 * (1.0 - exp(-a0 / 0.9));
    float k2 = 2.0 + 10.0 * a0;
    float shock2 = on * exp(-(d - rr2) * (d - rr2) / (k2 * k2)) * exp(-a0 / 1.0) * 0.25 * w * loose;
    float fill = on * (1.0 - smoothstep(rr * 0.2, rr + 1.0, d)) * exp(-a0 / 0.25) * 0.18 * w;

    float edge = 1.0 - smoothstep(0.8, 1.0, d / vR);
    float hot = core + spikes * 0.4 + fill;
    float tinted = halo + spikes * 0.6;
    float rim = shock + shock2 + gather + warm;
    float sum = (hot + tinted + rim) * edge;
    float a = clamp(sum * uAlpha, 0.0, 1.0);
    if (a < 0.002) discard;
    vec3 c = (uHot * hot + tc * tinted + mix(tc, uHot, 0.4) * rim) / max(hot + tinted + rim, 1e-4);
    gl_FragColor = vec4(c * a, a);
  }
`;

// A line of the figure: one quad from just off one star to just off the other. A white-hot pen draws it,
// easing into the star it is heading for, and the fresh line cools behind it.
const LINE_VERTEX = /* glsl */ `
  attribute vec2 aCorner; // x: 0 at the first star .. 1 at the second; y: -1..1 across
  attribute vec4 aA; // the two stars on the chart
  attribute vec4 aB; // stroke start, end (s), crescendo delay at each end
  attribute vec4 aC; // weight of each star, seed, -
  varying float vS;
  varying float vX; // px across at scale 1
  varying float vLen; // px at scale 1
  varying vec4 vB;
  varying float vSeed;
  ${CLIP}
  void main() {
    vec2 a = uCenter + aA.xy * uSize;
    vec2 b = uCenter + aA.zw * uSize;
    vec2 dv = b - a;
    float L = max(length(dv), 1e-3);
    vec2 dir = dv / L;
    float ga = (7.0 + 6.0 * aC.x) * uScale;
    float gb = (7.0 + 6.0 * aC.y) * uScale;
    float vis = max(L - ga - gb, 1.0);
    vLen = vis / uScale;
    vS = aCorner.x;
    vX = aCorner.y * 12.0;
    vB = aB;
    vSeed = aC.z;
    gl_Position = clip(a + dir * (ga + vis * aCorner.x) + vec2(-dir.y, dir.x) * aCorner.y * 12.0 * uScale);
  }
`;
const LINE_FRAGMENT = /* glsl */ `
  uniform vec3 uLine;
  uniform vec3 uHot;
  uniform float uAlpha;
  uniform float uSec;
  uniform float uCres;
  varying float vS;
  varying float vX;
  varying float vLen;
  varying vec4 vB;
  varying float vSeed;
  ${NOISE3}
  void main() {
    if (uSec < vB.x) discard;
    float p = clamp((uSec - vB.x) / max(vB.y - vB.x, 1e-3), 0.0, 1.0);
    p = p * p * (3.0 - 2.0 * p);
    float s = vS * vLen;
    float ps = p * vLen;
    float hd = s - ps;
    float drawn = smoothstep(1.5, -1.5, hd);
    float done = uSec - vB.y;
    float cool = done > 0.0 ? exp(-done / 0.45) : 1.0;
    float heat = drawn * exp(min(hd, 0.0) / 45.0) * cool;
    float arrive = done > 0.0 ? exp(-done / 0.35) : 0.0;
    float ca = uCres - mix(vB.z, vB.w, vS);
    float pulse = exp(-ca * ca / 0.02);
    float shimmer = 0.8 + 0.35 * noise(vec3(s / 26.0 - uSec * 0.6, vSeed, 0.0));
    float x2 = vX * vX;
    float core = drawn * exp(-x2 / 0.55) * (0.4 * shimmer + 1.2 * heat + 1.2 * pulse + 0.6 * arrive);
    float glow = drawn * exp(-x2 / 10.0) * (0.1 + 0.35 * heat + 0.4 * pulse + 0.3 * arrive);
    float pen = (done < 0.0 ? 1.0 : exp(-done / 0.15)) * exp(-hd * hd / 18.0 - x2 / 5.0) * 2.2;
    float ends = smoothstep(0.0, 0.04, vS) * smoothstep(1.0, 0.96, vS);
    float soft = core * 0.6 + glow;
    float hot = pen + core * 0.4 * heat;
    float sum = (soft + hot) * ends;
    float a = clamp(sum * uAlpha, 0.0, 1.0);
    if (a < 0.002) discard;
    vec3 c = (uLine * soft + uHot * hot) / max(soft + hot, 1e-4);
    gl_FragColor = vec4(c * a, a);
  }
`;

// The sky behind: twinkling stars that the shockwaves bend and brighten as they pass, a spill of light round
// each star as it lights, and a faint haze over the figure once it is whole.
const SKY_VERTEX = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
const SKY_FRAGMENT = /* glsl */ `
  uniform float uDpr;
  uniform float uAlpha;
  uniform float uSec;
  uniform float uCres;
  uniform vec3 uStar;
  uniform vec3 uHaze;
  uniform vec4 uIgn[${SLOTS}]; // x, y px, when it lit (s), weight
  uniform float uN;
  ${CLIP}
  ${NOISE3}
  void main() {
    vec2 px = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
    vec2 warp = vec2(0.0);
    float boost = 0.0;
    float spill = 0.0;
    for (int i = 0; i < ${SLOTS}; i++) {
      if (float(i) >= uN) break;
      vec4 g = uIgn[i];
      float age = uSec - g.z;
      if (age < 0.0 || age > 2.5) continue;
      vec2 dv = px - g.xy;
      float d = length(dv) + 1e-3;
      float rr = (34.0 + 70.0 * g.w) * uScale * (1.0 - exp(-age / 0.42));
      float k = (3.0 + 9.0 * age) * uScale;
      float bump = exp(-(d - rr) * (d - rr) / (k * k)) * exp(-age / 0.7) * min(g.w, 1.0);
      warp += dv / d * bump * 3.5 * uScale;
      boost += bump * 2.5;
      spill += exp(-d / (150.0 * uScale)) * exp(-age / 0.5) * 0.12 * g.w;
    }
    vec2 sp = px - warp;
    vec2 cell = floor(sp / 7.0);
    float h = hash(vec3(cell, 3.0));
    float star = 0.0;
    if (h > 0.962) {
      vec2 at = (cell + 0.2 + 0.6 * vec2(hash(vec3(cell, 1.0)), hash(vec3(cell, 2.0)))) * 7.0;
      float size = 0.5 + 1.3 * pow(hash(vec3(cell, 4.0)), 3.0);
      float d = length(sp - at);
      star = exp(-d * d / (size * size)) * (0.55 + 0.45 * sin(uSec * (1.0 + 3.0 * h) + h * 60.0));
    }
    star *= 1.0 + boost;
    vec2 fromMid = (px - uCenter) / (uSize * 0.75);
    float haze = fbm(vec3(px / 180.0, uSec * 0.04)) * exp(-dot(fromMid, fromMid)) * 0.07 * smoothstep(0.0, 2.5, uCres);
    float sum = star + spill + haze;
    float a = clamp(sum * uAlpha, 0.0, 1.0);
    if (a < 0.002) discard;
    vec3 c = (uStar * (star + spill) + uHaze * haze) / max(sum, 1e-4);
    gl_FragColor = vec4(c * a, a);
  }
`;

// The name, drawn once onto a texture: the rule opens from the middle, the name comes into focus from the middle
// out with a glint running along its edges, and the meaning fades in under the rule.
const NAME_VERTEX = /* glsl */ `
  uniform vec2 uAt; // px: the middle
  uniform vec2 uHalf; // px
  varying vec2 vUv;
  ${CLIP}
  void main() {
    vUv = uv;
    gl_Position = clip(uAt + vec2(position.x, -position.y) * uHalf);
  }
`;
const NAME_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uInk;
  uniform vec3 uHot;
  uniform float uAlpha;
  uniform float uName; // s since the name began
  varying vec2 vUv;
  ${NOISE3}
  void main() {
    if (uName <= 0.0) discard;
    float cy = 1.0 - vUv.y; // down the texture, 0..1
    float dx = abs(vUv.x - 0.5);
    // the rule opens from the middle, bright at its tips
    float kr = clamp(uName / 0.9, 0.0, 1.0);
    kr = 1.0 - (1.0 - kr) * (1.0 - kr) * (1.0 - kr);
    float ext = 0.3 * kr;
    float ry = (cy - 0.7) * 256.0;
    float rule = exp(-ry * ry / 1.2) * (1.0 - smoothstep(ext - 0.03, ext, dx)) * (1.0 - dx / 0.34) * 0.7;
    float tx = (dx - ext) * 1024.0;
    float tip = exp(-tx * tx / 40.0 - ry * ry / 4.0) * (1.2 - 0.8 * kr);
    // the name, in focus from the middle out
    float kn = clamp((uName - 0.35) / 1.7, 0.0, 1.0);
    float front = kn * 0.62;
    float n = noise(vec3(vUv * vec2(70.0, 18.0), 1.0));
    float vis = smoothstep(0.0, 0.1, front - dx + (n - 0.5) * 0.08);
    float inName = 1.0 - smoothstep(0.62, 0.66, cy);
    float m = texture2D(uMap, vUv, (1.0 - vis) * 4.0 + (1.0 - kn) * 1.5).a;
    float mg = texture2D(uMap, vUv, 4.5).a;
    float glint = exp(-(dx - front) * (dx - front) / 0.0002) * step(kn, 0.999) * (mg * 2.5 + m * 2.0);
    float flare = exp(-(uName - 1.5) * (uName - 1.5) / 0.4);
    float name = inName * (m * vis * 0.95 + mg * vis * (0.18 + 0.5 * flare) + glint);
    // the meaning, under the rule
    float ks = clamp((uName - 1.6) / 1.2, 0.0, 1.0);
    ks = ks * ks * (3.0 - 2.0 * ks);
    float inSub = smoothstep(0.72, 0.75, cy);
    float sub = inSub * texture2D(uMap, vUv + vec2(0.0, (1.0 - ks) * 0.02), (1.0 - ks) * 3.0).a * ks * 0.72;
    float hot = tip + inName * glint;
    float soft = rule + name - inName * glint + sub;
    float sum = soft + hot;
    float a = clamp(sum * uAlpha, 0.0, 1.0);
    if (a < 0.002) discard;
    vec3 c = (uInk * soft + uHot * hot) / max(sum, 1e-4);
    gl_FragColor = vec4(c * a, a);
  }
`;

type Mat = THREE.ShaderMaterial;
type State = {
  /** the constellation's name, e.g. "Orion" */
  title: string;
  pts: [number, number][];
  lit: number[];
  weight: number[];
  loose: boolean[];
  spot: [number, number];
  bottom: number; // the lowest star on the chart
  cres: number; // s: the ripple through the figure
  sky: Mat;
  stars: Mat;
  lines: Mat;
  name: Mat;
  ign: THREE.Vector4[];
  dark: boolean | null;
};

const BOX: [number, number][] = [
  [-1, -1],
  [-1, 1],
  [1, 1],
  [1, -1],
];
const STRIP: [number, number][] = [
  [0, -1],
  [0, 1],
  [1, 1],
  [1, -1],
];

/** One quad per row, each corner carrying the row's vec4s as aA, aB, aC. */
function quads(T: Space["THREE"], corners: [number, number][], rows: number[][][]) {
  const n = rows.length;
  const corner = new Float32Array(n * 8);
  const attrs = rows[0].map(() => new Float32Array(n * 16));
  const index: number[] = [];
  rows.forEach((row, i) => {
    for (let k = 0; k < 4; k++) {
      corner.set(corners[k], i * 8 + k * 2);
      row.forEach((v, j) => attrs[j].set(v, i * 16 + k * 4));
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 12), 3));
  geo.setAttribute("aCorner", new T.BufferAttribute(corner, 2));
  attrs.forEach((a, j) => geo.setAttribute(["aA", "aB", "aC"][j], new T.BufferAttribute(a, 4)));
  geo.setIndex(index);
  return geo;
}

/** The name and its meaning on a 1024 × 256 texture: the name in wide capitals in the top 62%, the meaning in
 *  italics under the rule's place (the rule itself is drawn by the shader). */
function nameTexture(T: Space["THREE"], name: string, nick: string) {
  const el = document.createElement("canvas");
  el.width = 1024;
  el.height = 256;
  const ctx = el.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "middle";
  const chars = name.toUpperCase().split("");
  let size = 92;
  const font = (px: number) => `500 ${px}px ui-sans-serif, system-ui, "Segoe UI", sans-serif`;
  const width = (px: number) => {
    ctx.font = font(px);
    return chars.reduce((s, ch) => s + ctx.measureText(ch).width, 0) + px * 0.34 * (chars.length - 1);
  };
  while (width(size) > 960 && size > 40) size -= 2;
  ctx.font = font(size);
  let x = 512 - width(size) / 2;
  for (const ch of chars) {
    ctx.fillText(ch, x, 84);
    x += ctx.measureText(ch).width + size * 0.34;
  }
  ctx.font = `italic 36px Georgia, "Times New Roman", serif`;
  ctx.textAlign = "center";
  ctx.fillText(nick, 512, 220);
  const tex = new T.CanvasTexture(el);
  tex.anisotropy = 4;
  return tex;
}

function setup(rand: () => number, { THREE: T, scene }: Space): State {
  const c = CONSTELLATIONS[Math.floor(rand() * CONSTELLATIONS.length)];
  // a little turned, as the sky turns through the night
  const rot = (rand() - 0.5) * 0.4;
  const pts = chart(c).map(([x, y]): [number, number] => [
    x * Math.cos(rot) - y * Math.sin(rot),
    x * Math.sin(rot) + y * Math.cos(rot),
  ]);
  const mags = c.stars.map((s) => s[2]);
  const plan = drawPlan(pts, mags, c.lines, BUDGET);
  const lit = plan.lit.map((x) => FIRST + x);
  const cres = FIRST + plan.last + 0.6;
  const delay = plan.lit.map((x) => (x / Math.max(plan.last, 1e-3)) * 0.9);
  const weight = mags.map((m) => Math.min(1.25, Math.max(0.12, (4.6 - m) / 4)));
  const onLine = c.stars.map((_, i) => c.lines.some((l) => l.includes(i)));

  const material = (vertexShader: string, fragmentShader: string, uniforms: Record<string, { value: unknown }>) =>
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uRes: { value: new T.Vector2(1, 1) },
        uCenter: { value: new T.Vector2() },
        uSize: { value: 1 },
        uScale: { value: 1 },
        uDpr: { value: 1 },
        uSec: { value: 0 },
        uCres: { value: -10 },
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

  const ign = Array.from({ length: SLOTS }, () => new T.Vector4());
  const sky = material(SKY_VERTEX, SKY_FRAGMENT, {
    uStar: col(),
    uHaze: col(),
    uIgn: { value: ign },
    uN: { value: 0 },
  });
  add(new T.Mesh(new T.PlaneGeometry(2, 2), sky), 0);

  const lines = material(LINE_VERTEX, LINE_FRAGMENT, { uLine: col(), uHot: col() });
  add(
    new T.Mesh(
      quads(
        T,
        STRIP,
        plan.strokes.map((s) => [
          [...pts[s.from], ...pts[s.to]],
          [FIRST + s.start, FIRST + s.end, delay[s.from], delay[s.to]],
          [weight[s.from], weight[s.to], rand() * 50, 0],
        ]),
      ),
      lines,
    ),
    1,
  );

  const stars = material(STAR_VERTEX, STAR_FRAGMENT, { uHot: col(), uWhite: col(), uBlue: col(), uRed: col() });
  add(
    new T.Mesh(
      quads(
        T,
        BOX,
        c.stars.map((s, i) => [
          [...pts[i], lit[i], weight[i]],
          [s[3] ?? 0, delay[i], rand() * 50, onLine[i] ? 1 : 0.55],
        ]),
      ),
      stars,
    ),
    2,
  );

  const name = material(NAME_VERTEX, NAME_FRAGMENT, {
    uMap: { value: nameTexture(T, c.name, c.nick) },
    uInk: col(),
    uHot: col(),
    uName: { value: 0 },
    uAt: { value: new T.Vector2() },
    uHalf: { value: new T.Vector2(1, 1) },
  });
  add(new T.Mesh(new T.PlaneGeometry(2, 2), name), 3);

  return {
    title: c.name,
    pts,
    lit,
    weight,
    loose: onLine.map((x) => !x),
    spot: SPOTS[Math.floor(rand() * SPOTS.length)],
    bottom: Math.max(...pts.map((p) => p[1])),
    cres,
    sky,
    stars,
    lines,
    name,
    ign,
    dark: null,
  };
}

function paintTheme(s: State, dark: boolean, T: Space["THREE"]) {
  s.dark = dark;
  const ink = dark ? INK.dark : INK.light;
  for (const m of [s.sky, s.stars, s.lines, s.name]) {
    m.blending = dark ? T.AdditiveBlending : T.NormalBlending;
    m.needsUpdate = true;
  }
  s.sky.uniforms.uStar.value.set(ink.star);
  s.sky.uniforms.uHaze.value.set(ink.haze);
  s.stars.uniforms.uHot.value.set(ink.hot);
  s.stars.uniforms.uWhite.value.set(ink.white);
  s.stars.uniforms.uBlue.value.set(ink.blue);
  s.stars.uniforms.uRed.value.set(ink.red);
  s.lines.uniforms.uLine.value.set(ink.line);
  s.lines.uniforms.uHot.value.set(ink.lineHot);
  s.name.uniforms.uInk.value.set(ink.name);
  s.name.uniforms.uHot.value.set(ink.hot);
}

function frame(t: number, st: Stage, s: State, { THREE: T }: Space) {
  const { w, h, dark } = st;
  if (s.dark !== dark) paintTheme(s, dark, T);
  const sec = (t * MS) / 1000;
  const sky = fade(t, MS);
  // the figure eases in a little faster than the sky, so the first star lights near full strength
  const a = fade(t, MS, 2.4);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const size = Math.min(w, h) * 0.44;
  const scale = Math.min(1.35, Math.max(0.65, size / 420));
  const cx = s.spot[0] * w;
  const cy = s.spot[1] * h;

  for (const m of [s.sky, s.stars, s.lines, s.name]) {
    m.uniforms.uRes.value.set(w, h);
    m.uniforms.uCenter.value.set(cx, cy);
    m.uniforms.uSize.value = size;
    m.uniforms.uScale.value = scale;
    m.uniforms.uDpr.value = dpr;
    m.uniforms.uSec.value = sec;
    m.uniforms.uCres.value = sec - s.cres;
  }
  // the stars lit in the last few seconds, for the sky to feel their shockwaves
  let n = 0;
  s.pts.forEach((p, i) => {
    const age = sec - s.lit[i];
    if (age < 0 || age > 2.5 || n >= SLOTS) return;
    s.ign[n++].set(cx + p[0] * size, cy + p[1] * size, s.lit[i], s.weight[i] * (s.loose[i] ? 0.55 : 1));
  });
  s.sky.uniforms.uN.value = n;

  const half = Math.min(330, Math.max(170, size * 0.62));
  s.name.uniforms.uHalf.value.set(half, half / 4);
  s.name.uniforms.uAt.value.set(
    Math.min(w - half - 8, Math.max(half + 8, cx)),
    cy + s.bottom * size + 18 * scale + half / 4,
  );
  s.name.uniforms.uName.value = sec - (s.cres + 0.5);

  s.sky.uniforms.uAlpha.value = sky * (dark ? 1 : 0.6);
  s.stars.uniforms.uAlpha.value = a;
  s.lines.uniforms.uAlpha.value = a * (dark ? 1 : 0.85);
  s.name.uniforms.uAlpha.value = a * (dark ? 1 : 0.9);
}

export const constellation = cosmicEvent<State>({
  id: "constellation",
  name: "Constellation",
  about:
    "A pen of light traces one of 18 real constellations star by star, each one igniting with a flash and a shockwave, then its name comes into focus.",
  ms: MS,
  setup,
  frame,
  moments: [
    { id: "first-star", about: "The first star of a constellation lights up", at: FIRST / (MS / 1000) },
    { id: "complete", about: (s) => `${s.title} is drawn, star by star`, at: (s) => s.cres / (MS / 1000) },
    { id: "named", about: (s) => `The name ${s.title} comes into focus`, at: (s) => (s.cres + 0.5) / (MS / 1000) },
  ],
});
