// Saturn loses its rings (three.js), in the same shader style as the black hole and the pulsar. Everything is
// drawn by shaders: the planet's cloud bands shear past each other on opposite jets, a hexagon turns round the
// north pole, a pale storm drifts, and the rings cast their shadow on it. The rings have fine ringlets, the
// Cassini division and the Encke gap, clumps going round, and the planet's shadow across them.
// Then the rings break up from the inside out: the torn edge turns into hot, streaky gas (like the black hole's
// disk), spiral streams of it pour down into the planet, ice falls in and heats up as it goes, and the planet's
// equator burns where it lands, with curtains of light towards the poles (Saturn's rings really are raining
// onto it). When the last ring falls, the equator blazes and a shock ring runs out through the ring plane.
// The bare planet's head starts to shine, a glint flashes on it, a comet streams over, and it fades.
import type * as THREE from "three";
import { easeInOut, fade, lerp, phase } from "@/lib/cosmos";
import { NOISE3, SOFT_POINT } from "@/components/background/cosmos/glsl";
import { cloudTexture, glintTexture, glowTexture, pixelScale } from "@/components/background/cosmos/textures";
import { cosmicEvent, type Space, type Stage } from "@/components/background/cosmos/types";

const MS = 20000;
const N = 7000; // bits of ring ice
const SIZE = 0.13; // planet radius, as a share of the shorter side of the screen
const TILT = 0.38; // the ring plane's slant on screen
const VIEW = 0.32; // rings seen from a little above
const R_IN = 1.2; // the rings' inner and outer edge, in planet radii
const R_OUT = 2.42;
const GONE = [0.2, 0.56] as const; // the broken edge runs from the inside to the outside between these
const BLAST = 0.56; // the last ring falls
const TAU = Math.PI * 2;
const INK = {
  dark: {
    ice: "#ecdcb8",
    spark: "#fff1d6",
    hot: "#ff9440",
    shock: "#ffd9a0",
    comet: "#bfe0ff",
    dust: "#ffd59a",
    halo: "#e8b46a",
    neb: ["#a86a2a", "#5a3fb0", "#c48c44"],
  },
  light: {
    ice: "#9c7a48",
    spark: "#8a6230",
    hot: "#c0581a",
    shock: "#b0601e",
    comet: "#2b5fb3",
    dust: "#a8701e",
    halo: "#b07a2a",
    neb: ["#b07a2a", "#7050a8", "#a8783a"],
  },
};

// Ring density by radius, in planet radii: the faint C ring, the bright B ring, the Cassini division, the
// A ring with the Encke gap, and the thin F ring. Shared by the rings and the shadow they cast on the planet.
const RING = /* glsl */ `
  float band(float r, float a, float b, float s) { return smoothstep(a, a + s, r) * (1.0 - smoothstep(b - s, b, r)); }
  float ringProfile(float r) {
    float c = band(r, 1.24, 1.53, 0.02) * 0.3;
    float b = band(r, 1.53, 1.95, 0.015) * (0.8 + 0.2 * smoothstep(1.6, 1.85, r));
    float a = band(r, 2.03, 2.27, 0.01) * 0.62 * (1.0 - 0.9 * band(r, 2.205, 2.218, 0.003));
    float f = exp(-pow((r - 2.33) * 160.0, 2.0)) * 0.55;
    return c + b + a + f;
  }
`;

