// Two galaxies collide (three.js): two spiral disks swing past each other, pull out long tails of stars, fall
// back together and merge into one galaxy, which turns for a few seconds before it fades. The motion comes from a
// small simulation (cosmos/galaxySim.ts), drawn as soft glowing points with real perspective, a faint haze of gas,
// glowing cores, pink bursts of new stars while the cores are close, and a slow turn of the view so the depth shows.
// Real tails take hundreds of millions of years to fall back, so near the end every star is eased onto one
// merged, rotating galaxy (SETTLE_FROM to SETTLE_TO) while it still follows the simulation.
import type * as THREE from "three";
import { easeInOut, fade, lerp, phase, smooth } from "@/lib/cosmos";
import { galaxyFrame, simulateGalaxies, type GalaxySim } from "@/components/background/cosmos/galaxySim";
import { cosmicEvent, type Space } from "@/components/background/cosmos/types";

const PER = 1400; // stars per galaxy (the simulation takes ~0.15 s at the start)
const VIEW = 0.55; // how far the disks' plane is tipped toward us
const GAS_EVERY = 2; // every 2nd star also carries a puff of gas
const MS = 30000;
const SETTLE_FROM = 0.5; // the cores have merged by here; stars start easing onto one galaxy
const SETTLE_TO = 0.76; // one galaxy from here; it turns until the fade-out (the last 12%)
const MERGED_R = 1.5; // radius of the merged galaxy, in simulation units

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
const INK = {
  dark: { hot: hex("#ffe2b0"), cool: hex("#9fc4ff"), pink: hex("#ff7ab8"), gas: hex("#7f9fe0") },
  light: { hot: hex("#a8611a"), cool: hex("#2b5fb3"), pink: hex("#c23a7d"), gas: hex("#5a78b8") },
};

const VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  uniform float uScale;
  uniform float uAlpha;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / -mv.z;
    vColor = aColor;
    vAlpha = aAlpha * uAlpha;
  }
`;
// a soft round dot: bright middle, fading to nothing at the edge
const FRAGMENT = /* glsl */ `
  uniform float uFall;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d) * 4.0;
    if (r2 > 1.0) discard;
    gl_FragColor = vec4(vColor, vAlpha * exp(-r2 * uFall) * (1.0 - r2));
  }
