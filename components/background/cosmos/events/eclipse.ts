// Total solar eclipse (three.js), in the same shader style as the black hole and the pulsar. The Moon slides
// over a boiling Sun (granulation, darker towards its edge), its silhouette a clean dark disk. As the
// last sliver goes, the sky drops dark, Venus and the stars come out and a sunset glow rises all round the
// horizon; the sliver breaks into Baily's beads where sunlight still slips through the Moon's valleys, then the
// diamond ring blazes and is gone. In totality the pearly corona streams out round the black Moon (long
// streamers along the Sun's equator, fine plumes at its poles, every strand moving slowly), with a thin pink
// chromosphere and flickering red prominences at the edge, and the Moon's face faintly lit by earthshine. Then
// it all runs backwards: diamond ring, beads, daylight. Everything is worked out on the GPU from progress t.
import type * as THREE from "three";
import { fade, lerp, solveT } from "@/lib/cosmos";
import { NOISE3 } from "@/components/background/cosmos/glsl";
import { cosmicEvent, type Space, type Stage } from "@/components/background/cosmos/types";

const MS = 35000;
const HOLD = 1.5; // half the pause in the middle, in seconds
const MOON = 1.08; // the Moon's radius, in Sun radii (as big as it ever looks: Moon nearest, Sun farthest)
const REACH = 7; // the light quad's half size, in Sun radii

const INK = {
  dark: {
    night: "#010309",
    deep: 0.62,
    moon: "#020308",
    earth: "#2a3550",
    star: "#e8eef5",
    warm: "#ff8a4a",
    core: "#fff6e0",
    edge: "#ff9a3c",
    glare: "#ffd27a",
    corona: "#eef3ff",
    inner: "#fff1d6",
    chrom: "#ff4d6d",
    hot: "#ffffff",
  },
  light: {
    night: "#0e1626",
    deep: 0.74,
    moon: "#111725",
    earth: "#3a4a6e",
    star: "#e8eef5",
    warm: "#ff8a4a",
    core: "#fff3d6",
    edge: "#f08a2c",
    glare: "#ffb340",
    corona: "#eef3ff",
    inner: "#fff1d6",
    chrom: "#ff4d6d",
    hot: "#ffffff",
  },
};

const CLIP = /* glsl */ `
  uniform vec2 uRes;
  vec4 clip(vec2 px) { return vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0); }
`;
// The Moon's edge: a clean circle (its mountains read as jagged pixels at this size; Baily's beads keep their
// own valleys). Both layers must agree on it.
const LIMB = /* glsl */ `
  float limbAt(vec2 d) {
    return ${MOON};
  }
`;