const VERTEX = /* glsl */ `
  varying vec3 vP;
  void main() {
    vP = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// The planet, in its own space (a unit sphere): uSun and uCam are given in that space.
const PLANET_FRAGMENT = /* glsl */ `
  uniform vec3 uSun;
  uniform vec3 uCam;
  uniform float uTime;
  uniform float uAlpha;
  uniform float uRain;
  uniform float uBlaze;
  uniform float uShine;
  uniform float uInner;
  uniform float uLight;
  varying vec3 vP;
  ${NOISE3}
  ${RING}
  void main() {
    vec3 n = normalize(vP);
    vec3 v = normalize(uCam - vP);
    float lat = asin(clamp(n.y, -1.0, 1.0));
    float lon = atan(n.z, n.x);

    // zonal jets: neighbouring belts run opposite ways, so the bands shear and curl
    float jet = sin(lat * 13.0) + 0.5 * sin(lat * 29.0 + 1.0);
    float flow = lon + uTime * 0.06 * jet;
    vec3 q = vec3(cos(flow) * 1.3, lat * 5.0, sin(flow) * 1.3);
    float warp = fbm(q * 1.4 + vec3(0.0, 0.0, uTime * 0.04));
    float y = lat * 8.0 + (warp - 0.5) * 1.3;
    float fine = fbm(vec3(cos(flow) * 4.0, lat * 70.0 + warp * 4.0, sin(flow) * 4.0));
    float belt = 0.5 + 0.5 * sin(y * 2.2 + 0.6);
    float zone = 0.5 + 0.5 * sin(y * 5.3 + 2.0);
    vec3 col = mix(vec3(0.96, 0.88, 0.68), vec3(0.84, 0.67, 0.42), belt);
    col = mix(col, vec3(0.6, 0.43, 0.26), smoothstep(0.6, 1.0, zone) * 0.55 * belt);
    col *= 0.86 + 0.28 * fine;

    // blue-grey poles, the north one ringed by a slowly turning hexagon with a dark eye
    col = mix(col, vec3(0.55, 0.62, 0.66), smoothstep(0.95, 1.35, abs(lat)) * 0.7);
    float c = acos(clamp(n.y, -1.0, 1.0));
    float ha = mod(lon + uTime * 0.05, 1.0472) - 0.5236;
    float hr = 0.36 * 0.866 / cos(ha);
    col = mix(col, vec3(0.38, 0.46, 0.55), exp(-pow((c - hr) * 30.0, 2.0)) * (0.5 + 0.6 * fine));
    col = mix(col, vec3(0.28, 0.33, 0.4), exp(-c * c * 120.0) * 0.8);

    // a pale storm drifting along its belt
    float sl = 0.55;
    float so = 0.9 + uTime * 0.03;
    vec3 sc = vec3(cos(so) * cos(sl), sin(sl), sin(so) * cos(sl));
    float sd = distance(n, sc);
    col = mix(col, vec3(1.0, 0.97, 0.9), exp(-sd * sd * 260.0) * (0.55 + 0.5 * fine));

    // sunlight, darker towards the limb, and the rings' shadow
    float ndl = dot(n, uSun);
    float day = smoothstep(-0.12, 0.35, ndl);
    float mu = max(dot(n, v), 0.0);
    float limb = 0.55 + 0.45 * pow(mu, 0.45);
    float shade = 1.0;
    if (abs(uSun.y) > 0.01) {
      float th = -n.y / uSun.y;
      if (th > 0.0) {
        float rr = length((n + uSun * th).xz);
        shade = 1.0 - 0.75 * ringProfile(rr) * smoothstep(uInner, uInner + 0.05, rr);
      }
    }
    vec3 lit = col * (0.07 + 0.95 * day * shade) * limb;

    // once bare, its head starts to shine
    vec3 hv = normalize(uSun + v);
    float spec = pow(max(dot(n, hv), 0.0), mix(10.0, 160.0, uShine)) * uShine * day;
    lit += vec3(1.0, 0.96, 0.86) * spec * 1.4;

    // the haze at the edge
    float rim = pow(1.0 - mu, 3.0);
    lit += vec3(1.0, 0.85, 0.55) * rim * (0.2 + 0.6 * day) * (0.6 + uShine * 0.8);

    // ring rain: ice burning in along the equator with bright pops, curtains of light towards the poles
    float eq = exp(-pow(lat * 6.5, 2.0));
    float burn = noise(vec3(lon * 3.0 - uTime * 0.9, lat * 12.0, uTime * 1.3));
    float pop = smoothstep(0.62, 0.92, noise(vec3(lon * 9.0 + uTime * 1.5, lat * 30.0, uTime * 3.0)));
    vec3 hot = mix(vec3(1.0, 0.62, 0.25), vec3(0.85, 0.35, 0.1), uLight);
    lit += hot * eq * (uRain * (0.3 + 0.9 * burn + 1.6 * pop) + uBlaze * 2.6);
    float aur = exp(-pow((abs(lat) - 0.72) * 8.0, 2.0)) * (0.3 + fbm(vec3(lon * 5.0 - uTime * 0.8, lat * 20.0, uTime * 0.5)));
    lit += mix(vec3(0.45, 0.65, 1.0), vec3(0.2, 0.35, 0.8), uLight) * aur * uRain * 0.8 * (1.0 - 0.5 * day);
    lit += hot * uBlaze * rim * 2.0;
    gl_FragColor = vec4(lit, uAlpha);
  }