`;

type State = {
  sim: GalaxySim;
  outer: THREE.Group;
  inner: THREE.Group;
  pos: THREE.BufferAttribute;
  color: THREE.BufferAttribute;
  size: THREE.BufferAttribute;
  alpha: THREE.BufferAttribute;
  gasColor: THREE.BufferAttribute;
  gasAlpha: THREE.BufferAttribute;
  starMat: THREE.ShaderMaterial;
  gasMat: THREE.ShaderMaterial;
  cores: THREE.Sprite[];
  bursts: THREE.Sprite[];
  /** per star: 0..1 random, for a little variety */
  jitter: Float32Array;
  /** per star: forms new stars (turns pink) when the cores pass close */
  young: Uint8Array;
  /** per star, its place in the merged galaxy: distance from the centre, direction around it, height */
  homeR: Float32Array;
  homeAz: Float32Array;
  homeZ: Float32Array;
  dark: boolean | null;
};

/** A white radial glow, tinted by each sprite's colour. */
function glowTexture(T: Space["THREE"]) {
  const el = document.createElement("canvas");
  el.width = el.height = 128;
  const ctx = el.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.4, "rgba(255,255,255,0.45)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new T.CanvasTexture(el);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function pointsMaterial(T: Space["THREE"], fall: number) {
  return new T.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uScale: { value: 1 }, uAlpha: { value: 0 }, uFall: { value: fall } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
}

function setup(rand: () => number, { THREE: T, scene }: Space): State {
  const sim = simulateGalaxies(rand, PER);
  const n = sim.n;
  const jitter = new Float32Array(n).map(() => rand());
  const young = new Uint8Array(n).map((_, i) => (sim.warm[i] < 0.6 && rand() < 0.12 ? 1 : 0));

  // the merged galaxy: stars nearest the centre when settling starts go to the middle, the farthest to the rim,
  // each keeping its direction around the centre, so the change looks like the tails falling back in
  const { f0: sf } = galaxyFrame(SETTLE_FROM);
  const mid = [0, 1, 2].map((j) => (sim.cores[sf * 6 + j] + sim.cores[sf * 6 + 3 + j]) / 2);
  const away = new Float32Array(n);
  const homeAz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = (sf * n + i) * 3;
    const dx = sim.pos[o] - mid[0];
    const dy = sim.pos[o + 1] - mid[1];
    away[i] = Math.hypot(dx, dy, sim.pos[o + 2] - mid[2]);
    homeAz[i] = Math.atan2(dy, dx);
  }
  const homeR = new Float32Array(n);
  const homeZ = new Float32Array(n);
  Array.from({ length: n }, (_, i) => i)
    .sort((x, y) => away[x] - away[y])
    .forEach((i, rank) => {
      const u = (rank + 0.5) / n;
      homeR[i] = 0.05 + (MERGED_R - 0.05) * u ** 1.4; // crowded in the middle, thinning out to the rim
      homeZ[i] = (rand() + rand() - 1) * (0.06 + 0.4 * (1 - u)); // a round bulge in the middle, a thin disk outside
    });

  const pos = new T.BufferAttribute(new Float32Array(n * 3), 3);
  pos.setUsage(T.DynamicDrawUsage);
  const color = new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage);
  const size = new T.BufferAttribute(new Float32Array(n), 1).setUsage(T.DynamicDrawUsage);
  const alpha = new T.BufferAttribute(new Float32Array(n), 1).setUsage(T.DynamicDrawUsage);

  const starGeo = new T.BufferGeometry();
  starGeo.setAttribute("position", pos);
  starGeo.setAttribute("aColor", color);
  starGeo.setAttribute("aSize", size);
  starGeo.setAttribute("aAlpha", alpha);
  const starMat = pointsMaterial(T, 3);
  const stars = new T.Points(starGeo, starMat);
  stars.frustumCulled = false;

  // gas: big, very faint puffs riding on every GAS_EVERY-th star (same positions, so it moves with them)
  const gasGeo = new T.BufferGeometry();
  gasGeo.setAttribute("position", pos);
  const gasColor = new T.BufferAttribute(new Float32Array(n * 3), 3);
  const gasAlpha = new T.BufferAttribute(new Float32Array(n), 1);
  gasGeo.setAttribute("aColor", gasColor);
  gasGeo.setAttribute("aAlpha", gasAlpha);
  gasGeo.setAttribute(
    "aSize",
    new T.BufferAttribute(
      new Float32Array(n).map(() => 22 + rand() * 18),
      1,
    ),
  );
  const gasIndex: number[] = [];
  for (let i = 0; i < n; i += GAS_EVERY) gasIndex.push(i);
  gasGeo.setIndex(gasIndex);
  const gasMat = pointsMaterial(T, 2.2);
  const gas = new T.Points(gasGeo, gasMat);
  gas.frustumCulled = false;

  const tex = glowTexture(T);
  const sprite = () => {
    const s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
    s.frustumCulled = false;
    return s;
  };
  const cores = [sprite(), sprite()];
  const bursts = [sprite(), sprite()];

  const inner = new T.Group();
  inner.rotation.x = -VIEW;
  inner.add(gas, stars, ...bursts, ...cores);
  const outer = new T.Group();
  outer.add(inner);
  scene.add(outer);

  return {
    sim,
    outer,
    inner,
    pos,
    color,
    size,
    alpha,
    gasColor,
    gasAlpha,
    starMat,
    gasMat,
    cores,
    bursts,
    jitter,
    young,
    homeR,
    homeAz,
    homeZ,
    dark: null,
  };
}

/** Colours and blending that depend on the theme; redone only when the theme changes. */
function paintTheme(s: State, dark: boolean, T: Space["THREE"]) {
  s.dark = dark;
  const ink = dark ? INK.dark : INK.light;
  const blending = dark ? T.AdditiveBlending : T.NormalBlending;
  for (const m of [s.starMat, s.gasMat, ...[...s.cores, ...s.bursts].map((x) => x.material)]) {
    m.blending = blending;
    m.needsUpdate = true;
  }
  const { warm } = s.sim;
  for (let i = 0; i < s.sim.n; i++) {
    const g = 1 - warm[i] * 0.6;
    s.gasColor.setXYZ(i, ...ink.gas);
    s.gasAlpha.setX(i, (dark ? 0.045 : 0.03) * g);
  }
  s.gasColor.needsUpdate = true;
  s.gasAlpha.needsUpdate = true;
  s.cores.forEach((c) => c.material.color.setRGB(...ink.hot, T.SRGBColorSpace));
  s.bursts.forEach((c) => c.material.color.setRGB(...ink.pink, T.SRGBColorSpace));
}

function frame(t: number, st: { w: number; h: number; dark: boolean }, s: State, { THREE: T, camera }: Space) {
  const { w, h, dark } = st;
  if (s.dark !== dark) paintTheme(s, dark, T);
  const ink = dark ? INK.dark : INK.light;
  const a = fade(t, MS);

  // one simulation unit = 0.17 × the shorter side, centred at (60%, 45%)
  const dist = camera.position.length();
  const perPx = (2 * dist * Math.tan(((camera.fov / 2) * Math.PI) / 180)) / h; // world units per CSS pixel at z = 0
  s.outer.scale.setScalar(Math.min(w, h) * 0.17 * perPx);
  s.outer.position.set(0.1 * w * perPx, 0.05 * h * perPx, 0);
  // the view turns slowly, so the disks and tails show their depth
  s.outer.rotation.y = lerp(-0.35, 0.35, smooth(t));
  s.outer.rotation.z = lerp(0.08, -0.08, smooth(t));

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  s.starMat.uniforms.uScale.value = dpr * dist;
  s.starMat.uniforms.uAlpha.value = a;
  s.gasMat.uniforms.uScale.value = dpr * dist * (Math.min(w, h) / 900);
  s.gasMat.uniforms.uAlpha.value = a;

  const { f0, f1, k } = galaxyFrame(t);
  const { n, pos, warm, cores } = s.sim;
  const at = (arr: Float32Array, o0: number, o1: number) =>
    [lerp(arr[o0], arr[o1], k), lerp(arr[o0 + 1], arr[o1 + 1], k), lerp(arr[o0 + 2], arr[o1 + 2], k)] as RGB;

  const c0 = at(cores, f0 * 6, f1 * 6);
  const c1 = at(cores, f0 * 6 + 3, f1 * 6 + 3);
  const sep = Math.hypot(c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]);
  const settle = easeInOut(phase(t, SETTLE_FROM, SETTLE_TO));
  const burst = Math.max(0, 1 - sep / 1.6) * phase(t, 0.3, 0.45) * (1 - 0.8 * settle);
  const mid: RGB = [(c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2, (c0[2] + c1[2]) / 2];
  const turned = Math.max(0, t - SETTLE_FROM) * (MS / 1000); // seconds the merged galaxy has been turning

  const p = s.pos.array as Float32Array;
  const col = s.color.array as Float32Array;
  const sz = s.size.array as Float32Array;
  const al = s.alpha.array as Float32Array;
  for (let i = 0; i < n; i++) {
    const o0 = (f0 * n + i) * 3;
    const o1 = (f1 * n + i) * 3;
    p[i * 3] = lerp(pos[o0], pos[o1], k);
    p[i * 3 + 1] = lerp(pos[o0 + 1], pos[o1 + 1], k);
    p[i * 3 + 2] = lerp(pos[o0 + 2], pos[o1 + 2], k);
    if (settle > 0) {
      // ease toward its place in the merged galaxy, which turns faster near the middle
      const r = s.homeR[i];
      const ang = s.homeAz[i] + (turned * 0.45) / (r + 0.25);
      p[i * 3] = lerp(p[i * 3], mid[0] + r * Math.cos(ang), settle);
      p[i * 3 + 1] = lerp(p[i * 3 + 1], mid[1] + r * Math.sin(ang), settle);
      p[i * 3 + 2] = lerp(p[i * 3 + 2], mid[2] + s.homeZ[i], settle);
    }
    // warm (old) stars near the middle, blue (young) ones in the arms, a little variety; once merged, by radius
    const before = Math.min(1, Math.max(0, (warm[i] - 0.4) / 0.4));
    const after = Math.min(1, Math.max(0, 1.15 - s.homeR[i] / (MERGED_R * 0.75)));
    const m = lerp(before, after, settle) * 0.85 + s.jitter[i] * 0.15;
    const pink = s.young[i] ? burst : 0;
    for (let c = 0; c < 3; c++) col[i * 3 + c] = lerp(lerp(ink.cool[c], ink.hot[c], m), ink.pink[c], pink);
    sz[i] = 1.6 + lerp(warm[i], 1 - s.homeR[i] / MERGED_R, settle) * 1.6 + s.jitter[i] * 0.8 + pink * 2.5;
    al[i] = (dark ? 0.85 : 0.7) * (0.75 + s.jitter[i] * 0.25);
  }
  s.pos.needsUpdate = true;
  s.color.needsUpdate = true;
  s.size.needsUpdate = true;
  s.alpha.needsUpdate = true;

  // glowing cores, and pink bursts around them while they are close; they become one core as it settles
  [c0, c1].forEach((c, j) => {
    const at3: RGB = [lerp(c[0], mid[0], settle), lerp(c[1], mid[1], settle), lerp(c[2], mid[2], settle)];
    s.cores[j].position.set(...at3);
    s.cores[j].scale.setScalar(lerp(1.8, 2.4, settle));
    s.cores[j].material.opacity = (dark ? 0.55 : 0.4) * lerp(1, 0.75, settle) * a;
    s.bursts[j].position.set(...at3);
    s.bursts[j].scale.setScalar(3.2);
    s.bursts[j].material.opacity = 0.35 * burst * a;
  });
}

export const galaxies = cosmicEvent<State>({
  id: "galaxies",
  name: "Galaxies collide",
  about: "Two spiral galaxies swing past each other, pull out long tails of stars and merge into one galaxy.",
  ms: MS,
  moments: [
    { id: "collide", about: "The two galaxies' cores swing close and new stars burst into life", at: 0.3 },
    { id: "merged", about: "The two galaxies' cores have merged", at: SETTLE_FROM },
    { id: "one-galaxy", about: "Two galaxies have become one", at: SETTLE_TO },
  ],
  setup,
  frame,
});