// The shade: the whole page darkens, stars, Venus and a sunset glow round the horizon come out, and the
// Moon's dark disk (seen only against the Sun's glare) with a faint earthshine. Painted normally in both
// themes, since light cannot darken.
const SHADE_VERTEX = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
const SHADE_FRAGMENT = /* glsl */ `
  uniform float uDpr;
  uniform float uSec;
  uniform float uAlpha;
  uniform float uDim; // 0 daylight .. 1 totality
  uniform float uDeep;
  uniform vec2 uSun; // px
  uniform vec2 uMoon; // px
  uniform float uR; // px
  uniform vec2 uVenus; // px
  uniform vec3 uNight;
  uniform vec3 uMoonInk;
  uniform vec3 uEarth;
  uniform vec3 uStar;
  uniform vec3 uWarm;
  ${CLIP}
  ${NOISE3}
  ${LIMB}
  void main() {
    vec2 px = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
    vec2 pm = (px - uMoon) / uR;
    float rm = length(pm);
    float aa = 1.2 / uR;
    float moonA = 0.0;
    vec3 moonCol = uMoonInk;
    if (rm < ${MOON} + 0.05) {
      float lim = limbAt(pm / max(rm, 1e-4));
      moonA = 1.0 - smoothstep(lim - aa, lim + aa, rm);
      moonA *= 1.0 - smoothstep(1.2, 1.8, length(px - uSun) / uR);
      float es = fbm(vec3(pm * 3.0, 2.0));
      moonCol += uEarth * (0.25 + 0.6 * es) * uDim * 0.5;
    }
    float d3 = uDim * uDim * uDim;
    vec2 cell = floor(px / 8.0);
    float h = hash(vec3(cell, 3.0));
    float star = 0.0;
    if (h > 0.965) {
      vec2 at = (cell + 0.2 + 0.6 * vec2(hash(vec3(cell, 1.0)), hash(vec3(cell, 2.0)))) * 8.0;
      float size = 0.5 + 1.3 * pow(hash(vec3(cell, 4.0)), 3.0);
      float d = length(px - at);
      star = exp(-d * d / (size * size)) * (0.55 + 0.45 * sin(uSec * (1.0 + 3.0 * h) + h * 60.0)) * d3;
    }
    float dv = length(px - uVenus);
    float venus = (exp(-dv * dv / 3.0) * 1.4 + exp(-dv / 7.0) * 0.18) * uDim * uDim;
    float hz = exp(-(uRes.y - px.y) / (uRes.y * 0.14)) * uDim * uDim * 0.4;
    vec3 light = uStar * (star + venus) + uWarm * hz;
    float la = clamp(star + venus + hz, 0.0, 1.0);
    float D = uDeep * uDim;
    vec3 col = uNight * D;
    float a = D;
    col = col * (1.0 - moonA) + moonCol * moonA;
    a = a * (1.0 - moonA) + moonA;
    col += light * (1.0 - moonA);
    a = max(a, la * (1.0 - moonA));
    a *= uAlpha;
    if (a < 0.002) discard;
    gl_FragColor = vec4(col * uAlpha, a);
  }
`;