`;

// The rings, in the ring plane (y = 0) of the group's space.
const RING_FRAGMENT = /* glsl */ `
  uniform vec3 uSun;
  uniform vec3 uCam;
  uniform vec3 uIce;
  uniform vec3 uHot;
  uniform float uTime;
  uniform float uAlpha;
  uniform float uInner;
  uniform float uStream;
  uniform float uLight;
  varying vec3 vP;
  ${NOISE3}
  ${RING}
  void main() {
    float r = length(vP.xz);
    float phi = atan(vP.z, vP.x);

    // ringlets, and clumps going round (inner ones faster)
    float base = ringProfile(r);
    float lets = 0.78 + 0.22 * sin(r * 173.0) * sin(r * 41.0 + 1.3) + 0.3 * (noise(vec3(r * 90.0, 0.5, 0.5)) - 0.5);
    float sp = phi - uTime * 0.3 * pow(r, -1.5);
    float clump = fbm(vec3(cos(sp) * 7.0, sin(sp) * 7.0, r * 24.0));

    // the broken edge: torn, streaky, swirling gas, hot near the break
    float zone = smoothstep(uInner, uInner + 0.4, r);
    float sw = phi - uTime * 1.1 * pow(r, -1.5);
    vec3 g = vec3(cos(sw) * 1.7, sin(sw) * 1.7, r * 5.0 - uTime * 0.5);
    float torn = smoothstep(0.2, 0.75, fbm(g) * 0.8 + fbm(g * vec3(2.0, 2.0, 3.5) + 7.0) * 0.4);
    float ring = base * lets * (0.85 + 0.3 * clump) * mix(torn * 1.4, 1.0, zone);
    ring *= smoothstep(uInner - 0.01, uInner + 0.05, r);
    float heat = (1.0 - zone) * ring * 1.3;

    // spiral streams pouring from the break down into the planet, hotter as they fall
    float stream = 0.0;
    float u = clamp((r - 1.0) / max(uInner - 1.0, 0.05), 0.0, 1.0);
    if (r > 0.98 && r < uInner + 0.06) {
      float sph = phi + 3.2 * log(r) - uTime * 1.4;
      float wob = fbm(vec3(cos(sph) * 2.0, sin(sph) * 2.0, r * 8.0 - uTime * 1.5));
      float arms = pow(0.5 + 0.5 * sin(sph * 3.0 + wob * 4.0), 5.0);
      stream = arms * (0.35 + wob) * smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.85, 1.05, u)) * uStream;
    }

    // light: the side facing the sun is lit, the far side only glows through; the planet's shadow falls across
    vec3 qp = vec3(vP.x, 0.0, vP.z);
    float b = dot(qp, uSun);
    float d = b * b - (r * r - 1.0);
    float lit = (d > 0.0 && -b - sqrt(d) > 0.0) ? 0.1 : 1.0;
    float face = uSun.y * uCam.y > 0.0 ? 1.0 : 0.5;
    vec3 col = uIce * (0.8 + 0.35 * clump) * lit * face;
    float x = heat * 1.5 + stream * (1.6 - u);
    vec3 hc = mix(uHot, mix(vec3(1.0, 0.95, 0.85), uHot, uLight * 0.7), smoothstep(0.6, 1.5, x));
    col = mix(col, hc * (0.6 + 0.6 * min(x, 1.5)), clamp(heat * 1.3, 0.0, 1.0));
    col += hc * stream * 1.2;
    gl_FragColor = vec4(col, clamp(ring * 0.95 + stream * 0.9, 0.0, 1.0) * uAlpha);
  }