// The light: the Sun's disk and glare, the chromosphere, prominences and corona, Baily's beads and the
// diamond ring, all on one quad round the Sun, in Sun radii, hidden behind the Moon where it covers them.
const LIGHT_VERTEX = /* glsl */ `
  uniform vec2 uSun; // px
  uniform float uR; // px
  varying vec2 vP;
  ${CLIP}
  void main() {
    vP = vec2(position.x, -position.y) * ${REACH}.0;
    gl_Position = clip(uSun + vP * uR);
  }
`;
const LIGHT_FRAGMENT = /* glsl */ `
  uniform float uR;
  uniform float uSec;
  uniform float uAlpha;
  uniform vec2 uMoonOff; // in Sun radii
  uniform float uVis; // share of the Sun still showing
  uniform float uCorona; // 0..1: how much of the corona shows
  uniform float uBeads;
  uniform float uRing;
  uniform vec2 uRingAt; // in Sun radii
  uniform float uTilt;
  uniform vec3 uCore;
  uniform vec3 uEdge;
  uniform vec3 uGlare;
  uniform vec3 uCoronaCol;
  uniform vec3 uInner;
  uniform vec3 uChrom;
  uniform vec3 uHot;
  varying vec2 vP;
  ${NOISE3}
  ${LIMB}
  void main() {
    vec2 p = vP;
    float rs = length(p);
    vec2 dir = p / max(rs, 1e-4);
    float aa = 1.2 / uR;
    vec2 pm = p - uMoonOff;
    float rm = length(pm);
    float moon = 0.0;
    if (rm < ${MOON} + 0.05) {
      float lim = limbAt(pm / max(rm, 1e-4));
      moon = 1.0 - smoothstep(lim - aa, lim + aa, rm);
    }
    float show = 1.0 - moon;

    // the Sun's face: boiling granules, darker towards the edge
    float disk = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, rs);
    float photoB = 0.0;
    vec3 photo = uCore;
    if (disk > 0.0) {
      float mu = sqrt(max(0.0, 1.0 - rs * rs));
      float gran = fbm(vec3(p * 24.0, uSec * 0.12));
      photo = mix(uEdge, uCore, sqrt(mu));
      photoB = disk * (0.45 + 0.55 * mu) * (0.86 + 0.26 * gran) * 1.8;
    }

    // the chromosphere and prominences, seen once the face is covered
    float near = rs - 1.0;
    float chrom = exp(-near * near / 0.0002);
    float pr = smoothstep(0.6, 0.85, noise(vec3(dir * 4.0, 7.0)));
    float ph = 0.04 + 0.1 * noise(vec3(dir * 9.0, 3.0));
    float flame = fbm(vec3(p * 26.0, uSec * 0.35));
    float prom = pr * (1.0 - smoothstep(0.0, ph, near)) * smoothstep(-0.02, 0.0, near) * (0.3 + flame);
    float pink = (chrom * 0.9 + prom * 1.3) * uCorona;

    // the corona: long streamers along the equator, fine plumes at the poles, strands drifting slowly
    float cor = 0.0;
    if (uCorona > 0.0 && rs > 0.99) {
      float eq = abs(dot(dir, vec2(cos(uTilt), sin(uTilt))));
      float big = fbm(vec3(dir * 2.0, 0.5 + uSec * 0.01));
      float fib = noise(vec3(dir * 26.0, rs * 0.4 - uSec * 0.015));
      float fine = noise(vec3(dir * 70.0, rs * 0.2 + uSec * 0.01));
      float reach = mix(0.35, 2.2, eq * eq) * (0.6 + 0.8 * big);
      cor = (0.5 + 1.6 * big * mix(0.55, 1.3, eq)) * (0.6 + 0.55 * fib + 0.3 * fine);
      cor *= exp(-near / reach) / (rs * rs) * smoothstep(0.99, 1.01, rs) * uCorona * 1.3;
    }
    vec3 corCol = mix(uCoronaCol, uInner, exp(-max(near, 0.0) / 0.12));

    // glare from what is left of the Sun
    float glare = pow(uVis, 0.7) * (exp(-max(near, 0.0) / 0.5) * 0.6 + exp(-rs / 2.2) * 0.22) * (1.0 - 0.85 * moon);

    // Baily's beads: sunlight through the valleys on the Moon's edge, just before and after totality
    float bead = 0.0;
    if (uBeads > 0.0 && abs(near) < 0.25) {
      vec2 lm = dir - uMoonOff;
      float ll = length(lm);
      float valley = ${MOON} + 0.035 * (noise(vec3(lm / ll * 14.0, 9.0)) - 0.5);
      float gap = smoothstep(0.0, 0.006, ll - valley);
      bead = uBeads * gap * (exp(-near * near / 0.0009) * 1.6 + exp(-abs(near) / 0.1) * 0.35);
    }

    // the diamond ring: the last (and first) point of Sun, blazing with rays
    float diamond = 0.0;
    if (uRing > 0.0) {
      vec2 dd = p - uRingAt;
      float dr = length(dd);
      float th = atan(dd.y, dd.x);
      float rays = pow(abs(cos(th * 3.0 + 0.3)), 30.0) * exp(-dr / 1.4) * 0.6
        + pow(abs(cos(th * 2.0)), 60.0) * exp(-dr / 2.4) * 0.5;
      diamond = uRing * (exp(-dr * dr / 0.003) * 3.0 + exp(-dr / 0.18) * 0.9 + exp(-dr / 0.7) * 0.35 + rays);
      diamond *= 1.0 - 0.7 * moon;
    }

    float edge = 1.0 - smoothstep(${REACH - 1.5}, ${REACH}.0, max(abs(p.x), abs(p.y)));
    float behind = (photoB + pink + cor) * show;
    float sum = (behind + glare + bead + diamond) * edge;
    float a = clamp(sum * uAlpha, 0.0, 1.0);
    if (a < 0.002) discard;
    vec3 c = ((photo * photoB + uChrom * pink + corCol * cor) * show + uGlare * glare + uHot * (bead + diamond))
      / max(behind + glare + bead + diamond, 1e-4);
    gl_FragColor = vec4(c * a, a);
  }
`;