`;

// Ice, moved on the GPU: going round in the rings, then spiralling down, heating as it falls.
const ICE_VERTEX = /* glsl */ `
  attribute vec4 aRing; // radius, angle, height, shade
  attribute vec3 aFall; // when it starts to fall, how long that takes (shares of the event), size
  uniform float uT;
  uniform float uSec;
  uniform float uScale;
  varying float vA;
  varying float vH;
  void main() {
    float f = clamp((uT - aFall.x) / aFall.y, 0.0, 1.0);
    float r = mix(aRing.x, 0.99, f * f * f);
    float ang = aRing.y + 0.35 / pow(aRing.x, 1.5) * uSec + 2.5 * f * f;
    vec3 p = vec3(r * cos(ang), aRing.z * (1.0 - f), r * sin(ang));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aFall.z * (1.0 + f * 1.6) * uScale / -mv.z;
    vA = f >= 1.0 ? 0.0 : (0.55 + 0.45 * aRing.w) * (f > 0.0 ? 1.0 : 0.55);
    vH = f;
  }
`;
const ICE_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uHot;
  uniform vec3 uSpark;
  uniform float uAlpha;
  varying float vA;
  varying float vH;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r2 = dot(d, d) * 4.0;
    if (r2 > 1.0) discard;
    vec3 c = mix(uColor, uHot, smoothstep(0.15, 0.7, vH));
    c = mix(c, uSpark, smoothstep(0.75, 1.0, vH));
    gl_FragColor = vec4(c, vA * uAlpha * exp(-r2 * 2.5) * (1.0 - r2));
  }
`;

// The shock ring when the last ring falls: a turbulent band running out through the ring plane.
const SHOCK_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  uniform float uTime;
  uniform float uR;
  varying vec3 vP;
  ${NOISE3}
  void main() {
    float r = length(vP.xz);
    float phi = atan(vP.z, vP.x);
    float w = 0.06 + uR * 0.05;
    float band = exp(-pow((r - uR) / w, 2.0)) + 0.35 * exp(-pow((r - uR * 0.82) / (w * 2.5), 2.0));
    float n = 0.5 + 0.9 * fbm(vec3(cos(phi) * 3.0, sin(phi) * 3.0, r * 2.0 - uTime));
    gl_FragColor = vec4(uColor, clamp(band * n * uAlpha, 0.0, 1.0));
  }
`;

// A comet's tail on a flat strip: x runs from the head (0) to the tail's end (1). Streaks of gas race back
// along it and it widens and fades away from the head.
const TAIL_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const TAIL_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAlpha;
  uniform float uTime;
  uniform float uSpread;
  uniform float uSeed;
  varying vec2 vUv;
  ${NOISE3}
  void main() {
    float x = vUv.x;
    float y = (vUv.y - 0.5) * 2.0;
    float wide = 0.08 + uSpread * x;
    float body = exp(-pow(y / wide, 2.0));
    float streak = 0.4 + 1.1 * fbm(vec3(x * 4.0 - uTime * 2.5, y / wide * 1.6, uSeed));
    float fall = pow(1.0 - x, 1.6) * smoothstep(0.0, 0.03, x);
    gl_FragColor = vec4(uColor, clamp(body * streak * fall * uAlpha, 0.0, 1.0));
  }
`;

type Mat = THREE.ShaderMaterial;
type State = {
  group: THREE.Group;
  planet: THREE.Mesh;
  planetMat: Mat;
  ringMat: Mat;
  ice: Mat;
  shock: Mat;
  tails: Mat[];
  tailMeshes: THREE.Mesh[];
  head: THREE.Sprite;
  halo: THREE.Sprite;
  glint: THREE.Sprite;
  clouds: { sprite: THREE.Sprite; x: number; y: number; r: number; spin: number; tint: number }[];
  sun: THREE.Vector3;
  v: THREE.Vector3;
  q: THREE.Quaternion;
  dark: boolean | null;
};