/** Area of overlap of two circles (radii r1, r2, centres d apart). */
function overlap(r1: number, r2: number, d: number) {
  if (d >= r1 + r2) return 0;
  if (d <= Math.abs(r1 - r2)) return Math.PI * Math.min(r1, r2) ** 2;
  const a1 = Math.acos((d * d + r1 * r1 - r2 * r2) / (2 * d * r1));
  const a2 = Math.acos((d * d + r2 * r2 - r1 * r1) / (2 * d * r2));
  return r1 * r1 * a1 + r2 * r2 * a2 - 0.5 * Math.sqrt((-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2));
}

const smoothstep = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

type Mat = THREE.ShaderMaterial;
type State = { shade: Mat; light: Mat; at: { x: number; y: number }; dark: boolean | null };

function setup(rand: () => number, { THREE: T, scene }: Space): State {
  const material = (vertexShader: string, fragmentShader: string, uniforms: Record<string, { value: unknown }>) =>
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uRes: { value: new T.Vector2(1, 1) },
        uSec: { value: 0 },
        uAlpha: { value: 0 },
        uSun: { value: new T.Vector2() },
        uR: { value: 1 },
        ...uniforms,
      },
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
  const shade = material(SHADE_VERTEX, SHADE_FRAGMENT, {
    uDpr: { value: 1 },
    uDim: { value: 0 },
    uDeep: { value: 0.6 },
    uMoon: { value: new T.Vector2() },
    uVenus: { value: new T.Vector2() },
    uNight: col(),
    uMoonInk: col(),
    uEarth: col(),
    uStar: col(),
    uWarm: col(),
  });
  // the shade is always painted normally: light added to the page cannot darken it
  shade.blending = T.NormalBlending;
  add(shade, 0);
  const light = material(LIGHT_VERTEX, LIGHT_FRAGMENT, {
    uMoonOff: { value: new T.Vector2() },
    uVis: { value: 1 },
    uCorona: { value: 0 },
    uBeads: { value: 0 },
    uRing: { value: 0 },
    uRingAt: { value: new T.Vector2() },
    uTilt: { value: (rand() - 0.5) * 0.8 },
    uCore: col(),
    uEdge: col(),
    uGlare: col(),
    uCoronaCol: col(),
    uInner: col(),
    uChrom: col(),
    uHot: col(),
  });
  add(light, 1);
  return { shade, light, at: { x: rand(), y: rand() }, dark: null };
}

function paintTheme(s: State, dark: boolean, T: Space["THREE"]) {
  s.dark = dark;
  const ink = dark ? INK.dark : INK.light;
  s.light.blending = dark ? T.AdditiveBlending : T.NormalBlending;
  s.light.needsUpdate = true;
  const sh = s.shade.uniforms;
  sh.uDeep.value = ink.deep;
  sh.uNight.value.set(ink.night);
  sh.uMoonInk.value.set(ink.moon);
  sh.uEarth.value.set(ink.earth);
  sh.uStar.value.set(ink.star);
  sh.uWarm.value.set(ink.warm);
  const l = s.light.uniforms;
  l.uCore.value.set(ink.core);
  l.uEdge.value.set(ink.edge);
  l.uGlare.value.set(ink.glare);
  l.uCoronaCol.value.set(ink.corona);
  l.uInner.value.set(ink.inner);
  l.uChrom.value.set(ink.chrom);
  l.uHot.value.set(ink.hot);
}

function frame(t: number, st: Stage, s: State, { THREE: T }: Space) {
  const { w, h, dark } = st;
  if (s.dark !== dark) paintTheme(s, dark, T);
  const a = fade(t, MS);
  const sec = (t * MS) / 1000;
  const r = Math.min(w, h) * 0.13;
  // a random place each play, with room for the corona round it
  const cx = lerp(Math.min(r * 2.6, w / 2), Math.max(w - r * 2.6, w / 2), s.at.x);
  const cy = lerp(Math.min(r * 2.6, h / 2), Math.max(h - r * 2.6, h / 2), s.at.y);
  const [mx, my] = moonAt(t);
  const d = Math.hypot(mx, my);
  const vis = 1 - overlap(1, MOON, d) / Math.PI;
  const g = sliver(t);
  const dim = (1 - smoothstep(0, 0.3, vis)) ** 1.6;
  const corona = 1 - smoothstep(0, 0.08, g);
  const beads = smoothstep(-0.03, 0.006, g) * (1 - smoothstep(0.01, 0.035, g));
  // the diamond ring flares up from 80% covered, is brightest just before totality and dies away over about
  // half a second as totality starts (the Moon is slow there, so a narrow band of g would cut it off at once)
  const ring = smoothstep(-0.04, 0.01, g) * (1 - smoothstep(0.02, 0.2, vis));
  const ux = d > 0 ? -mx / d : 1;
  const uy = d > 0 ? -my / d : 0;

  for (const mat of [s.shade, s.light]) {
    mat.uniforms.uRes.value.set(w, h);
    mat.uniforms.uSec.value = sec;
    mat.uniforms.uAlpha.value = a;
    mat.uniforms.uSun.value.set(cx, cy);
    mat.uniforms.uR.value = r;
  }
  const sh = s.shade.uniforms;
  sh.uDpr.value = Math.min(2, window.devicePixelRatio || 1);
  sh.uDim.value = dim;
  sh.uMoon.value.set(cx + mx * r, cy + my * r);
  // Venus on the side of the Sun with more sky
  const side = cx > w / 2 ? -1 : 1;
  sh.uVenus.value.set(cx + side * 3.4 * r, cy + (cy > h / 2 ? -2.3 : 2.3) * r);
  const l = s.light.uniforms;
  l.uMoonOff.value.set(mx, my);
  l.uVis.value = vis;
  l.uCorona.value = corona;
  l.uBeads.value = beads;
  l.uRing.value = ring;
  l.uRingAt.value.set(ux, uy);
}

// The Moon's path, in Sun radii from the Sun's middle, against seconds from mid-eclipse: it starts close to the
// Sun and crosses slowly at a nearly steady speed (0.12 Sun radii a second, about twice that at first contact,
// 3.4 s in). For the cinema of it, it eases to a near stop on the Sun for about 3 s in the middle (the tanh takes
// 1.5 s off each side and flattens the path there without a sudden stop), so totality lasts about 4 s.
function moonAt(t: number): [number, number] {
  const sec0 = (t - 0.5) * (MS / 1000);
  const fromMid = sec0 - HOLD * Math.tanh(sec0 / HOLD);
  const along = 0.12 * (fromMid + fromMid ** 3 / 432);
  return [along, -along * 0.18];
}

/** How wide the last sliver of Sun is at t (below 0: totality). */
const sliver = (t: number) => Math.hypot(...moonAt(t)) - (MOON - 1);

export const eclipse = cosmicEvent<State>({
  id: "eclipse",
  name: "Total solar eclipse",
  about:
    "The Moon covers the Sun: the sky drops dark, Baily's beads and the diamond ring blaze, and the corona streams out round the black Moon.",
  ms: MS,
  setup,
  frame,
  moments: [
    { id: "totality", about: "The Moon covers the Sun and the sky goes dark", at: solveT(sliver, 0, 0, 0.5) },
    { id: "daylight", about: "The Sun comes back from behind the Moon", at: solveT(sliver, 0, 0.5, 1) },
  ],
});