function setup(rand: () => number, { THREE: T, scene }: Space): State {
  const shader = (fragmentShader: string, extra: Record<string, { value: unknown }> = {}, vertexShader = VERTEX) =>
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { uColor: { value: new T.Color() }, uAlpha: { value: 0 }, uTime: { value: 0 }, ...extra },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    });
  const vec = () => ({ value: new T.Vector3() });

  const group = new T.Group();

  const planetMat = shader(PLANET_FRAGMENT, {
    uSun: vec(),
    uCam: vec(),
    uRain: { value: 0 },
    uBlaze: { value: 0 },
    uShine: { value: 0 },
    uInner: { value: R_IN },
    uLight: { value: 0 },
  });
  planetMat.side = T.FrontSide;
  planetMat.depthWrite = true; // so the far half of the rings and the ice behind it are hidden
  const planet = new T.Mesh(new T.SphereGeometry(1, 96, 64), planetMat);
  planet.renderOrder = 1;
  group.add(planet);

  const ringMat = shader(RING_FRAGMENT, {
    uSun: vec(),
    uCam: vec(),
    uIce: { value: new T.Color() },
    uHot: { value: new T.Color() },
    uInner: { value: R_IN },
    uStream: { value: 0 },
    uLight: { value: 0 },
  });
  const ringMesh = new T.Mesh(new T.RingGeometry(0.97, R_OUT, 256, 8).rotateX(-Math.PI / 2), ringMat);
  ringMesh.renderOrder = 2;
  group.add(ringMesh);

  // ice: inner bits fall first, as the broken edge reaches them
  const seed = new Float32Array(N * 4);
  const fall = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const pick = rand();
    const [a, b] = pick < 0.15 ? [1.24, 1.53] : pick < 0.68 ? [1.53, 1.95] : [2.03, 2.27];
    const r = lerp(a, b, rand());
    seed.set([r, rand() * TAU, (rand() - 0.5) * 0.02, rand()], i * 4);
    const start = lerp(GONE[0], GONE[1], (r - R_IN) / (R_OUT - R_IN)) - 0.01 + rand() * 0.04;
    fall.set([start, 0.06 + rand() * 0.06, 1 + rand() * 1.6], i * 3);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("aRing", new T.BufferAttribute(seed, 4));
  geo.setAttribute("aFall", new T.BufferAttribute(fall, 3));
  geo.setAttribute("position", new T.BufferAttribute(new Float32Array(N * 3), 3));
  const ice = new T.ShaderMaterial({
    vertexShader: ICE_VERTEX,
    fragmentShader: ICE_FRAGMENT,
    uniforms: {
      uColor: { value: new T.Color() },
      uHot: { value: new T.Color() },
      uSpark: { value: new T.Color() },
      uAlpha: { value: 0 },
      uT: { value: 0 },
      uSec: { value: 0 },
      uScale: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
  });
  const icePoints = new T.Points(geo, ice);
  icePoints.frustumCulled = false;
  icePoints.renderOrder = 3;
  group.add(icePoints);

  const shock = shader(SHOCK_FRAGMENT, { uR: { value: 1 } });
  const shockMesh = new T.Mesh(new T.RingGeometry(0.9, 8, 256, 1).rotateX(-Math.PI / 2), shock);
  shockMesh.renderOrder = 4;
  group.add(shockMesh);

  const glow = glowTexture(T);
  const sprite = (map: THREE.Texture, order: number) => {
    const s = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
    s.frustumCulled = false;
    s.renderOrder = order;
    return s;
  };
  const halo = sprite(glow, -1);
  const glint = sprite(glintTexture(T), 6);
  const head = sprite(glow, 7);

  // the comet's two tails: a straight blue one and a wider, warmer dust one
  const tails: Mat[] = [];
  const tailMeshes: THREE.Mesh[] = [];
  for (const [spread, s] of [
    [0.25, 1],
    [0.6, 5],
  ]) {
    const m = shader(TAIL_FRAGMENT, { uSpread: { value: spread }, uSeed: { value: s } }, TAIL_VERTEX);
    m.depthTest = false;
    const mesh = new T.Mesh(new T.PlaneGeometry(1, 1).translate(0.5, 0, 0), m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 7;
    tails.push(m);
    tailMeshes.push(mesh);
  }

  const clouds = Array.from({ length: 6 }, (_, i) => {
    const s = sprite(cloudTexture(T, rand), -2);
    return {
      sprite: s,
      x: (rand() - 0.5) * 6,
      y: (rand() - 0.5) * 3.5,
      r: 2.6 + rand() * 2.8,
      spin: (rand() - 0.5) * 0.1,
      tint: i % 3,
    };
  });

  scene.add(group, halo, glint, head, ...tailMeshes, ...clouds.map((c) => c.sprite));
  return {
    group,
    planet,
    planetMat,
    ringMat,
    ice,
    shock,
    tails,
    tailMeshes,
    head,
    halo,
    glint,
    clouds,
    sun: new T.Vector3(-4, 3, 5).normalize(),
    v: new T.Vector3(),
    q: new T.Quaternion(),
    dark: null,
  };
}

/** Colours and blending that depend on the theme; redone only when the theme changes. */
function paintTheme(s: State, dark: boolean, T: Space["THREE"]) {
  s.dark = dark;
  const ink = dark ? INK.dark : INK.light;
  const blending = dark ? T.AdditiveBlending : T.NormalBlending;
  const glowing: THREE.Material[] = [
    s.ice,
    s.shock,
    ...s.tails,
    s.head.material,
    s.halo.material,
    s.glint.material,
    ...s.clouds.map((c) => c.sprite.material),
  ];
  for (const m of glowing) {
    m.blending = blending;
    m.needsUpdate = true;
  }
  const light = dark ? 0 : 1;
  s.planetMat.uniforms.uLight.value = light;
  const ru = s.ringMat.uniforms;
  ru.uLight.value = light;
  ru.uIce.value.set(ink.ice);
  ru.uHot.value.set(ink.hot);
  s.ice.uniforms.uColor.value.set(ink.ice);
  s.ice.uniforms.uHot.value.set(ink.hot);
  s.ice.uniforms.uSpark.value.set(ink.spark);
  s.shock.uniforms.uColor.value.set(ink.shock);
  s.tails[0].uniforms.uColor.value.set(ink.comet);
  s.tails[1].uniforms.uColor.value.set(ink.dust);
  s.head.material.color.set(dark ? "#ffffff" : ink.comet);
  s.halo.material.color.set(ink.halo);
  s.glint.material.color.set(dark ? "#fff6dc" : ink.hot);
  for (const c of s.clouds) c.sprite.material.color.set(ink.neb[c.tint]);
}

function frame(t: number, st: Stage, s: State, { THREE: T, camera }: Space) {
  const { w, h, dark, sec } = st;
  if (s.dark !== dark) paintTheme(s, dark, T);
  const a = fade(t, MS);
  const { dist, perPx } = pixelScale(camera, h);
  const unit = Math.min(w, h) * SIZE * perPx; // the planet's radius in world units

  // the planet drifts slowly across, turning, its rings tipped toward us; it shudders when the last ring falls
  const qk = phase(t, BLAST, BLAST + 0.12);
  const kick = qk > 0 && qk < 1 ? Math.exp(-qk * 6) * unit * 0.05 : 0;
  const x = lerp(0.76, 0.58, easeInOut(t));
  s.group.position.set(
    (x - 0.5) * w * perPx + kick * Math.sin(sec * 71),
    0.1 * h * perPx + kick * Math.cos(sec * 53),
    0,
  );
  s.group.scale.setScalar(unit);
  s.group.rotation.set(VIEW, 0, TILT);
  s.planet.rotation.y = sec * 0.3;
  s.group.updateMatrixWorld(true);

  // the story
  const gone = easeInOut(phase(t, GONE[0], GONE[1]));
  const inner = lerp(R_IN, R_OUT + 0.02, gone);
  const rain = phase(t, 0.22, 0.32) * (1 - phase(t, 0.62, 0.76));
  const stream = phase(t, 0.2, 0.26) * (1 - phase(t, 0.54, 0.6));
  const blaze = t < BLAST ? 0 : Math.min(1, (t - BLAST) / 0.008) * (1 - qk) ** 2;
  const shine = phase(t, 0.6, 0.72);

  // sun and camera in the planet's own space (it spins), then in the group's (the ring plane)
  const pu = s.planetMat.uniforms;
  s.planet.getWorldQuaternion(s.q).invert();
  pu.uSun.value.copy(s.sun).applyQuaternion(s.q);
  pu.uCam.value.copy(s.planet.worldToLocal(s.v.copy(camera.position)));
  pu.uTime.value = sec;
  pu.uAlpha.value = a;
  pu.uRain.value = rain;
  pu.uBlaze.value = blaze;
  pu.uShine.value = shine;
  pu.uInner.value = inner;

  const ru = s.ringMat.uniforms;
  s.group.getWorldQuaternion(s.q).invert();
  ru.uSun.value.copy(s.sun).applyQuaternion(s.q);
  ru.uCam.value.copy(s.group.worldToLocal(s.v.copy(camera.position)));
  ru.uTime.value = sec;
  ru.uAlpha.value = a * (dark ? 0.95 : 0.85);
  ru.uInner.value = inner;
  ru.uStream.value = stream;

  const iu = s.ice.uniforms;
  iu.uT.value = t;
  iu.uSec.value = sec;
  iu.uScale.value = Math.min(2, window.devicePixelRatio || 1) * dist * (Math.min(w, h) / 800);
  iu.uAlpha.value = a * (dark ? 0.75 : 0.8);

  const su = s.shock.uniforms;
  su.uTime.value = sec;
  su.uR.value = lerp(1.1, 7.5, qk ** 0.6);
  su.uAlpha.value = qk > 0 && qk < 1 ? a * (dark ? 0.9 : 0.7) * (1 - qk) ** 1.4 : 0;

  const cx = s.group.position.x;
  const cy = s.group.position.y;

  // a warm halo round the planet, flaring with the blaze
  s.halo.position.set(cx, cy, -unit);
  s.halo.scale.setScalar(unit * (4.5 + blaze * 3));
  s.halo.material.opacity = a * (dark ? 0.18 : 0.12) * (0.8 + rain * 0.6 + blaze * 2.5);

  // a glint on the bare planet, where the light bounces toward us
  const gw = phase(t, 0.68, 0.76);
  s.glint.visible = gw > 0 && gw < 1;
  if (s.glint.visible) {
    const half = s.v.copy(camera.position).sub(s.group.position).normalize().add(s.sun).normalize();
    s.glint.position.copy(s.group.position).addScaledVector(half, unit * 1.02);
    s.glint.scale.setScalar(unit * 1.5 * Math.sin(Math.PI * gw));
    s.glint.material.rotation = gw * 1.5;
    s.glint.material.opacity = a;
  }

  // a comet streams over the top of the planet, right to left, its tails pointing back the way it came
  const gc = phase(t, 0.72, 0.87);
  const flying = gc > 0 && gc < 1;
  s.head.visible = flying;
  for (const m of s.tailMeshes) m.visible = flying;
  if (flying) {
    const hx = cx + unit * lerp(6, -6, gc);
    const hy = cy + unit * lerp(1.9, 1.2, gc);
    const back = Math.atan2(0.7, 12); // the direction it came from
    const show = Math.sin(Math.PI * gc) * a;
    s.head.position.set(hx, hy, unit * 1.5);
    s.head.scale.setScalar(unit * (0.5 + 0.05 * Math.sin(sec * 17)));
    s.head.material.opacity = show;
    s.tailMeshes.forEach((m, i) => {
      m.position.set(hx, hy, unit * 1.5);
      m.rotation.z = back + (i === 1 ? 0.07 : 0);
      m.scale.set(unit * (i === 1 ? 3.6 : 4.4), unit * (i === 1 ? 0.9 : 0.5), 1);
      s.tails[i].uniforms.uTime.value = sec;
      s.tails[i].uniforms.uAlpha.value = show * (dark ? 0.85 : 0.7);
    });
  }

  // a faint golden nebula behind, slowly churning, lit by the rain and the blaze
  for (const c of s.clouds) {
    c.sprite.position.set(c.x, c.y, -2);
    c.sprite.scale.setScalar(c.r * (1 + 0.04 * Math.sin(sec * 0.6 + c.x)));
    c.sprite.material.rotation = sec * c.spin;
    c.sprite.material.opacity = a * (dark ? 0.35 : 0.22) * (0.8 + 0.3 * rain + 0.8 * blaze);
  }
}

export const saturn = cosmicEvent<State>({
  id: "saturn",
  name: "Saturn loses its rings",
  about:
    "The rings tear into hot gas that spirals down and burns into the planet, the last ring falls in a blaze, its bare head shines, and a comet streams over.",
  ms: MS,
  moments: [
    { id: "rings-breaking", about: "Saturn's rings start to break up and rain onto the planet", at: GONE[0] },
    { id: "rings-gone", about: "Saturn's last ring falls in a blaze", at: BLAST },
    { id: "comet", about: "A comet streams over the bare planet", at: 0.72 },
  ],
  setup,
  frame,
});
